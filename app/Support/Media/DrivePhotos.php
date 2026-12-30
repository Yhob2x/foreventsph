<?php

namespace App\Support\Media;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Models\MediaAsset;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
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
