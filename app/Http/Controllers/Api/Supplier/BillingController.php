<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\BillingInterval;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\SubscriptionStatus;
use App\Enums\SupplierStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Billing\PaymentResource;
use App\Http\Resources\Billing\SubscriptionResource;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Services\Billing\PaymentFiles;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The business's plan, offers and manual payments (WP-4.2). Members see it; only the owner pays or cancels. */
class BillingController extends Controller
{
    public function __construct(private readonly SubscriptionService $billing) {}

    public function show(Request $request, Supplier $supplier, EntitlementService $entitlements): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $current = SubscriptionService::current($supplier);
        $currentPlan = $entitlements->planFor($supplier);
        // The current plan shows even when it is not offered (a granted plan, or one an admin retired).
        $plans = SubscriptionPlan::query()
            ->where(fn ($q) => $q->where('is_active', true)->where(fn ($q) => $q->where('is_public', true)->orWhere('is_default', true)))
            ->orWhere('id', $currentPlan->id)
            ->with('limits.feature')->orderBy('sort_order')->orderBy('id')->get();
        $payments = SubscriptionPayment::query()->where('supplier_id', $supplier->id)->with(PaymentResource::WITH)->latest('id')->limit(20)->get();
        $instructions = SubscriptionService::paymentInstructions();
        $canManage = Gate::allows('billing', $supplier);
        $resource = fn (SubscriptionPayment $payment) => tap(new PaymentResource($payment), fn (PaymentResource $r) => $r->showReference = $canManage);

        return response()->json(['data' => [
            'current' => $current ? new SubscriptionResource($current) : null,
            'current_plan' => ['code' => $currentPlan->code, 'name' => $currentPlan->name],
            // The paid period is over and the plan is on only until foreventsPh has checked the payment that waits.
            'plan_held' => $current?->status === SubscriptionStatus::PastDue && $current->heldByPayment($current->grace_ends_at),
            'pending_payment' => ($pending = $payments->where('purpose', SubscriptionPayment::PURPOSE_PLAN)->firstWhere('status', PaymentStatus::Pending)) ? $resource($pending) : null,
            'plans' => $plans->map(fn (SubscriptionPlan $plan) => self::offer($plan, $currentPlan->id === $plan->id))->values(),
            'payment_instructions' => $instructions === '' ? null : $instructions,
            // Changes with the picture; null without one or for who cannot pay.
            'payment_qr' => $canManage ? PaymentFiles::qrVersion() : null,
            'payments' => $payments->map($resource)->values(),
            'can_manage' => $canManage,
            // Only for the owner (WP-4.8): the free trial they can start, and whether the window about the paid plan may open by itself.
            'trial_offer' => ($plan = $canManage ? SubscriptionService::trialPlan($supplier, $request->user()) : null) ? ['plan' => $plan->name, 'days' => SubscriptionService::trialDays()] : null,
            'pro_window' => $canManage && $supplier->pro_window_shown_at === null && $supplier->status === SupplierStatus::Published && $currentPlan->is_default
                && SubscriptionService::offeredPlan() !== null && $supplier->inquiries()->exists(),
        ]]);
    }

    public function checkout(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('billing', $supplier);
        $request->merge(['payer_reference' => SubscriptionPayment::withPlainSpaces($request->input('payer_reference'))]);
        $data = $request->validate([
            'plan_code' => ['required', 'string', 'max:32'],
            'billing_interval' => ['required', Rule::enum(BillingInterval::class)],
            'method' => ['required', Rule::enum(PaymentMethod::class)],
            'payer_reference' => SubscriptionPayment::REFERENCE_RULES,
            'receipt' => PaymentFiles::RULES,
            'idempotency_key' => ['required', 'string', 'min:16', 'max:64'],
        ], SubscriptionPayment::REFERENCE_MESSAGES + PaymentFiles::messages('receipt'));
        [$payment, $created] = $this->billing->checkout($supplier, $request->user(), $data);

        return (new PaymentResource($payment->load(PaymentResource::WITH)))->response()->setStatusCode($created ? 201 : 200);
    }

    public function qr(Supplier $supplier): StreamedResponse
    {
        Gate::authorize('billing', $supplier);

        return PaymentFiles::show(PaymentFiles::qrPath());
    }

    public function receipt(Supplier $supplier, string $payment): StreamedResponse
    {
        Gate::authorize('billing', $supplier);

        return PaymentFiles::show(SubscriptionPayment::query()->where('ulid', $payment)->where('supplier_id', $supplier->id)->firstOrFail()->receipt_path);
    }

    public function withdraw(Request $request, Supplier $supplier, string $payment): PaymentResource
    {
        Gate::authorize('billing', $supplier);
        $model = SubscriptionPayment::query()->where('ulid', $payment)->where('supplier_id', $supplier->id)->firstOrFail();

        return new PaymentResource($this->billing->withdraw($supplier, $model, $request->user())->load(PaymentResource::WITH));
    }

    public function trial(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('billing', $supplier);

        return (new SubscriptionResource($this->billing->startTrial($supplier, $request->user())->load('plan')))->response()->setStatusCode(201);
    }

    /** The window about the paid plan opened by itself: once per business is enough. */
    public function proWindow(Supplier $supplier): Response
    {
        Gate::authorize('billing', $supplier);
        Supplier::query()->whereKey($supplier->id)->whereNull('pro_window_shown_at')->toBase()->update(['pro_window_shown_at' => now()]);

        return response()->noContent();
    }

    public function cancel(Request $request, Supplier $supplier): SubscriptionResource
    {
        Gate::authorize('billing', $supplier);

        return new SubscriptionResource($this->billing->setCancelAtPeriodEnd($supplier, $request->user(), true)->load('plan'));
    }

    public function resume(Request $request, Supplier $supplier): SubscriptionResource
    {
        Gate::authorize('billing', $supplier);

        return new SubscriptionResource($this->billing->setCancelAtPeriodEnd($supplier, $request->user(), false)->load('plan'));
    }

    /** @return array<string, mixed> */
    public static function offer(SubscriptionPlan $plan, bool $isCurrent): array
    {
        $limits = $plan->limits->mapWithKeys(fn ($limit) => [$limit->feature->feature_key => $limit->value]);
        $int = fn (string $v) => $v === 'unlimited' ? null : (int) $v;
        // Same reading as EntitlementService::allows.
        $bool = fn (string $key) => in_array($limits[$key] ?? 'false', ['true', '1'], true);
        $out = [
            'analytics_level' => $limits['analytics.level'] ?? 'basic',
            'featured_eligible' => $bool('featured.eligible'),
            'premium_templates' => $bool('promo.premium_templates'),
            'leads_matching' => $bool('leads.matching'),
            'saved_replies' => $bool('replies.saved'),
            'quotations' => $bool('quotations.branded'),
        ];
        // A missing integer limit is left out, not shown as unlimited (null).
        $integers = [
            'portfolio_photos' => 'portfolio.max_photos', 'catalog_photos' => 'catalog.max_photos',
            'team_members' => 'team.max_members', 'service_areas' => 'service_areas.max',
        ];
        foreach ($integers as $name => $key) {
            if (isset($limits[$key])) {
                $out[$name] = $int($limits[$key]);
            }
        }

        return [
            'code' => $plan->code,
            'name' => $plan->name,
            'description' => $plan->description,
            'price_monthly' => $plan->price_monthly,
            'price_annual' => $plan->price_annual,
            'is_default' => $plan->is_default,
            'is_current' => $isCurrent,
            // Same rule as SubscriptionService::checkout.
            'offered' => $plan->is_active && $plan->is_public && ! $plan->is_default,
            'limits' => $out,
        ];
    }
}
