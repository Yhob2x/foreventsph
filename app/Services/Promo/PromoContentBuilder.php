<?php

namespace App\Services\Promo;

use App\Enums\PackagePriceType;
use App\Enums\PortfolioItemType;
use App\Enums\PriceUnit;
use App\Enums\PromoComposition;
use App\Enums\PromoPurpose;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\PromoTemplate;
use App\Models\Supplier;
use App\Models\SupplierPackage;
use App\Models\SupplierService;
use App\Support\Media\DrivePhotos;
use App\Support\Promo\PromoContent;
use App\Support\ShareCards\CardCanvas;
use GdImage;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Fills a template with one supplier's real details. The business name, logo, category, place and contacts always
 * come from the profile; photos only from the supplier's own public work, so nothing hidden or removed is drawn.
 */
final class PromoContentBuilder
{
    /** Longest text per field, in characters. */
    public const LIMITS = ['headline' => 70, 'subline' => 120, 'body' => 240, 'price' => 40, 'cta' => 40];

    public const MAX_DETAILS = 6;

    public const DETAIL_LENGTH = 60;

    /** Photos anyone may see on the profile, in the supplier's order. @return Collection<int, PortfolioItem> */
    public function photos(Supplier $supplier): Collection
    {
        return $supplier->portfolioItems()->publicWork()->where('item_type', PortfolioItemType::Image)
            ->with('mediaAsset')->orderBy('sort_order')->orderBy('id')->get()
            ->filter(fn (PortfolioItem $item) => $this->path($item->mediaAsset, 'large') !== null)->values();
    }

    /**
     * What the editor starts with: the template's own wording with the supplier's details, a real service or package
     * where the template promotes one, and the first photos.
     *
     * @return array<string, mixed>
     */
    public function defaults(Supplier $supplier, PromoTemplate $template): array
    {
        $supplier->loadMissing(['categories', 'baseLocation']);
        $copy = $template->copy;
        // A wording that gets too long with a long business name is left out; the layouts then show the name itself.
        $text = function (?string $value, int $limit) use ($supplier): ?string {
            $filled = $value === null ? null : $this->fill($value, [
                'name' => $supplier->name, 'category' => $supplier->categories->first()?->name, 'location' => $supplier->baseLocation?->name,
            ]);

            return mb_strlen((string) $filled) > $limit ? null : $filled;
        };
        // Inclusions are claims about the supplier, so they only come from a real package below. The lists of booking
        // templates are steps and moments of the event.
        $lines = $template->purpose === PromoPurpose::Booking ? $copy['details'] ?? [] : [];
        $content = ['details' => array_values(array_filter(array_map(fn (string $line) => $text($line, self::DETAIL_LENGTH), $lines)))];
        foreach (self::LIMITS as $field => $limit) {
            $content[$field] = $text($copy[$field] ?? null, $limit);
        }
        if ($template->purpose === PromoPurpose::Introduction && filled($supplier->tagline ?: $supplier->description)) {
            $content['body'] = Str::limit((string) ($supplier->description ?: $supplier->tagline), self::LIMITS['body'] - 3);
        }
        $offer = collect($this->offers($supplier))->firstWhere('type', $template->purpose->value);
        if ($offer !== null) {
            $content = array_merge($content, array_filter($offer['content']), Arr::only($offer['content'], ['price', 'details']));
        }
        $fields = $template->composition->fields();
        foreach (PromoComposition::TEXT_FIELDS as $field) {
            if (! in_array($field, $fields, true)) {
                $content[$field] = $field === 'details' ? [] : null;
            }
        }

        return $content + [
            'photos' => $this->photos($supplier)->take($template->composition->photos())->pluck('ulid')->all(),
            'palette' => null, 'accent' => null, 'mirrored' => false, 'mono' => $template->composition->mono(), 'show_logo' => true, 'show_contact' => true, 'show_qr' => true,
        ];
    }

    /**
     * The supplier's active packages and services as text a design can take over.
     *
     * @return list<array{type: string, id: string, name: string, content: array<string, mixed>}>
     */
    public function offers(Supplier $supplier): array
    {
        $packages = $supplier->packages()->where('is_active', true)->orderBy('sort_order')->orderBy('name')->with('service')->get()
            ->map(fn (SupplierPackage $package) => $this->offer('package', $package->ulid, $package->name, $package->description,
                $package->price_type === PackagePriceType::OnRequest ? null
                    : $this->price($package->price_from, $package->price_to, $package->price_type === PackagePriceType::StartingAt, $package->priceBasis() ?? ($package->service?->price_unit === PriceUnit::PerHead ? 'per head' : null)),
                $package->inclusions ?? []));
        $services = $supplier->services()->where('is_active', true)->orderBy('sort_order')->orderBy('name')->get()
            ->map(fn (SupplierService $service) => $this->offer('service', $service->ulid, $service->name, $service->description,
                $this->price($service->price_from, $service->price_to, true, $service->price_unit === null ? null : str_replace('_', ' ', $service->price_unit->value)), []));

        return [...$packages, ...$services];
    }

    /** Address people reach the profile at, or null while it is not public. */
    public function profileUrl(Supplier $supplier): ?string
    {
        return Supplier::query()->publiclyEligible()->whereKey($supplier->getKey())->exists()
            ? rtrim((string) config('app.url'), '/').'/suppliers/'.rawurlencode($supplier->slug) : null;
    }

    /** @return list<string> public contact lines, as on the profile */
    public function contacts(Supplier $supplier): array
    {
        $facebook = $supplier->facebook_url === null ? null : rtrim((string) preg_replace('~^https?://(www\.|m\.|web\.)?~i', '', strtok($supplier->facebook_url, '?')), '/');

        return array_values(array_filter([$supplier->public_phone, $facebook, $supplier->public_email]));
    }

    /** @param array<string, mixed> $content validated editor content */
    public function build(Supplier $supplier, PromoTemplate $template, array $content): PromoContent
    {
        $supplier->loadMissing(['categories', 'baseLocation', 'logo']);
        $wanted = array_slice($content['photos'] ?? [], 0, $template->composition->photos());
        $available = $this->photos($supplier)->keyBy('ulid');
        $photos = collect($wanted)->map(fn (string $ulid) => $this->open($this->path($available->get($ulid)?->mediaAsset, 'large')))->filter()->values()->all();
        if ($content['mono'] ?? $template->composition->mono()) {
            $photos = array_map(CardCanvas::mono(...), $photos);
        }

        return new PromoContent(
            ...$this->texts($template, $content),
            name: CardCanvas::clean($supplier->name) ?? 'Event supplier',
            category: CardCanvas::clean($supplier->categories->firstWhere('is_active', true)?->name),
            location: CardCanvas::clean($supplier->baseLocation?->name),
            contacts: ($content['show_contact'] ?? true) ? array_values(array_filter(array_map(CardCanvas::clean(...), $this->contacts($supplier)))) : [],
            url: ($content['show_qr'] ?? true) ? $this->profileUrl($supplier) : null,
            photos: $photos,
            logo: ($content['show_logo'] ?? true) ? $this->open($this->path($supplier->logo, 'card')) : null,
            artwork: $this->artwork($template),
            mirrored: ($content['mirrored'] ?? false) && $template->composition->mirrors(),
        );
    }

    /** Neutral content for the library picture: clearly a placeholder, never a made-up business. */
    public function sample(PromoTemplate $template): PromoContent
    {
        $copy = $template->copy;
        $tokens = ['name' => 'Your business', 'category' => 'Your category', 'location' => 'Your town'];
        $content = array_map(fn ($value) => is_array($value) ? array_map(fn (string $line) => $this->fill($line, $tokens), $value) : $this->fill((string) $value, $tokens), array_filter($copy));
        $content += ['headline' => 'Your headline', 'subline' => 'A short line about your offer', 'body' => 'A few words about your work and how you help people plan their event.',
            'price' => 'Your price', 'details' => ['First inclusion', 'Second inclusion', 'Third inclusion'], 'cta' => 'Message us'];

        return new PromoContent(
            ...$this->texts($template, $content),
            name: 'Your business name',
            category: 'Your category',
            location: 'Your town',
            contacts: ['Your phone number', 'Your Facebook Page'],
            url: rtrim((string) config('app.url'), '/').'/',
            photos: array_map(fn (string $name) => $template->composition->mono() ? CardCanvas::mono(SamplePhoto::open($name)) : SamplePhoto::open($name), $template->composition->samples()),
            logo: null,
            artwork: $this->artwork($template),
        );
    }

    /** @return array{headline: ?string, subline: ?string, body: ?string, price: ?string, details: list<string>, cta: ?string} */
    private function texts(PromoTemplate $template, array $content): array
    {
        $fields = $template->composition->fields();
        $text = fn (string $field) => in_array($field, $fields, true) && isset($content[$field]) ? CardCanvas::clean($content[$field]) : null;

        return [
            'headline' => $text('headline'), 'subline' => $text('subline'), 'body' => $text('body'), 'price' => $text('price'),
            'details' => in_array('details', $fields, true) ? array_values(array_filter(array_map(CardCanvas::clean(...), $content['details'] ?? []))) : [],
            'cta' => $text('cta'),
        ];
    }

    private function offer(string $type, string $id, string $name, ?string $description, ?string $price, array $details): array
    {
        $limit = fn (?string $text, int $max) => filled($text) ? Str::limit(trim((string) $text), $max - 3) : null;

        return ['type' => $type, 'id' => $id, 'name' => $name, 'content' => [
            'headline' => $limit($name, self::LIMITS['headline']),
            'subline' => $limit($description, self::LIMITS['subline']),
            'body' => $limit($description, self::LIMITS['body']),
            'price' => $price,
            'details' => array_map(fn ($line) => $limit((string) $line, self::DETAIL_LENGTH), array_slice(array_values(array_filter($details, fn ($line) => filled($line))), 0, self::MAX_DETAILS)),
        ]];
    }

    /** Same wording as resources/js/lib/format/price.ts. */
    private function price(?string $from, ?string $to, bool $starting, ?string $basis): ?string
    {
        if ($from === null) {
            return null;
        }
        $peso = fn (string $amount) => '₱'.preg_replace('/\.00$/', '', number_format((float) $amount, 2));
        $text = match (true) {
            $to !== null && $to !== $from => $peso($from).' – '.$peso($to),
            $starting => 'From '.$peso($from),
            default => $peso($from),
        };

        return $basis === null ? $text : $text.' '.$basis;
    }

    /** Replaces {name}, {category} and {location}; a line whose value is missing is left out. */
    private function fill(string $text, array $values): ?string
    {
        foreach ($values as $key => $value) {
            if (str_contains($text, "{{$key}}")) {
                if (blank($value)) {
                    return null;
                }
                $text = str_replace("{{$key}}", $value, $text);
            }
        }

        return $text;
    }

    private function artwork(PromoTemplate $template): ?GdImage
    {
        return $template->artwork_path === null ? null : $this->decode(Storage::disk('local')->get($template->artwork_path));
    }

    private function open(?string $path): ?GdImage
    {
        return $this->decode(app(DrivePhotos::class)->read($path, required: true));
    }

    /** At most 1600 px on the long side, so five photos fit in memory together. */
    private function decode(?string $bytes): ?GdImage
    {
        $image = $bytes === null ? false : @imagecreatefromstring($bytes);
        if ($image === false) {
            return null;
        }
        $shrink = 1600 / max(imagesx($image), imagesy($image));

        return $shrink < 1 ? (imagescale($image, max(1, (int) round(imagesx($image) * $shrink)), max(1, (int) round(imagesy($image) * $shrink))) ?: $image) : $image;
    }

    private function path(?MediaAsset $asset, string $variant): ?string
    {
        if ($asset === null || $asset->visibility?->value !== 'public') {
            return null;
        }
        $variants = $asset->publicVariants();

        return ($variants[$variant] ?? $variants['large'] ?? $variants['card'] ?? null)['path'] ?? null;
    }
}
