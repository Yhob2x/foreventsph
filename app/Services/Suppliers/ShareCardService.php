<?php

namespace App\Services\Suppliers;

use App\Enums\ShareCardTemplate;
use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\ShareCard;
use App\Support\ShareCards\ShareCardRenderer;
use App\Support\ShareCards\ShareCardStyle;
use GdImage;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Social share cards built from a supplier's public profile. Every method expects a supplier loaded by
 * {@see SupplierDiscoveryController::show()}, which returns 404 for a profile that is
 * not public and loads only public photos, so nothing hidden can reach a card.
 */
class ShareCardService
{
    /** Private: cards are only served after the checks above. Old files go with `share-cards:prune`. */
    public const DISK = 'local';

    public const DIRECTORY = 'share-cards';

    public function __construct(private readonly ShareCardRenderer $renderer) {}

    /**
     * `$photo` makes a card for that work; `$feature` a profile card showing that photo. An id that is not a
     * public photo of this supplier is ignored.
     */
    public function card(Supplier $supplier, ?ShareCardTemplate $template = null, ?string $photo = null, ?string $feature = null): ShareCard
    {
        $category = $supplier->categories->first();
        $style = ShareCardStyle::for($category);
        $photos = $supplier->portfolioItems->filter(fn (PortfolioItem $item) => $this->path($item->mediaAsset, 'large') !== null);
        $work = $photo === null ? null : $photos->firstWhere('ulid', $photo);
        $album = $work === null ? null : $supplier->portfolioAlbums->firstWhere('id', $work->portfolio_album_id);
        // Unless one is chosen: the photo people appreciated most, then the supplier's own order.
        $shown = $work ?? ($feature === null ? null : $photos->firstWhere('ulid', $feature)) ?? $photos->sortByDesc('appreciations_count')->first();

        $name = CardCanvas::clean($supplier->name) ?? 'Event supplier';
        $title = $work === null ? null : CardCanvas::clean($work->caption) ?? CardCanvas::clean($album?->title);

        return new ShareCard(
            template: $template ?? $style->template,
            style: $style,
            work: $work !== null,
            title: $title ?? $name,
            byline: $title === null ? null : $name,
            category: CardCanvas::clean($category?->name),
            text: $work === null ? CardCanvas::clean(Str::limit((string) ($supplier->tagline ?: $supplier->description), 220)) : null,
            location: CardCanvas::clean($album?->location?->name ? $this->placeName($album->location->name) : $this->base($supplier)),
            url: rtrim((string) config('app.url'), '/').'/suppliers/'.rawurlencode($supplier->slug).($work === null ? '' : '#photo-'.$work->ulid),
            photoPath: $this->path($shown?->mediaAsset, 'large') ?? $this->path($supplier->cover, 'large'),
            logoPath: $this->path($supplier->logo, 'thumb'),
        );
    }

    /** Address of the card image. `v` changes with the content, so link previews never keep an old picture. */
    public function imageUrl(Supplier $supplier, ShareCard $card, ?string $feature = null): string
    {
        return rtrim((string) config('app.url'), '/').'/share/suppliers/'.rawurlencode($supplier->slug).'/card?'.http_build_query(array_filter([
            'photo' => $card->work ? Str::after($card->url, '#photo-') : null,
            'feature' => $card->work ? null : $feature,
            'template' => $card->template->value,
            'v' => substr($card->hash(), 0, 12),
        ]));
    }

    /** @param 'jpg'|'png' $format */
    public function image(Supplier $supplier, ShareCard $card, string $format): string
    {
        $disk = Storage::disk(self::DISK);
        $path = self::DIRECTORY."/{$supplier->ulid}/{$card->hash()}.{$format}";
        $cached = $disk->exists($path) ? $disk->get($path) : null;
        if ($cached !== null) {
            return $cached;
        }

        // A very long menu photo decodes to about 100 MB.
        // shortcut: drawn in the web request (throttle 120/min, cached per card), move to the queue if hosting memory is small.
        if (ini_parse_quantity((string) ini_get('memory_limit')) > 0 && ini_parse_quantity((string) ini_get('memory_limit')) < 512 * 1024 * 1024) {
            ini_set('memory_limit', '512M');
        }
        $photo = $this->open($card->photoPath);
        $logo = $this->open($card->logoPath);
        $bytes = $this->renderer->render($card, $photo, $logo, $format);

        // A photo file that is missing right now must not leave a card without it in the cache.
        if (($photo !== null || $card->photoPath === null) && ($logo !== null || $card->logoPath === null)) {
            $temporary = $path.'.'.Str::random(8);
            if ($disk->put($temporary, $bytes)) {
                $disk->move($temporary, $path);
            }
        }

        return $bytes;
    }

    private function open(?string $path): ?GdImage
    {
        $bytes = $path === null ? null : Storage::disk('public')->get($path);
        $image = $bytes === null ? false : @imagecreatefromstring($bytes);

        return $image === false ? null : $image;
    }

    private function path(?MediaAsset $asset, string $variant): ?string
    {
        if ($asset === null || $asset->visibility?->value !== 'public') {
            return null;
        }
        $variants = $asset->publicVariants();

        return ($variants[$variant] ?? $variants['large'] ?? $variants['card'] ?? null)['path'] ?? null;
    }

    private function base(Supplier $supplier): ?string
    {
        $place = $supplier->baseLocation;

        return $place === null ? null : implode(', ', array_filter([$this->placeName($place->name), $place->parent?->name]));
    }

    /** "City of Kabankalan" (the official list) reads "Kabankalan City", as people say it. */
    private function placeName(string $name): string
    {
        return (string) preg_replace('/^City of (.+)$/', '$1 City', $name);
    }
}
