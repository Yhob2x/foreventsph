<?php

namespace App\Services\ContentStudio;

use App\Enums\ContentType;
use App\Enums\PortfolioItemType;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Support\Media\DrivePhotos;
use GdImage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;

/** Photos a post may show: public, approved portfolio photos of businesses that agreed. There is no other image source. */
final class ContentPhotos
{
    /** @return Builder<PortfolioItem> */
    public function usable(): Builder
    {
        return PortfolioItem::query()->publicWork()->where('item_type', PortfolioItemType::Image)->whereHas('supplier', fn ($q) => $q->promotable());
    }

    /**
     * Photos that fit a post: a post about one business shows only its own, one about an album only that album's.
     *
     * @param  array<string, mixed>  $payload
     * @param  array<string, mixed>  $filters
     * @return Builder<PortfolioItem>
     */
    public function for(ContentType $type, array $payload, array $filters): Builder
    {
        $places = array_filter(['category' => $payload['shape'] === 'category' ? $payload['slug'] : null, 'location' => $payload['shape'] === 'location' ? $payload['slug'] : null]);

        return $this->usable()
            ->when($payload['shape'] === 'supplier', fn ($q) => $q->whereRelation('supplier', 'ulid', $payload['supplier']['supplier']))
            ->when($type === ContentType::FeaturedPortfolio, fn ($q) => $q->whereRelation('album', 'ulid', $filters['album']))
            // Beside the name of a service or town, only work of businesses found there.
            ->when($places !== [], fn ($q) => $q->whereHas('supplier', fn ($supplier) => $supplier->matchingDiscovery($places)));
    }

    /** @param list<string> $ulids @return Collection<string, PortfolioItem> by ulid; missing ones may not be used (any more) */
    public function find(array $ulids): Collection
    {
        return $ulids === [] ? collect() : $this->usable()->whereIn('ulid', $ulids)->with(['mediaAsset', 'supplier', 'album'])->get()
            ->filter(fn (PortfolioItem $item) => self::path($item->mediaAsset) !== null)->keyBy('ulid');
    }

    /** One photo as the editor lists it; needs mediaAsset, supplier and album. @return array{id: string, url: string, business: string, album: ?string} */
    public static function card(PortfolioItem $item): array
    {
        return ['id' => $item->ulid, 'url' => Storage::disk('public')->url(self::path($item->mediaAsset, 'card')), 'business' => $item->supplier->name, 'album' => $item->album?->title];
    }

    public static function path(?MediaAsset $asset, string $variant = 'large'): ?string
    {
        if ($asset === null || $asset->visibility?->value !== 'public') {
            return null;
        }
        $variants = $asset->publicVariants();

        return ($variants[$variant] ?? $variants['large'] ?? $variants['card'] ?? null)['path'] ?? null;
    }

    /** At most 1600 px on the long side, so three photos fit in memory. */
    public static function open(?string $path): ?GdImage
    {
        $bytes = app(DrivePhotos::class)->read($path, required: true);
        $image = $bytes === null ? false : @imagecreatefromstring($bytes);
        if ($image === false) {
            return null;
        }
        $shrink = 1600 / max(imagesx($image), imagesy($image));

        return $shrink < 1 ? (imagescale($image, max(1, (int) round(imagesx($image) * $shrink)), max(1, (int) round(imagesy($image) * $shrink))) ?: $image) : $image;
    }
}
