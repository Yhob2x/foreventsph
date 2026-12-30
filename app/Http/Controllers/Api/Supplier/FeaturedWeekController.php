<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Http\Resources\Billing\PaymentResource;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\SubscriptionPayment;
use App\Models\Supplier;
use App\Services\Billing\FeaturedWeekService;
use App\Services\Billing\PaymentFiles;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Featured weeks a business buys (WP-4.9). Members see them; only the owner buys, moves or asks for a refund. */
class FeaturedWeekController extends Controller
{
    public function __construct(private readonly FeaturedWeekService $weeks) {}

    public function index(Supplier $supplier, EntitlementService $entitlements): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $names = fn ($rows) => $rows->map(fn ($row) => ['name' => $row->name, 'slug' => $row->slug])->values();

        return response()->json(['data' => [
            'price' => FeaturedWeekService::price(),
            'min_businesses' => FeaturedWeekService::minBusinesses(),
            'open' => SubscriptionService::paymentInstructions() !== '',
            'on_plan' => $entitlements->allows($supplier, 'featured.eligible'),
            'public' => Supplier::query()->whereKey($supplier->id)->publiclyEligible()->exists(),
            'categories' => $names($supplier->categories()->where('supplier_categories.is_active', true)->orderByPivot('sort_order')->get()),
            'towns' => $names($this->weeks->towns($supplier)),
            'weeks' => FeaturedPlacement::query()->where('supplier_id', $supplier->id)->whereNotNull('subscription_payment_id')
                ->with(['payment', 'category', 'location'])->latest('id')->limit(20)->get()->map(FeaturedWeekService::present(...)),
        ]]);
    }

    public function options(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $data = $request->validate(['category' => ['required', 'string', 'max:160'], 'location' => ['required', 'string', 'max:160']]);
        $category = $supplier->categories()->where('supplier_categories.slug', $data['category'])->where('supplier_categories.is_active', true)
            ->firstOr(fn () => throw ValidationException::withMessages(['category' => 'Choose a category of your business.']));
        // Also a town that a smaller plan hides: a week bought for it can still be moved. Booking checks again.
        $town = $this->weeks->towns($supplier, bought: true)->firstWhere('slug', $data['location']);
        if (! $town instanceof Location) {
            throw ValidationException::withMessages(['location' => 'Choose a town your business serves.']);
        }

        return response()->json(['data' => $this->weeks->options($supplier, $category, $town)]);
    }

    public function store(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('billing', $supplier);
        $request->merge(['payer_reference' => SubscriptionPayment::withPlainSpaces($request->input('payer_reference'))]);
        $data = $request->validate([
            'category' => ['required', 'string', 'max:160'],
            'location' => ['required', 'string', 'max:160'],
            'starts_on' => ['bail', 'required', 'string', 'date_format:Y-m-d'],
            'method' => ['required', Rule::enum(PaymentMethod::class)],
            'payer_reference' => SubscriptionPayment::REFERENCE_RULES,
            'receipt' => PaymentFiles::RULES,
            'idempotency_key' => ['required', 'string', 'min:16', 'max:64'],
        ], SubscriptionPayment::REFERENCE_MESSAGES + PaymentFiles::messages('receipt'));
        [$payment, $created] = $this->weeks->book($supplier, $request->user(), $data);

        return (new PaymentResource($payment->load(PaymentResource::WITH)))->response()->setStatusCode($created ? 201 : 200);
    }

    public function move(Request $request, Supplier $supplier, FeaturedPlacement $placement): JsonResponse
    {
        Gate::authorize('billing', $supplier);
        $data = $request->validate(['starts_on' => ['bail', 'required', 'string', 'date_format:Y-m-d']]);

        return response()->json(['data' => FeaturedWeekService::present($this->weeks->move($supplier, $placement, $request->user(), $data['starts_on']))]);
    }

    public function refundRequest(Request $request, Supplier $supplier, FeaturedPlacement $placement): JsonResponse
    {
        Gate::authorize('billing', $supplier);

        return response()->json(['data' => FeaturedWeekService::present($this->weeks->askRefund($supplier, $placement, $request->user()))]);
    }
}
