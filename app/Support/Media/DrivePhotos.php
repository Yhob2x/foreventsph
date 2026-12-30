<?php

namespace App\Support\Media;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Models\MediaAsset;
use Illuminate\Database\Eloquent\Builder;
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
        $bytes = $this->drive->download($driveId);
        if ($bytes === null) {
            report(new RuntimeException("Photo {$driveId} is missing on Google Drive."));
        }

        return $bytes;
    }

    /** A photo's bytes for a picture drawn on the server, wherever they are. Null when it cannot be read now. */
    public function read(?string $path, string $disk = 'public'): ?string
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

        return rescue(fn (): ?string => $this->fetch($variant['drive_id']));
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
            Storage::disk('public')->delete($variant['path']);
            Storage::disk('local')->delete($variant['path']);
        }
    }

    /** The way back: the file returns to the disk that fits who may see it, then leaves Drive. */
    public function bringBack(MediaAsset $asset): void
    {
        foreach ($asset->variants ?? [] as $name => $variant) {
            if (! isset($variant['drive_id'])) {
                continue;
            }
            $bytes = $this->drive->download($variant['drive_id']) ?? throw new RuntimeException('The photo is missing on Google Drive.');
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

    /** Deletes temporary copies older than a week, then the oldest over the size limit. Never a file that is not on Drive. */
    public function pruneCopies(): int
    {
        $disk = Storage::disk('public');
        $copies = [];
        foreach (self::photos()->lazyById() as $asset) {
            foreach ($asset->variants as $variant) {
                if (isset($variant['drive_id']) && $disk->exists($variant['path'])) {
                    $copies[$variant['path']] = ['at' => $disk->lastModified($variant['path']), 'size' => $disk->size($variant['path'])];
                }
            }
        }
        uasort($copies, fn (array $a, array $b): int => $b['at'] <=> $a['at']);
        $left = (int) config('services.google_drive.cache_mb') * 1024 * 1024;
        $delete = [];
        foreach ($copies as $path => $copy) {
            $left -= $copy['size'];
            if ($left < 0 || $copy['at'] < now()->subDays(self::COPY_DAYS)->getTimestamp()) {
                $delete[] = $path;
            }
        }
        $disk->delete($delete);

        return count($delete);
    }
}
