<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\PromoEventType;
use App\Enums\PromoPalette;
use App\Http\Controllers\Controller;
use App\Http\Requests\Promo\PromoContentRequest;
use App\Http\Resources\Promo\PromoTemplateResource;
use App\Models\Supplier;
use App\Services\Entitlements\EntitlementService;
use App\Services\Promo\PromoContentBuilder;
use App\Services\Promo\PromoStudioService;
use App\Support\Media\ImageSrcset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Promo Studio library for one business (WP-2.15): what it may use, the templates and their previews. */
class PromoTemplateController extends Controller
{
    public function __construct(
        private readonly PromoStudioService $studio,
        private readonly PromoContentBuilder $contents,
    ) {}

    /** What the studio needs once: plan access and the supplier's own material. */
    public function studio(Supplier $supplier, EntitlementService $entitlements): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $plan = $entitlements->planFor($supplier);
        $ended = $supplier->subscriptions()->whereNotNull('started_at')->latest('id')->first();

        return response()->json(['data' => [
            'access' => [
                'premium' => $this->studio->hasPremium($supplier),
                // Open because of a rank held now, not the plan: the studio labels it "Unlocked by your ranking".
                'unlocked_by_ranking' => ! $this->studio->planHasPremium($supplier) && $this->studio->unlockedByRanking($supplier),
                'plan' => ['code' => $plan->code, 'name' => $plan->name],
                // A subscription that ran out, so the studio can say why saved premium designs are locked.
                'ended_at' => $plan->is_default ? ($ended?->expired_at ?? $ended?->cancelled_at)?->toISOString() : null,
                // Null: the studio says premium is not open yet instead of asking for money.
                'checkout_url' => $this->studio->checkoutUrl($supplier),
            ],
            'categories' => $supplier->categories()->where('is_active', true)->orderByPivot('sort_order')->get()->map(fn ($category) => ['slug' => $category->slug, 'name' => $category->name]),
            'photos' => $this->contents->photos($supplier)->map(function ($item) {
                $variants = $item->mediaAsset->publicVariants();

                return ['id' => $item->ulid, 'url' => ($variants['thumb'] ?? $variants['card'] ?? $variants['large'])['url'], 'srcset' => ImageSrcset::from($variants), 'alt' => $item->alt_text ?: $item->caption];
            }),
            'offers' => $this->contents->offers($supplier),
            'profile' => [
                // For the ready-to-paste caption.
                'name' => $supplier->name,
                'town' => $supplier->baseLocation?->name,
                'public' => $this->contents->profileUrl($supplier) !== null,
                'has_logo' => $supplier->logo_media_asset_id !== null,
                'contacts' => $this->contents->contacts($supplier),
            ],
            'palettes' => array_map(fn (PromoPalette $palette) => ['key' => $palette->value, 'name' => $palette->label(), 'colors' => array_values(Arr::only($palette->colors(), ['paper', 'ink', 'accent']))], PromoPalette::cases()),
            'limits' => [...PromoContentBuilder::LIMITS, 'details' => PromoContentBuilder::MAX_DETAILS, 'detail_length' => PromoContentBuilder::DETAIL_LENGTH],
        ]]);
    }

    public function index(Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return response()->json(['data' => PromoTemplateResource::collection($this->studio->library())]);
    }

    public function show(Supplier $supplier, string $template): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $item = $this->studio->liveTemplate($template);

        return response()->json(['data' => [
            ...(new PromoTemplateResource($item))->resolve(),
            'allowed' => $this->studio->allows($supplier, $item),
            'defaults' => $this->contents->defaults($supplier, $item),
        ]]);
    }

    public function preview(PromoContentRequest $request, Supplier $supplier, string $template): Response
    {
        // A saved design keeps its preview after the template left the library.
        $item = $supplier->promoDesigns()->whereRelation('template', 'ulid', $template)->with('template')->first()?->template ?? $this->studio->liveTemplate($template);

        return self::image($this->studio->preview($supplier, $item, $request->ratio($item), $request->content($supplier, $item)), 'jpg');
    }

    public function event(Request $request, Supplier $supplier, string $template): Response
    {
        Gate::authorize('update', $supplier);
        $type = $request->validate(['type' => ['required', Rule::in(array_column(PromoEventType::FROM_BROWSER, 'value'))]])['type'];
        $this->studio->record($this->studio->liveTemplate($template), $supplier, PromoEventType::from($type));

        return response()->noContent();
    }

    /** Private: a preview shows one supplier's design. */
    public static function image(string $bytes, string $format): Response
    {
        return response($bytes, 200, ['Content-Type' => $format === 'png' ? 'image/png' : 'image/jpeg', 'Cache-Control' => 'private, no-store']);
    }
}
