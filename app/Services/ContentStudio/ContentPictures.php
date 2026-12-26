<?php

namespace App\Services\ContentStudio;

use App\Enums\ContentLayout;
use App\Enums\PromoRatio;
use App\Models\ContentTemplate;
use App\Models\Supplier;
use App\Services\Promo\SamplePhoto;
use App\Support\ContentStudio\ContentDesign;
use App\Support\ContentStudio\ContentPainter;
use GdImage;
use Illuminate\Support\Facades\Storage;

/** Turns a snapshot and a design into a picture file. Photos and logo are read here, so a hidden or withdrawn one is never drawn. */
final class ContentPictures
{
    public const PREVIEW_WIDTH = 720;

    private const THUMB_WIDTH = 480;

    public function __construct(private readonly ContentPhotos $photos) {}

    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, mixed>  $design  normalized
     * @param  'jpg'|'png'  $format
     */
    public function draw(ContentLayout $layout, array $payload, array $design, PromoRatio $ratio, string $format, ?int $width = null, int $slide = 1): string
    {
        self::makeRoom();
        $found = $this->photos->find(array_column($design['photos'], 'id'));
        $photos = [];
        foreach ($design['photos'] as $photo) {
            $item = $found[$photo['id']] ?? null;
            $image = $item === null ? null : ContentPhotos::open(ContentPhotos::path($item->mediaAsset));
            if ($image !== null) {
                $photos[] = ['image' => $image, 'credit' => $item->supplier->name] + $photo;
            }
        }
        $logo = ($payload['supplier']['has_logo'] ?? false) && ! in_array('logo', $design['hidden'], true)
            ? ContentPhotos::open(ContentPhotos::path(Supplier::query()->promotable()->where('ulid', $payload['supplier']['supplier'])->with('logo')->first()?->logo, 'card')) : null;

        return (new ContentPainter($layout, $payload, $design, $photos, $logo, self::site(), $ratio))->render($format, $width, $slide);
    }

    /** Small picture for lists, kept until something it shows changes. */
    public function thumbnail(ContentLayout $layout, array $payload, array $design, PromoRatio $ratio, string $folder): string
    {
        $paths = $this->photos->find(array_column($design['photos'], 'id'))->map(fn ($item) => ContentPhotos::path($item->mediaAsset))->sortKeys()->all();
        $hash = substr(hash('sha256', json_encode([ContentPainter::VERSION, self::site(), $layout, $payload, $design, $ratio, $paths], JSON_THROW_ON_ERROR)), 0, 24);
        $disk = Storage::disk('local');
        $path = "content-studio/{$folder}/thumbs/{$hash}.jpg";
        if ($disk->exists($path) && ($bytes = $disk->get($path)) !== null) {
            return $bytes;
        }
        $bytes = $this->draw($layout, $payload, $design, $ratio, 'jpg', self::THUMB_WIDTH);
        $disk->delete($disk->files("content-studio/{$folder}/thumbs"));
        $disk->put($path, $bytes);

        return $bytes;
    }

    /** A template with plain stand-ins ("Business name"), for choosing a layout. Never used in a post. */
    public function sample(ContentTemplate $template, PromoRatio $ratio): string
    {
        self::makeRoom();
        $layout = $template->layout;
        $look = ContentDesign::PALETTES[$template->palette];
        $names = ['First business', 'Second business', 'Third business', 'Fourth business', 'Fifth business'];
        $lines = array_map(fn (string $name) => ['name' => $name, 'value' => 0], $layout === ContentLayout::CategoryHighlight ? ['First town', 'Second town', 'Third town'] : ['First service', 'Second service', 'Third service', 'Fourth service']);
        $payload = [
            'basis' => 'Sample layout. A real post says here what was counted.', 'ordered' => true, 'name' => $layout === ContentLayout::LocationHighlight ? 'Town name' : 'Service name', 'count' => 0, 'lines' => $lines,
            'entries' => array_map(fn (string $name, int $i) => ['place' => $i + 1, 'name' => $name, 'category' => 'Service', 'town' => 'Town'], $names, array_keys($names)),
            'stats' => array_map(fn (string $label) => ['key' => $label, 'label' => $label, 'value' => 0, 'rows' => []], ['First figure', 'Second figure', 'Third figure', 'Fourth figure']),
        ];
        if (in_array('supplier', $layout->shapes(), true)) {
            $payload['supplier'] = ['supplier' => '', 'slug' => 'business-name', 'name' => 'Business name', 'category' => 'Service', 'town' => 'Town', 'intro' => 'The introduction from the public profile.', 'services' => ['First service', 'Second service']];
        } elseif ($layout === ContentLayout::PromotionalBanner) {
            unset($payload['name'], $payload['count']);
        }
        $design = ContentDesign::normalize([
            'headline' => match ($layout) {
                ContentLayout::SupplierSpotlight => 'Supplier spotlight', ContentLayout::FeaturedPortfolio => 'Portfolio spotlight', default => 'Your headline here'
            },
            'subtitle' => $layout === ContentLayout::FeaturedPortfolio ? 'Album title' : 'A short line below it', 'description' => 'One or two sentences about the post.',
            'points' => ['The first tip goes here.', 'The second tip goes here.', 'The third tip goes here.', 'The fourth tip goes here.'],
            'cta' => 'Button text', 'footer' => 'Footer text', 'palette' => $template->palette, 'typography' => $template->typography, 'hidden' => $template->hidden_sections ?? [],
        ], $layout);
        $photos = array_map(fn (int $i) => ['image' => SamplePhoto::make($look, $i), 'credit' => 'Business name', 'x' => 0.5, 'y' => 0.5, 'zoom' => 1.0], $layout->photos() === 0 ? [] : range(0, $layout->photos() - 1));

        return (new ContentPainter($layout, $payload, $design, $photos, null, self::site(), $ratio))->render('jpg', self::THUMB_WIDTH);
    }

    /** A stored picture, small, for lists. */
    public function shrink(string $png): string
    {
        self::makeRoom();
        $image = imagecreatefromstring($png);

        return self::jpeg(imagescale($image, self::THUMB_WIDTH) ?: $image);
    }

    public function toJpeg(string $png): string
    {
        self::makeRoom();

        return self::jpeg(imagecreatefromstring($png));
    }

    private static function jpeg(GdImage $image): string
    {
        ob_start();
        imagejpeg($image, null, 92);

        return (string) ob_get_clean();
    }

    /** The site address as people type it. */
    public static function site(): string
    {
        return (string) preg_replace('#^https?://(www\.)?#', '', rtrim((string) config('app.url'), '/'));
    }

    private static function makeRoom(): void
    {
        // shortcut: drawn in the web request (throttled), move to the queue if hosting memory is small.
        $limit = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limit > 0 && $limit < 512 * 1024 * 1024) {
            ini_set('memory_limit', '512M');
        }
    }
}
