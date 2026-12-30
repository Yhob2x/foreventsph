<?php

namespace App\Support\Media;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Exceptions\ApiException;
use App\Models\MediaAsset;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Supplier photos on Google Drive (ADR-0010). A variant with a `drive_id` has its lasting file there; its `disk`
 * still says who may see it (public or local), and a file on that disk is only a temporary copy.
 */
final class DrivePhotos
{
    /** Private documents such as verification proofs never go to Drive. */
    public const COLLECTIONS = [MediaCollection::Portfolio, MediaCollection::Logo, MediaCollection::Cover];

    /** Held by photos:to-drive and photos:from-drive. */
    public const LOCK = 'photos-on-drive';

    private const COPY_DAYS = 7;

    private const DOWN = 'photos-on-drive:down';

    public function __construct(private readonly GoogleDrive $drive) {}

    /** @return list<string> */
    public static function ids(MediaAsset $asset): array
    {
        return array_values(array_filter(array_column($asset->variants ?? [], 'drive_id')));
    }

    /** @return Builder<MediaAsset> every processed photo that may be on Drive */
    public static function photos(): Builder
    {
        return MediaAsset::query()->where('processing_status', MediaProcessingStatus::Ready)->whereIn('collection', self::COLLECTIONS)->whereNotNull('variants');
    }

    /** Whether a version still waits to be moved. */
    public static function waits(MediaAsset $asset): bool
    {
        return collect($asset->variants ?? [])->contains(fn (array $variant): bool => ! isset($variant['drive_id']) && Storage::disk($variant['disk'] ?? 'public')->exists($variant['path']));
    }

    /** Null when the file is not on Drive any more, for example deleted there by hand. */
    public function fetch(string $driveId): ?string
    {
        // One failed wait is enough: otherwise every photo of a page would hold a PHP worker while Drive hangs.
        if (Cache::has(self::DOWN)) {
            throw new RuntimeException('Google Drive did not answer a moment ago.');
        }
        try {
            $bytes = $this->drive->download($driveId);
        } catch (Throwable $exception) {
            Cache::put(self::DOWN, true, 30);
            throw $exception;
        }
        if ($bytes === null) {
            report(new RuntimeException("Photo {$driveId} is missing on Google Drive."));
        }

        return $bytes;
    }

    /**
     * A photo's bytes for a picture drawn on the server, wherever they are. Null when it cannot be read now; with
     * $required, a Drive that does not answer stops the picture instead, because it would be kept without its photo.
     */
    public function read(?string $path, string $disk = 'public', bool $required = false): ?string
    {
        $bytes = $path === null ? null : Storage::disk($disk)->get($path);
        if ($path === null || $bytes !== null) {
            return $bytes;
        }
        // suppliers/{supplier}/{collection}/{asset}/{version}.webp
        $variant = MediaAsset::query()->where('ulid', explode('/', $path)[3] ?? '')->first()?->variants[basename($path, '.webp')] ?? null;
        if (($variant['path'] ?? null) !== $path || ! isset($variant['drive_id'])) {
            return null;
        }

        try {
            return $this->fetch($variant['drive_id']);
        } catch (Throwable $exception) {
            report($exception);

            return ! $required ? null : throw new ApiException(503, 'PHOTO_UNAVAILABLE', 'A photo cannot be loaded right now. Try again in a few minutes.');
        }
    }

    /** Keeps a temporary copy for the web server to answer with. False when the photo may not be seen by everyone any more. */
    public function keepCopy(MediaAsset $asset, string $name, string $bytes): bool
    {
        // Locked, so a photo being hidden right now is seen here, or its hiding deletes this copy.
        return DB::transaction(function () use ($asset, $name, $bytes): bool {
            $variant = MediaAsset::query()->whereKey($asset->id)->lockForUpdate()->first()?->variants[$name] ?? null;
            if (! isset($variant['path'], $variant['drive_id']) || ($variant['disk'] ?? 'public') !== 'public') {
                return false;
            }
            // Moved into place, so nobody receives half a photo.
            $temporary = $variant['path'].'.'.Str::random(8);
            if (Storage::disk('public')->put($temporary, $bytes)) {
                Storage::disk('public')->move($temporary, $variant['path']);
            }

            return true;
        });
    }

    /** Uploads each local version and deletes the local file once Drive has it and its id is saved. */
    public function move(MediaAsset $asset): void
    {
        if ($asset->processing_status !== MediaProcessingStatus::Ready || ! in_array($asset->collection, self::COLLECTIONS, true)) {
            return;
        }
        foreach ($asset->variants ?? [] as $name => $variant) {
            $bytes = isset($variant['drive_id']) ? null : Storage::disk($variant['disk'] ?? 'public')->get($variant['path']);
            if ($bytes === null) {
                continue;
            }
            $id = $this->drive->upload($variant['path'], $bytes);
            // The photo may have been hidden, deleted or moved during the upload, so only its current row counts.
            try {
                $saved = DB::transaction(function () use ($asset, $name, $variant, $id): bool {
                    $current = MediaAsset::query()->whereKey($asset->id)->lockForUpdate()->first();
                    $variants = $current?->variants ?? [];
                    if (($variants[$name]['path'] ?? null) !== $variant['path'] || isset($variants[$name]['drive_id'])) {
                        return false;
                    }
                    $variants[$name]['drive_id'] = $id;

                    return $current->forceFill(['variants' => $variants])->save();
                });
            } catch (Throwable $exception) {
                $this->drive->delete($id); // stored nowhere else
                throw $exception;
            }
            if (! $saved) {
                $this->drive->delete($id);

                continue;
            }
            $this->deleteLocal($asset, $name, $id);
        }
    }

    /** Checked under the lock: a photo brought back meanwhile has its only file here. */
    private function deleteLocal(MediaAsset $asset, string $name, string $driveId): bool
    {
        return DB::transaction(function () use ($asset, $name, $driveId): bool {
            $variant = MediaAsset::query()->whereKey($asset->id)->lockForUpdate()->first()?->variants[$name] ?? null;
            if (($variant['drive_id'] ?? null) !== $driveId) {
                return false;
            }
            Storage::disk('local')->delete($variant['path']);

            return Storage::disk('public')->delete($variant['path']);
        });
    }

    /** Drive lost the file, so the temporary copy is the lasting one again and the next run moves it. */
    private function forgetDrive(MediaAsset $asset, string $name, string $driveId): void
    {
        DB::transaction(function () use ($asset, $name, $driveId): void {
            $current = MediaAsset::query()->whereKey($asset->id)->lockForUpdate()->first();
            $variants = $current?->variants ?? [];
            if (($variants[$name]['drive_id'] ?? null) === $driveId && Storage::disk('public')->exists($variants[$name]['path'])) {
                unset($variants[$name]['drive_id']);
                $current->forceFill(['variants' => $variants])->save();
            }
        });
    }

    /** The way back: the file returns to the disk that fits who may see it, then leaves Drive. */
    public function bringBack(MediaAsset $asset): void
    {
        foreach ($asset->variants ?? [] as $name => $variant) {
            if (! isset($variant['drive_id'])) {
                continue;
            }
            $bytes = $this->drive->download($variant['drive_id']) ?? throw new RuntimeException('The photo is missing on Google Drive.');
            if (($this->drive->check($variant['drive_id'])['md5'] ?? null) !== md5($bytes)) {
                throw new RuntimeException('The photo did not arrive completely from Google Drive.');
            }
            DB::transaction(function () use ($asset, $name, $variant, $bytes): void {
                $current = MediaAsset::query()->whereKey($asset->id)->lockForUpdate()->first();
                $variants = $current?->variants ?? [];
                if (($variants[$name]['drive_id'] ?? null) !== $variant['drive_id']) {
                    return;
                }
                if (! Storage::disk($variants[$name]['disk'] ?? 'public')->put($variants[$name]['path'], $bytes)) {
                    throw new RuntimeException('Unable to store the photo locally.');
                }
                unset($variants[$name]['drive_id']);
                $current->forceFill(['variants' => $variants])->save();
            });
            $this->drive->delete($variant['drive_id']);
        }
    }

    /** Deletes temporary copies older than a week, then the oldest over the size limit. Drive confirms each photo first. */
    public function pruneCopies(): int
    {
        $disk = Storage::disk('public');
        $copies = [];
        foreach (self::photos()->lazyById() as $asset) {
            foreach ($asset->variants as $name => $variant) {
                if (isset($variant['drive_id']) && $disk->exists($variant['path'])) {
                    $copies[] = ['asset' => $asset, 'name' => $name, 'drive_id' => $variant['drive_id'], 'at' => $disk->lastModified($variant['path']), 'size' => $disk->size($variant['path'])];
                }
            }
        }
        usort($copies, fn (array $a, array $b): int => $b['at'] <=> $a['at']);
        $left = (int) config('services.google_drive.cache_mb') * 1024 * 1024;
        $deleted = 0;
        foreach ($copies as $copy) {
            $left -= $copy['size'];
            if ($left >= 0 && $copy['at'] >= now()->subDays(self::COPY_DAYS)->getTimestamp()) {
                continue;
            }
            if ($this->drive->check($copy['drive_id'])['trashed'] ?? true) {
                $this->forgetDrive($copy['asset'], $copy['name'], $copy['drive_id']);
            } elseif ($this->deleteLocal($copy['asset'], $copy['name'], $copy['drive_id'])) {
                $deleted++;
            }
        }

        return $deleted;
    }
}
