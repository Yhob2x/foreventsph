<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\PaymentStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\Billing\PaymentResource;
use App\Models\SubscriptionPayment;
use App\Services\Billing\PaymentFiles;
use App\Services\Billing\SubscriptionService;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Manual payment queue (WP-4.2, OD-06): an admin checks the receipt, then confirms or rejects. */
class PaymentController extends Controller
{
    /** Held while a payment is confirmed, so two admins cannot use one reference for two payments at the same moment. */
    public const CONFIRM_LOCK = 'payment-confirm';

    public function __construct(private readonly SubscriptionService $billing) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(['pending', 'confirmed', 'failed', 'refunded', 'refund_asked', 'all'])],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);
        $status = $data['status'] ?? 'pending';
        $query = SubscriptionPayment::query()->with([...PaymentResource::WITH, 'supplier']);
        match ($status) {
            'all' => null,
            'refund_asked' => $query->refundAsked(),
            'refunded' => $query->whereIn('status', [PaymentStatus::Refunded, PaymentStatus::PartiallyRefunded]),
            default => $query->where('status', $status),
        };
        if (($q = trim($data['q'] ?? '')) !== '') {
            $like = '%'.addcslashes($q, '%_\\').'%';
            $query->where(fn ($w) => $w->where('payer_reference', 'like', $like)->orWhereHas('supplier', fn ($s) => $s->where('name', 'like', $like)));
        }
        $page = $status === 'pending' ? $query->oldest('id')->paginate(50) : $query->latest('id')->paginate(50);

        // Before the resources: they replace the page's payments with themselves.
        $byReference = $this->byReference($page->getCollection());
        $resources = PaymentResource::collection($page);
        $resources->collection->each(function (PaymentResource $resource) use ($byReference): void {
            $resource->forAdmin = true;
            $resource->sameReference = $byReference->get(self::referenceKey($resource->resource), collect())->where('id', '!=', $resource->resource->id);
        });

        return $resources;
    }

    /** Income per month (WP-4.7), with the part from featured weeks. */
    public function summary(): JsonResponse
    {
        return response()->json(['data' => $this->billing->monthlyIncome()]);
    }

    /**
     * Waiting, confirmed and refunded payments that share a method and reference with one on this page. Only a warning
     * for the admin: references of different banks can be the same.
     *
     * @param  Collection<int, SubscriptionPayment>  $payments
     * @return Collection<string, Collection<int, SubscriptionPayment>>
     */
    private function byReference(Collection $payments): Collection
    {
        $references = $payments->map(self::reference(...))->filter(fn (string $reference) => $reference !== '')->unique()->values();
        if ($references->isEmpty()) {
            return collect(); // without a condition below, every payment would match
        }

        return SubscriptionPayment::query()->with('supplier')
            ->whereIn('status', [PaymentStatus::Pending, PaymentStatus::Confirmed, PaymentStatus::Refunded, PaymentStatus::PartiallyRefunded])
            ->where(fn ($query) => $references->each(fn (string $reference) => $query->orWhere(DB::raw(self::plainReference()), 'like', "%{$reference}%")))
            ->oldest('id')->get()->toBase()->groupBy(self::referenceKey(...));
    }

    /** "1234 567 890" and "1234-567-890" are one payment. */
    private static function reference(SubscriptionPayment $payment): string
    {
        $plain = str_replace(SubscriptionPayment::REFERENCE_SEPARATORS, '', mb_strtolower((string) $payment->payer_reference));

        // "GCash 1234567890123": a long number is the reference, the words around it are not.
        return preg_match('/\d{8,}/', $plain, $number) === 1 ? $number[0] : $plain;
    }

    /** The same in SQL; built from the constant above only. */
    private static function plainReference(): string
    {
        return array_reduce(SubscriptionPayment::REFERENCE_SEPARATORS, fn (string $sql, string $separator) => "REPLACE({$sql}, '{$separator}', '')", 'LOWER(payer_reference)');
    }

    private static function referenceKey(SubscriptionPayment $payment): string
    {
        return $payment->method->value.'|'.self::reference($payment);
    }

    /** The receipt the supplier sent (WP-4.10). Who opened it is recorded. */
    public function receipt(Request $request, SubscriptionPayment $payment, AuditLogger $audit): StreamedResponse
    {
        $response = PaymentFiles::show($payment->receipt_path);
        $audit->record('payment.receipt_viewed', $request->user(), $payment);

        return $response;
    }

    public function confirm(Request $request, SubscriptionPayment $payment): PaymentResource
    {
        $request->merge(['payer_reference' => SubscriptionPayment::withPlainSpaces($request->input('payer_reference'))]);
        $data = $request->validate([
            'note' => ['sometimes', 'nullable', 'string', 'max:1000'],
            // The supplier may leave it out (WP-4.10), so the admin types it from the receipt: one GCash payment must not count twice.
            'payer_reference' => [Rule::requiredIf($payment->status === PaymentStatus::Pending && $payment->payer_reference === null), ...array_diff(SubscriptionPayment::REFERENCE_RULES, ['bail'])],
            'reference_checked' => ['sometimes', 'boolean'],
        ], SubscriptionPayment::REFERENCE_MESSAGES + ['payer_reference.required' => 'Type the reference number from the receipt.']);
        $reference = $payment->payer_reference === null ? ($data['payer_reference'] ?? null) : null;
        $confirmed = Cache::lock(self::CONFIRM_LOCK, 30)->block(10, function () use ($request, $payment, $reference, $data): SubscriptionPayment {
            if ($reference !== null && $payment->status === PaymentStatus::Pending && ! $request->boolean('reference_checked')) {
                $typed = (clone $payment)->forceFill(['payer_reference' => $reference]);
                $used = $this->byReference(collect([$typed]))->get(self::referenceKey($typed), collect())->firstWhere('id', '!=', $payment->id);
                if ($used !== null) {
                    throw new ApiException(409, 'REFERENCE_USED', "A payment from {$used->supplier->name} on {$used->created_at->timezone('Asia/Manila')->format('F j, Y')} has the same reference. Confirm only if this money arrived separately.");
                }
            }

            return $this->billing->confirm($payment, $request->user(), $data['note'] ?? null, $reference);
        });

        return PaymentResource::admin($confirmed->load([...PaymentResource::WITH, 'supplier']));
    }

    public function reject(Request $request, SubscriptionPayment $payment): PaymentResource
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:255']]);

        return PaymentResource::admin($this->billing->reject($payment, $request->user(), $data['reason'])->load([...PaymentResource::WITH, 'supplier']));
    }

    public function refund(Request $request, SubscriptionPayment $payment): PaymentResource
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'decimal:0,2', 'min:0.01', 'max:9999999.99'],
            'reason' => ['required', 'string', 'min:5', 'max:255'],
            'idempotency_key' => ['required', 'string', 'min:16', 'max:56'],
            'take_back' => ['sometimes', 'boolean'],
        ]);
        $payment = $this->billing->refund($payment, $request->user(), (string) $data['amount'], $data['reason'], $data['idempotency_key'], $request->boolean('take_back'));

        return PaymentResource::admin($payment->load([...PaymentResource::WITH, 'supplier']));
    }
}
