<?php

namespace App\Services\Promo;

use App\Enums\PromoEventType;
use App\Enums\PromoTemplateStatus;
use App\Http\Resources\Promo\AdminPromoTemplateResource;
use App\Models\PromoTemplate;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Closure;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

/** Admin changes to promo templates (WP-2.15): every change and its audit row are one transaction. */
final class PromoTemplateAdminService
{
    /** Uploads: column and longest width and height in pixels. */
    private const FILES = [
        'preview' => ['column' => 'preview_path', 'width' => 1080, 'height' => 6000],
        'artwork' => ['column' => 'artwork_path', 'width' => 2160, 'height' => 2160],
    ];

    public function __construct(private readonly AuditLogger $audit) {}

    /** @param array<string, mixed> $settings @param list<int> $categories */
    public function create(User $admin, array $settings, array $categories): PromoTemplate
    {
        return DB::transaction(function () use ($admin, $settings, $categories) {
            $template = PromoTemplate::create($settings);
            $template->categories()->sync($categories);
            $template->refresh(); // load database defaults (status, sort_order)
            $this->audit->record('promo.template.created', $admin, $template, changes: ['after' => AdminPromoTemplateResource::settings($template)]);

            return $template;
        });
    }

    /** @param array<string, mixed> $settings @param list<int>|null $categories null: keep them */
    public function update(User $admin, PromoTemplate $template, array $settings, ?array $categories): PromoTemplate
    {
        return $this->locked($template, function (PromoTemplate $template) use ($admin, $settings, $categories) {
            $before = AdminPromoTemplateResource::settings($template);
            $template->update($settings);
            if ($categories !== null) {
                $template->categories()->sync($categories);
            }
            $after = AdminPromoTemplateResource::settings($template->refresh());
            $changed = array_filter($after, fn ($value, string $key) => $value !== $before[$key], ARRAY_FILTER_USE_BOTH);
            if ($changed !== []) {
                $template->touch(); // categories are not columns of the template
                $this->audit->record('promo.template.updated', $admin, $template, changes: ['before' => array_intersect_key($before, $changed), 'after' => $changed]);
            }
        });
    }

    public function setStatus(User $admin, PromoTemplate $template, PromoTemplateStatus $status): PromoTemplate
    {
        return $this->locked($template, function (PromoTemplate $template) use ($admin, $status) {
            if ($template->status === $status) {
                return;
            }
            $before = $template->status;
            $published = $status === PromoTemplateStatus::Published;
            $template->forceFill(['status' => $status, 'published_at' => $published ? now() : null])->save();
            $this->audit->record($published ? 'promo.template.published' : 'promo.template.unpublished', $admin, $template,
                changes: ['before' => ['status' => $before->value], 'after' => ['status' => $status->value]]);
        });
    }

    /** A draft copy without the uploaded files. */
    public function duplicate(User $admin, PromoTemplate $template): PromoTemplate
    {
        return DB::transaction(function () use ($admin, $template) {
            $copy = $template->replicate(['seed_key', 'preview_path', 'artwork_path', 'status', 'published_at']);
            $copy->name = Str::limit($template->name, 95, '').' copy';
            $copy->save();
            $copy->categories()->sync($template->categories()->pluck('supplier_categories.id'));
            $copy->refresh();
            $this->audit->record('promo.template.duplicated', $admin, $copy, changes: ['from' => $template->ulid, 'after' => AdminPromoTemplateResource::settings($copy)]);

            return $copy;
        });
    }

    /** Stores a newly encoded copy on the private disk, so metadata and anything hidden in the upload are gone. @param 'preview'|'artwork' $file */
    public function upload(User $admin, PromoTemplate $template, UploadedFile $image, string $file): PromoTemplate
    {
        $path = "promo/assets/{$template->ulid}/".Str::random(40).'.jpg';
        $jpeg = $this->encode($image, self::FILES[$file]['width'], self::FILES[$file]['height']);
        if (! Storage::disk('local')->put($path, $jpeg)) {
            throw new RuntimeException('The promo template picture could not be stored.');
        }
        try {
            return $this->replaceFile($admin, $template, $file, $path);
        } catch (Throwable $exception) {
            Storage::disk('local')->delete($path);
            throw $exception;
        }
    }

    /** @param 'preview'|'artwork' $file */
    public function removeFile(User $admin, PromoTemplate $template, string $file): PromoTemplate
    {
        return $this->replaceFile($admin, $template, $file, null);
    }

    /**
     * Recorded use per template since a moment, or ever: a count per event type and the number of different businesses.
     *
     * @return array<int, array<string, int>> by template id; templates without use are missing
     */
    public function usage(?Carbon $since): array
    {
        $types = array_column(PromoEventType::cases(), 'value');
        $query = DB::table('promo_template_events')->when($since, fn ($q) => $q->where('created_at', '>=', $since))
            ->groupBy('promo_template_id')->select('promo_template_id')->selectRaw('COUNT(DISTINCT supplier_id) AS businesses');
        foreach ($types as $type) {
            $query->selectRaw("SUM(CASE WHEN type = ? THEN 1 ELSE 0 END) AS {$type}_count", [$type]);
        }

        return $query->get()->mapWithKeys(fn ($row) => [(int) $row->promo_template_id => [
            ...array_combine($types, array_map(fn (string $type) => (int) $row->{"{$type}_count"}, $types)), 'businesses' => (int) $row->businesses,
        ]])->all();
    }

    private function replaceFile(User $admin, PromoTemplate $template, string $file, ?string $path): PromoTemplate
    {
        $column = self::FILES[$file]['column'];
        $old = null;
        $template = $this->locked($template, function (PromoTemplate $template) use ($admin, $file, $path, $column, &$old) {
            $old = $template->{$column};
            if ($old === $path) {
                return;
            }
            $template->forceFill([$column => $path])->save();
            $this->audit->record("promo.template.{$file}_".($path === null ? 'removed' : 'uploaded'), $admin, $template,
                changes: ['before' => ["has_{$file}" => $old !== null], 'after' => ["has_{$file}" => $path !== null]]);
        });
        if ($old !== null) {
            Storage::disk('local')->delete($old);
        }

        return $template;
    }

    /** Two admins can work on one template at the same time. @param Closure(PromoTemplate): void $change */
    private function locked(PromoTemplate $template, Closure $change): PromoTemplate
    {
        return DB::transaction(function () use ($template, $change) {
            $current = PromoTemplate::query()->lockForUpdate()->findOrFail($template->id);
            $change($current);

            return $current;
        });
    }

    // shortcut: the EXIF rotation of phone photos is not applied; share ProcessPortfolioImage::orient() if admins need it.
    private function encode(UploadedFile $upload, int $maxWidth, int $maxHeight): string
    {
        // 6000 x 6000 px takes about 150 MB once decoded.
        $limit = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limit > 0 && $limit < 512 * 1024 * 1024) {
            ini_set('memory_limit', '512M');
        }
        $image = @imagecreatefromstring($upload->getContent());
        if ($image === false) {
            throw ValidationException::withMessages(['image' => 'This picture could not be read. Save it again as JPG or PNG, then upload it.']);
        }
        [$width, $height] = [imagesx($image), imagesy($image)];
        $scale = min(1, $maxWidth / $width, $maxHeight / $height);
        [$w, $h] = [max(1, (int) round($width * $scale)), max(1, (int) round($height * $scale))];
        $canvas = imagecreatetruecolor($w, $h);
        imagefill($canvas, 0, 0, 0xFFFFFF); // JPEG has no transparency
        imagecopyresampled($canvas, $image, 0, 0, 0, 0, $w, $h, $width, $height);
        ob_start();
        $encoded = imagejpeg($canvas, null, 88);
        $jpeg = (string) ob_get_clean();
        if (! $encoded || $jpeg === '') {
            throw new RuntimeException('The promo template picture could not be encoded.');
        }

        return $jpeg;
    }
}
