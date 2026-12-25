<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\FeaturedLabel;
use App\Http\Controllers\Controller;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Billing\FeaturedPlacementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Schedules labeled featured placements (WP-4.4, `featured.manage`). A reason is required and audited (BR-256). */
class FeaturedPlacementController extends Controller
{
    public function __construct(private readonly FeaturedPlacementService $featured) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['status' => ['sometimes', Rule::in(['upcoming', 'all'])]]);
        $query = FeaturedPlacement::query()->with(['supplier', 'category', 'location', 'payment']);
        if (($data['status'] ?? 'upcoming') === 'upcoming') {
            $query->where('ends_at', '>', now())->takesPlace();
        }

        $placements = $query->orderBy('starts_at')->limit(200)->get();
        $showable = $this->featured->showable($placements);

        return response()->json(['data' => $placements->map(fn ($p) => [...self::present($p), 'showing' => in_array($p->id, $showable, true)])]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'supplier' => ['required', 'string', 'max:160'],
            'category' => ['sometimes', 'nullable', 'string', 'max:160'],
            'location' => ['sometimes', 'nullable', 'string', 'max:160'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after:starts_at', 'after:now'],
            'label' => ['sometimes', Rule::enum(FeaturedLabel::class)],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            // Either a reference or an explicit "no payment", so a forgotten reference is never saved as a free place.
            'no_payment' => ['sometimes', 'boolean'],
            'payment_reference' => [Rule::requiredIf(! $request->boolean('no_payment')), Rule::prohibitedIf($request->boolean('no_payment')), 'nullable', 'string', 'min:4', 'max:100'],
        ], ['payment_reference.required' => 'Enter the payment reference, or choose "No payment for this place".']);
        $supplier = Supplier::query()->where('slug', $data['supplier'])->firstOr(fn () => throw ValidationException::withMessages(['supplier' => 'No business with that address.']));
        $category = empty($data['category']) ? null : SupplierCategory::query()->where('slug', $data['category'])->where('is_active', true)
            ->firstOr(fn () => throw ValidationException::withMessages(['category' => 'Choose an active category.']));
        $location = empty($data['location']) ? null : Location::query()->where('slug', $data['location'])->where('is_active', true)
            ->firstOr(fn () => throw ValidationException::withMessages(['location' => 'Choose an active place.']));
        $placement = $this->featured->create($supplier, $category, $location,
            // Stored in UTC: Laravel writes a date's wall time as given, so an +08:00 offset must be converted first.
            Carbon::parse($data['starts_at'])->utc(), Carbon::parse($data['ends_at'])->utc(),
            FeaturedLabel::from($data['label'] ?? 'Featured'), $request->user(), $data['reason'], $data['payment_reference'] ?? null);

        return response()->json(['data' => self::present($placement->load(['supplier', 'category', 'location', 'payment']))], 201);
    }

    public function end(Request $request, FeaturedPlacement $placement): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:500']]);

        return response()->json(['data' => self::present($this->featured->end($placement, $request->user(), $data['reason'])->load(['supplier', 'category', 'location', 'payment']))]);
    }

    /** @return array<string, mixed> */
    private static function present(FeaturedPlacement $p): array
    {
        return [
            'id' => $p->ulid,
            'supplier' => ['name' => $p->supplier->name, 'slug' => $p->supplier->slug],
            'category' => $p->category ? ['name' => $p->category->name, 'slug' => $p->category->slug] : null,
            'location' => $p->location ? ['name' => $p->location->name, 'slug' => $p->location->slug] : null,
            'starts_at' => $p->starts_at->toIso8601String(),
            'ends_at' => $p->ends_at->toIso8601String(),
            'label' => $p->label->value,
            'payment_reference' => $p->payment_reference ?? $p->payment?->payer_reference,
            'week' => $p->weekState(), // null for a place an admin gave
        ];
    }
}
