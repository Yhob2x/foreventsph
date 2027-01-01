<?php

namespace App\Http\Resources\Public;

use App\Enums\CategoryAttributeScope;
use App\Enums\PortfolioItemType;
use App\Enums\PriceUnit;
use App\Models\CategoryAttribute;
use App\Models\ConsentText;
use App\Services\Suppliers\SupplierRecognition;
use App\Support\Media\ImageSrcset;
use App\Support\Media\VideoLink;
use App\Support\ShareCards\ShareCardStyle;
use App\Support\Suppliers\FacebookMessengerUrl;
use App\Support\Suppliers\OfferingSpecs;
use App\Support\Suppliers\SupplierDetails;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Explicit public allowlist; never serialize supplier or media models directly.
 */
class PublicSupplierResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $supplier = $this->resource;
        // Which profile photos the signed-in visitor appreciated (WP-2.3); one query, detail only.
        $user = $request->user('sanctum');
        $appreciated = $user && $supplier->relationLoaded('portfolioItems')
            ? DB::table('portfolio_appreciations')->where('user_id', $user->id)
                ->whereIn('portfolio_item_id', $supplier->portfolioItems->pluck('id'))->pluck('portfolio_item_id')->flip()
            : collect();
        $portfolio = $supplier->relationLoaded('portfolioItems') ? $this->portfolio($appreciated) : collect();
        $albums = $supplier->relationLoaded('portfolioAlbums') && $supplier->relationLoaded('portfolioItems') ? $this->albums($portfolio) : null;
        $definitions = $this->definitions();

        return [
            'slug' => $supplier->slug,
            'name' => $supplier->name,
            'tagline' => $supplier->tagline,
            'description' => $supplier->description,
            'years_in_business' => $supplier->years_in_business,
            'verification_status' => $supplier->verification_status?->value,
            // Factual badges from columns only (recognition audit R-2); never bought, never ranking (D-5).
            'badges' => app(SupplierRecognition::class)->badges($supplier),
            'published_at' => $supplier->published_at?->toISOString(),
            'min_package_price' => $supplier->min_package_price,
            // Cards only: "per head" and the like, so a price per person never looks like the price of the event.
            'min_package_price_basis' => $this->whenLoaded('cheapestPackage', fn () => $supplier->cheapestPackage?->priceBasis()
                ?? ($supplier->cheapestPackage?->service?->price_unit === PriceUnit::PerHead ? 'per head' : null)),
            // Only when a customer asked about a date (BR-097): `not_set` is never shown as available.
            'availability' => $this->when(array_key_exists('availability_status', $supplier->getAttributes()), fn () => $supplier->getAttribute('availability_status') ?? 'not_set'),
            // Profile only: whether its calendar says anything from today on (WP-9.51).
            'has_calendar' => $this->when(array_key_exists('has_calendar', $supplier->getAttributes()), fn () => (bool) $supplier->getAttribute('has_calendar')),
            'public_portfolio_count' => (int) ($supplier->public_portfolio_count ?? 0),
            'base_location' => $this->whenLoaded('baseLocation', fn () => $supplier->baseLocation ? [
                'slug' => $supplier->baseLocation->slug,
                'name' => $supplier->baseLocation->name,
                'parent' => $supplier->baseLocation->parent ? [
                    'slug' => $supplier->baseLocation->parent->slug,
                    'name' => $supplier->baseLocation->parent->name,
                ] : null,
            ] : null),
            'service_areas' => $this->whenLoaded('serviceAreas', fn () => $supplier->serviceAreas->map(fn ($location) => [
                'slug' => $location->slug,
                'name' => $location->name,
                'parent' => $location->parent ? ['slug' => $location->parent->slug, 'name' => $location->parent->name] : null,
            ])->values()),
            'categories' => $this->whenLoaded('categories', fn () => $supplier->categories->map(fn ($category) => [
                'slug' => $category->slug, 'name' => $category->name, 'icon_key' => $category->icon_key,
            ])->values()),
            // Profile emphasis from the primary category, and supplier-declared details (WP-2.12, §7).
            'presentation' => $this->whenLoaded('categories', fn () => $supplier->categories->first()?->presentation?->value ?? 'gallery'),
            'highlights' => $this->whenLoaded('categories', fn () => SupplierDetails::highlights($supplier)),
            'attributes' => $this->whenLoaded('categories', fn () => SupplierDetails::grouped($supplier)),
            'event_types' => $this->whenLoaded('eventTypes', fn () => $supplier->eventTypes->map(fn ($event) => [
                'slug' => $event->slug, 'name' => $event->name,
            ])->values()),
            'services' => $this->whenLoaded('services', fn () => $supplier->services->map(fn ($service) => [
                'name' => $service->name,
                'description' => $service->description,
                'category' => $service->category ? ['slug' => $service->category->slug, 'name' => $service->category->name] : null,
                'price_from' => $service->price_from,
                'price_to' => $service->price_to,
                'price_unit' => $service->price_unit?->value,
                // Display-only specs and the cover of a linked album (WP-2.13, §5.4).
                'specs' => OfferingSpecs::labeled($service->specs, $service->supplier_category_id, $definitions->get(CategoryAttributeScope::Service->value, collect())),
                'cover' => $this->serviceCover($service->id, $albums),
            ])->values()),
            'packages' => $this->whenLoaded('packages', fn () => $supplier->packages->map(fn ($package) => [
                'id' => $package->ulid,
                // A package for a whole event (WP-8.2), with the visible album that has its photos and credited suppliers.
                'full_event' => $package->fullEventType?->is_active ? $package->fullEventType->name : null,
                'album' => $albums?->first(fn (array $album) => $album['_model']->id === $package->portfolio_album_id)['id'] ?? null,
                'name' => $package->name,
                'description' => $package->description,
                'category' => $package->category ? ['slug' => $package->category->slug, 'name' => $package->category->name] : null,
                'service' => $package->service?->is_active ? $package->service->name : null,
                'price_type' => $package->price_type?->value,
                'price_from' => $package->price_from,
                'price_to' => $package->price_to,
                'min_guests' => $package->min_guests,
                'max_guests' => $package->max_guests,
                'inclusions' => $package->inclusions ?? [],
                // What this price is for, as the supplier said on the package; it wins over the linked service (WP-9.17).
                'price_basis' => $package->priceBasis(),
                'details' => $package->publicDetails(),
                // The linked service's unit, so a menu reads "per head" only when the supplier priced it so (WP-2.13).
                'price_unit' => $package->service?->is_active ? $package->service->price_unit?->value : null,
                'specs' => OfferingSpecs::labeled($package->specs, $package->supplier_category_id, $definitions->get(CategoryAttributeScope::Package->value, collect())),
            ])->values()),
            'portfolio' => $this->whenLoaded('portfolioItems', fn () => $portfolio->values()),
            'albums' => $this->when($albums !== null, fn () => $albums->map(function (array $album) use ($definitions) {
                $tags = $this->albumTags($album['_model'], $definitions->get(CategoryAttributeScope::Album->value, collect()));
                $album['_collaborators'] = $album['_model']->relationLoaded('publicCollaborators') ? $album['_model']->publicCollaborators : collect();
                unset($album['_model']);

                $credits = $album['_collaborators'];
                unset($album['_collaborators']);

                return $album + ['tags' => $tags, 'collaborators' => self::collaborators($credits)];
            })->values()),
            // Albums of other suppliers that credit this one, accepted only (WP-2.17); never this supplier's own work.
            'collaborations' => $this->whenLoaded('publicCollaborations', fn () => $supplier->publicCollaborations->map(function ($row) {
                $album = $row->album;
                $first = $album->items->first();
                $cover = $album->coverItem !== null && $album->items->contains('id', $album->coverItem->id) ? $album->coverItem : $first;

                return [
                    'album' => ['id' => $album->ulid, 'title' => $album->title, 'photo' => $first?->ulid],
                    'cover' => $cover?->mediaAsset ? ['url' => self::publicMediaUrl($cover->mediaAsset), 'srcset' => ImageSrcset::from($cover->mediaAsset->variants)] : null,
                    'owner' => ['name' => $album->supplier->name, 'slug' => $album->supplier->slug],
                    'role' => $row->roleName(),
                ];
            })->values()),
            // Real totals over public photos and saves; display only, never ranking (WP-2.3).
            'appreciations' => (int) ($supplier->public_appreciations ?? 0),
            'saves' => (int) ($supplier->saves_count ?? 0),
            'views' => (int) ($supplier->public_views ?? 0),
            'preview_photos' => $this->whenLoaded('previewPhotos', fn () => $supplier->previewPhotos
                ->map(fn ($item) => [
                    'url' => $this->publicMediaUrl($item->mediaAsset),
                    'srcset' => $item->mediaAsset?->visibility?->value === 'public' ? ImageSrcset::from($item->mediaAsset->variants) : null,
                ])
                ->filter(fn ($photo) => $photo['url'] !== null)->values()),
            'logo_url' => $this->publicMediaUrl($supplier->logo),
            'cover_url' => $this->publicMediaUrl($supplier->cover),
            'cover_srcset' => $this->publicMediaUrl($supplier->cover) === null ? null : ImageSrcset::from($supplier->cover->variants),
            // Profile only: the wording an inquiry is stored with (BR-132), so the form never shows another version.
            'inquiry_consent' => $this->whenLoaded('services', fn () => ConsentText::current('inquiry.share_with_supplier')->value('body')),
            // Profile only: the share card design suggested for the main category (WP-2.14).
            'share_template' => $this->whenLoaded('services', fn () => ShareCardStyle::for($supplier->categories->first())->template->value),
            'contact' => [
                'email' => $supplier->public_email,
                'phone' => $supplier->public_phone,
                'facebook' => $supplier->facebook_url,
                'messenger_url' => FacebookMessengerUrl::fromFacebookUrl($supplier->facebook_url),
                'instagram' => $supplier->instagram_url,
                'tiktok' => $supplier->tiktok_url,
                'website' => $supplier->website_url,
                'address' => $supplier->show_address ? $supplier->address_line : null,
            ],
        ];
    }

    /**
     * Public portfolio items keyed by row id (internal only): photos with a public variant, and video
     * links (an embed, never a third-party thumbnail, UI_UX §19). Album details only for visible albums.
     *
     * @return Collection<int, array<string, mixed>>
     */
    private function portfolio(Collection $appreciated): Collection
    {
        $supplier = $this->resource;
        $albums = $supplier->relationLoaded('portfolioAlbums') ? $supplier->portfolioAlbums->keyBy('id') : collect();
        $byAlbum = $supplier->portfolioItems->groupBy('portfolio_album_id');

        return $supplier->portfolioItems->mapWithKeys(function ($item) use ($appreciated, $albums, $byAlbum) {
            $variants = $item->mediaAsset?->variants ?? [];
            $variant = $variants['large'] ?? $variants['card'] ?? null;
            $video = $item->item_type === PortfolioItemType::VideoLink ? VideoLink::parse($item->external_video_url) : null;
            $album = $albums->get($item->portfolio_album_id);
            // An album is appreciated as a whole (owner 2026-12-30): each of its photos carries the album's count and state.
            $work = $album === null ? collect([$item]) : $byAlbum->get($album->id);

            return [$item->id => [
                'id' => $item->ulid, // same id as the public feed, so a feed card can open this photo
                'type' => $item->item_type->value,
                'video' => $video === null ? null : ['provider' => $video['provider'], 'embed_url' => $video['embed_url']],
                'album' => $album === null ? null : ['id' => $album->ulid, 'title' => $album->title],
                'appreciations' => (int) $work->sum('appreciations_count'),
                'views' => (int) $item->views_count,
                'appreciated' => $work->contains(fn ($photo) => $appreciated->has($photo->id)),
                'caption' => $item->caption,
                'alt_text' => $item->alt_text,
                'image_url' => is_array($variant) && isset($variant['path'])
                    ? Storage::disk($variant['disk'] ?? 'public')->url($variant['path']) : null,
                'srcset' => ImageSrcset::from($variants),
                'width' => $item->mediaAsset?->width,
                'height' => $item->mediaAsset?->height,
            ]];
        })->filter(fn ($item) => $item['image_url'] !== null || $item['video'] !== null);
    }

    /**
     * Visible albums with at least one public item, in the supplier's order (WP-2.10).
     *
     * @param  Collection<int, array<string, mixed>>  $portfolio  keyed by item row id
     */
    private function albums(Collection $portfolio): Collection
    {
        return $this->resource->portfolioAlbums->map(function ($album) use ($portfolio) {
            $items = $portfolio->filter(fn ($item) => ($item['album']['id'] ?? null) === $album->ulid);
            if ($items->isEmpty()) {
                return null;
            }
            $cover = $items->get($album->cover_portfolio_item_id);
            $cover = $cover !== null && $cover['image_url'] !== null ? $cover : $items->first(fn ($item) => $item['image_url'] !== null);

            return [
                'id' => $album->ulid,
                'title' => $album->title,
                'description' => $album->description,
                'event_type' => $album->eventType ? ['slug' => $album->eventType->slug, 'name' => $album->eventType->name] : null,
                'location' => $album->location?->name,
                'event_month' => $album->event_month?->format('Y-m'),
                'category' => $album->category ? ['slug' => $album->category->slug, 'name' => $album->category->name] : null,
                'cover' => $cover === null ? null : ['url' => $cover['image_url'], 'srcset' => $cover['srcset']],
                'layout' => $album->layout->value,
                'items' => $items->pluck('id')->values(),
                'count' => $items->count(),
                '_model' => $album, // internal; removed before output
            ];
        })->filter()->values();
    }

    /**
     * Active album, service and package definitions of the supplier's active categories, by scope (WP-2.13).
     *
     * @return Collection<string, Collection<int, CategoryAttribute>>
     */
    private function definitions(): Collection
    {
        $supplier = $this->resource;
        if (! $supplier->relationLoaded('categories') || ! ($supplier->relationLoaded('services') || $supplier->relationLoaded('packages') || $supplier->relationLoaded('portfolioAlbums'))) {
            return collect();
        }

        return CategoryAttribute::query()->whereIn('supplier_category_id', $supplier->categories->pluck('id'))
            ->whereIn('scope', [CategoryAttributeScope::Album->value, CategoryAttributeScope::Service->value, CategoryAttributeScope::Package->value])
            ->where('is_active', true)->orderBy('sort_order')->orderBy('id')
            ->with(['options' => fn ($q) => $q->where('is_active', true)])->get()
            ->groupBy(fn (CategoryAttribute $attribute) => $attribute->scope->value);
    }

    /**
     * Tag labels that still apply: active options of active album attributes of the album's category, or of
     * the supplier's categories when it has none.
     *
     * @param  Collection<int, CategoryAttribute>  $definitions
     * @return list<string>
     */
    private function albumTags($album, Collection $definitions): array
    {
        if (! $album->relationLoaded('tagOptions')) {
            return [];
        }
        $chosen = $album->tagOptions->pluck('id')->flip();
        $scoped = $album->supplier_category_id === null ? $definitions
            : $definitions->where('supplier_category_id', $album->supplier_category_id);

        return $scoped->flatMap(fn (CategoryAttribute $attribute) => $attribute->options
            ->filter(fn ($option) => $chosen->has($option->id))->pluck('label'))->values()->all();
    }

    /** Cover of the first visible album linked to this service that has a public photo (§5.4). */
    private function serviceCover(int $serviceId, ?Collection $albums): ?array
    {
        return $albums?->first(fn (array $album) => (int) $album['_model']->supplier_service_id === $serviceId && $album['cover'] !== null)['cover'] ?? null;
    }

    /**
     * Accepted, publicly eligible credits on an album (WP-2.17): public card fields only.
     *
     * @return list<array{id: string, name: string, slug: string, logo_url: ?string, role: ?string}>
     */
    public static function collaborators(Collection $rows): array
    {
        return $rows->map(fn ($row) => [
            'id' => $row->supplier->ulid,
            'name' => $row->supplier->name,
            'slug' => $row->supplier->slug,
            'logo_url' => self::publicMediaUrl($row->supplier->logo),
            'role' => $row->roleName(),
        ])->values()->all();
    }

    public static function publicMediaUrl($media): ?string
    {
        if ($media === null || $media->visibility?->value !== 'public') {
            return null;
        }

        $variants = $media->variants ?? [];
        $variant = $variants['card'] ?? $variants['large'] ?? null;

        return is_array($variant) && isset($variant['path'])
            ? Storage::disk($variant['disk'] ?? 'public')->url($variant['path'])
            : null;
    }
}
