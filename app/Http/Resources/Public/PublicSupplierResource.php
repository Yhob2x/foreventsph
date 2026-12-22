<?php

namespace App\Http\Resources\Public;

use App\Enums\PortfolioItemType;
use App\Support\Media\ImageSrcset;
use App\Support\Media\VideoLink;
use App\Support\Suppliers\FacebookMessengerUrl;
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

        return [
            'slug' => $supplier->slug,
            'name' => $supplier->name,
            'tagline' => $supplier->tagline,
            'description' => $supplier->description,
            'years_in_business' => $supplier->years_in_business,
            'verification_status' => $supplier->verification_status?->value,
            'published_at' => $supplier->published_at?->toISOString(),
            'min_package_price' => $supplier->min_package_price,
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
            ])->values()),
            'packages' => $this->whenLoaded('packages', fn () => $supplier->packages->map(fn ($package) => [
                'name' => $package->name,
                'description' => $package->description,
                'category' => $package->category ? ['slug' => $package->category->slug, 'name' => $package->category->name] : null,
                'service' => $package->service?->name,
                'price_type' => $package->price_type?->value,
                'price_from' => $package->price_from,
                'price_to' => $package->price_to,
                'min_guests' => $package->min_guests,
                'max_guests' => $package->max_guests,
                'inclusions' => $package->inclusions,
            ])->values()),
            'portfolio' => $this->whenLoaded('portfolioItems', fn () => $this->portfolio($appreciated)->values()),
            'albums' => $this->when($supplier->relationLoaded('portfolioAlbums') && $supplier->relationLoaded('portfolioItems'),
                fn () => $this->albums($this->portfolio($appreciated))),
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

        return $supplier->portfolioItems->mapWithKeys(function ($item) use ($appreciated, $albums) {
            $variants = $item->mediaAsset?->variants ?? [];
            $variant = $variants['large'] ?? $variants['card'] ?? null;
            $video = $item->item_type === PortfolioItemType::VideoLink ? VideoLink::parse($item->external_video_url) : null;
            $album = $albums->get($item->portfolio_album_id);

            return [$item->id => [
                'id' => $item->ulid, // same id as the public feed, so a feed card can open this photo
                'type' => $item->item_type->value,
                'video' => $video === null ? null : ['provider' => $video['provider'], 'embed_url' => $video['embed_url']],
                'album' => $album === null ? null : ['id' => $album->ulid, 'title' => $album->title],
                'appreciations' => (int) $item->appreciations_count,
                'views' => (int) $item->views_count,
                'appreciated' => $appreciated->has($item->id),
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
                'items' => $items->pluck('id')->values(),
                'count' => $items->count(),
            ];
        })->filter()->values();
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
