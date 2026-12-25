<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Billing\SubscriptionResource;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierSubscription;
use App\Services\Billing\SubscriptionService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Current subscriptions and admin adjustments (§10.4): extend, change, end, or give a plan without payment. All audited. */
class SubscriptionController extends Controller
{
    public function __construct(private readonly SubscriptionService $billing) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'q' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', Rule::in(['current', 'all'])],
        ]);
        $query = SupplierSubscription::query()->with(['plan', 'supplier'])->where('status', '!=', 'pending_payment');
        if (($data['status'] ?? 'current') === 'current') {
            $query->current();
        } else {
            // Without checkouts that were never confirmed. Someone asking why a plan ended looks for the newest first.
            $query->whereNotNull('started_at')->latest('id');
        }
        if (($q = trim($data['q'] ?? '')) !== '') {
            $query->whereHas('supplier', fn ($s) => $s->where('name', 'like', '%'.addcslashes($q, '%_\\').'%'));
        }

        return SubscriptionResource::collection($query->orderBy('current_period_end')->orderBy('id')->paginate(50));
    }

    public function extend(Request $request, SupplierSubscription $subscription): SubscriptionResource
    {
        $data = $request->validate(['days' => ['required', 'integer', 'min:1', 'max:366'], 'reason' => ['required', 'string', 'min:5', 'max:255']]);

        return new SubscriptionResource($this->billing->extend($subscription, $request->user(), (int) $data['days'], $data['reason'])->load(['plan', 'supplier']));
    }

    public function end(Request $request, SupplierSubscription $subscription): SubscriptionResource
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:255']]);

        return new SubscriptionResource($this->billing->end($subscription, $request->user(), $data['reason'])->load(['plan', 'supplier']));
    }

    public function change(Request $request, SupplierSubscription $subscription): SubscriptionResource
    {
        $data = $request->validate(['plan_code' => ['required', 'string', 'max:32'], 'reason' => ['required', 'string', 'min:5', 'max:255']]);
        $plan = SubscriptionPlan::query()->where('code', $data['plan_code'])->firstOrFail();

        return new SubscriptionResource($this->billing->change($subscription, $plan, $request->user(), $data['reason'])->load(['plan', 'supplier']));
    }

    public function grant(Request $request)
    {
        $data = $request->validate([
            'supplier' => ['required', 'string', 'max:160'],
            'plan_code' => ['required', 'string', 'max:32'],
            'days' => ['required', 'integer', 'min:1', 'max:366'],
            'reason' => ['required', 'string', 'min:5', 'max:255'],
        ]);
        $supplier = Supplier::query()->where('slug', $data['supplier'])->firstOr(fn () => throw ValidationException::withMessages(['supplier' => 'No business with that address.']));
        $plan = SubscriptionPlan::query()->where('code', $data['plan_code'])->firstOrFail();

        return (new SubscriptionResource($this->billing->grant($supplier, $plan, $request->user(), (int) $data['days'], $data['reason'])->load(['plan', 'supplier'])))
            ->response()->setStatusCode(201);
    }
}
