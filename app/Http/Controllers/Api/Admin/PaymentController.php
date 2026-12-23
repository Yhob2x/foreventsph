<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Billing\PaymentResource;
use App\Models\SubscriptionPayment;
use App\Services\Billing\SubscriptionService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/** Manual payment queue (WP-4.2, OD-06): an admin checks the GCash or bank reference, then confirms or rejects. */
class PaymentController extends Controller
{
    public function __construct(private readonly SubscriptionService $billing) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate(['status' => ['sometimes', Rule::in(['pending', 'confirmed', 'failed', 'refunded', 'all'])]]);
        $status = $data['status'] ?? 'pending';
        $query = SubscriptionPayment::query()->with(['subscription.plan', 'supplier']);
        match ($status) {
            'all' => null,
            'refunded' => $query->whereIn('status', [PaymentStatus::Refunded, PaymentStatus::PartiallyRefunded]),
            default => $query->where('status', $status),
        };
        $page = $status === 'pending' ? $query->oldest('id')->paginate(50) : $query->latest('id')->paginate(50);

        $resources = PaymentResource::collection($page);
        $resources->collection->each(fn (PaymentResource $resource) => $resource->forAdmin = true);

        return $resources;
    }

    public function confirm(Request $request, SubscriptionPayment $payment): PaymentResource
    {
        $data = $request->validate(['note' => ['sometimes', 'nullable', 'string', 'max:1000']]);

        return PaymentResource::admin($this->billing->confirm($payment, $request->user(), $data['note'] ?? null)->load(['subscription.plan', 'supplier']));
    }

    public function reject(Request $request, SubscriptionPayment $payment): PaymentResource
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:255']]);

        return PaymentResource::admin($this->billing->reject($payment, $request->user(), $data['reason'])->load(['subscription.plan', 'supplier']));
    }

    public function refund(Request $request, SubscriptionPayment $payment): PaymentResource
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01', 'max:9999999.99'],
            'reason' => ['required', 'string', 'min:5', 'max:255'],
            'idempotency_key' => ['required', 'string', 'min:16', 'max:56'],
        ]);
        $payment = $this->billing->refund($payment, $request->user(), (string) $data['amount'], $data['reason'], $data['idempotency_key']);

        return PaymentResource::admin($payment->load(['subscription.plan', 'supplier']));
    }
}
