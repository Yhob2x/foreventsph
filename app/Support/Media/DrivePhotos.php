<?php

namespace App\Support\Media;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Models\MediaAsset;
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

    public function __construct(private readonly GoogleDrive $drive) {}

    /** @return list<string> */
    public static function ids(MediaAsset $asset): array
    {
        return array_values(array_filter(array_column($asset->variants ?? [], 'drive_id')));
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
}
