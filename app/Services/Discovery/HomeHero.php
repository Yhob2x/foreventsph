<?php

namespace App\Services\Discovery;

use App\Enums\SettingValueType;
use App\Jobs\ProcessPortfolioImage;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * The hero guests see on Home (WP-9.38, WP-9.39). Texts, switches and photo order are one row of `platform_settings`;
 * the photos are the files in storage/app/public/hero, so a file put there by hand shows too, after the ordered ones.
 */
class HomeHero
{
    public const SETTING = 'home_hero';

    public const MAX_PHOTOS = 8;

    private const FOLDER = 'hero';

    /** `{place}` becomes the open town, or Negros. */
    private const SLIDES = [
        'welcome' => ['title' => 'Find the people behind', 'accent' => 'your best celebrations.', 'text' => 'See real work from event suppliers around {place}, then message them for free.'],
        'suppliers' => ['title' => 'See who makes', 'accent' => 'the day happen.', 'text' => 'Event suppliers around {place}, shown by their own work. Open one to see more.'],
        'planner' => ['title' => 'Plan it all', 'accent' => 'in one place.', 'text' => 'A checklist, a budget and a timeline for your event. Your plan is private until you decide to share it.'],
    ];

    public function __construct(private readonly AuditLogger $audit) {}

    /** @return list<string> */
    public static function slideKeys(): array
    {
        return array_keys(self::SLIDES);
    }

    /** @return list<array{key: string, enabled: bool, title: string, accent: string, text: string}> */
    public function slides(): array
    {
        $saved = $this->saved()['slides'] ?? [];

        return array_map(fn (string $key) => ['key' => $key, 'enabled' => true, ...self::SLIDES[$key], ...($saved[$key] ?? [])], self::slideKeys());
    }

    /** @return list<array{name: string, url: string}> */
    public function photos(): array
    {
        $order = array_flip($this->saved()['photos'] ?? []);

        return collect(Storage::disk('public')->files(self::FOLDER))->map(fn (string $path) => basename($path))
            ->filter(fn (string $name) => preg_match('/\.(jpe?g|png|webp|avif)$/i', $name) === 1)
            ->sort(fn (string $a, string $b) => [$order[$a] ?? PHP_INT_MAX, 0] <=> [$order[$b] ?? PHP_INT_MAX, 0] ?: strnatcasecmp($a, $b))
            ->map(fn (string $name) => ['name' => $name, 'url' => Storage::disk('public')->url(self::FOLDER.'/'.rawurlencode($name))])
            ->values()->all();
    }

    /** @param list<array{key: string, enabled: bool, title: string, accent: ?string, text: string}> $slides */
    public function saveSlides(User $admin, array $slides): void
    {
        $before = $this->slides();
        $this->save($admin, ['slides' => collect($slides)->keyBy('key')
            ->map(fn (array $slide) => ['enabled' => (bool) $slide['enabled'], 'title' => $slide['title'], 'accent' => $slide['accent'] ?? '', 'text' => $slide['text']])->all()]);
        $after = $this->slides();
        if ($after !== $before) {
            $this->audit->record('home_hero.updated', $admin, changes: ['slides' => ['before' => $before, 'after' => $after]]);
        }
    }

    /** @param list<string> $names */
    public function orderPhotos(User $admin, array $names): void
    {
        $this->save($admin, ['photos' => array_values(array_intersect($names, array_column($this->photos(), 'name')))]);
        $this->audit->record('home_hero.photos_ordered', $admin);
    }

    public function addPhoto(User $admin, UploadedFile $photo): void
    {
        $names = array_column($this->photos(), 'name');
        if (count($names) >= self::MAX_PHOTOS) {
            throw ValidationException::withMessages(['photo' => 'There are already '.self::MAX_PHOTOS.' photos. Remove one first.']);
        }
        $name = Str::ulid().'.webp';
        if (! Storage::disk('public')->put(self::FOLDER.'/'.$name, $this->encode($photo))) {
            throw new RuntimeException('The hero photo could not be stored.');
        }
        $this->save($admin, ['photos' => [...$names, $name]]);
        $this->audit->record('home_hero.photo_added', $admin, changes: ['photo' => ['before' => null, 'after' => $name]]);
    }

    public function removePhoto(User $admin, string $name): void
    {
        abort_unless(in_array($name, array_column($this->photos(), 'name'), true), 404);
        Storage::disk('public')->delete(self::FOLDER.'/'.$name);
        $this->audit->record('home_hero.photo_removed', $admin, changes: ['photo' => ['before' => $name, 'after' => null]]);
    }

    /** @return array{slides?: array<string, array<string, mixed>>, photos?: list<string>} */
    private function saved(): array
    {
        return (array) PlatformSetting::valueOf(self::SETTING, []);
    }

    /** @param array<string, mixed> $part */
    private function save(User $admin, array $part): void
    {
        DB::transaction(function () use ($admin, $part): void {
            $setting = PlatformSetting::query()->where('setting_key', self::SETTING)->lockForUpdate()->first() ?? new PlatformSetting(['setting_key' => self::SETTING]);
            $setting->forceFill(['value' => [...(array) $setting->value, ...$part], 'value_type' => SettingValueType::Json, 'updated_by_user_id' => $admin->id])->save();
        });
    }

    /** Upright and at most 480 px wide: the photos hang at 128 px, and screens show up to three times as many. */
    private function encode(UploadedFile $upload): string
    {
        // 6000 x 6000 px takes about 150 MB once decoded.
        $limit = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limit > 0 && $limit < 512 * 1024 * 1024) {
            ini_set('memory_limit', '512M');
        }
        $source = $upload->getContent();
        $image = @imagecreatefromstring($source);
        if ($image === false) {
            throw ValidationException::withMessages(['photo' => 'This picture could not be read. Save it again as JPG or PNG, then upload it.']);
        }
        imagepalettetotruecolor($image);
        $image = ProcessPortfolioImage::orient($image, $source, (string) $upload->getMimeType());
        if (imagesx($image) > 480) {
            $image = imagescale($image, 480) ?: throw new RuntimeException('The hero photo could not be resized.');
        }
        ob_start();
        $encoded = imagewebp($image, null, 82);
        $webp = (string) ob_get_clean();
        if (! $encoded || $webp === '') {
            throw new RuntimeException('The hero photo could not be encoded.');
        }

        return $webp;
    }
}
