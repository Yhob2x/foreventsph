<?php

namespace App\Models;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Enums\MediaVisibility;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;

/**
 * File metadata only; binaries live on a Laravel Filesystem disk (MASTER_BLUEPRINT §15).
 * Paths are server-generated; client filenames are never stored. Not mass-assignable.
 */
class MediaAsset extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'collection' => MediaCollection::class,
            'visibility' => MediaVisibility::class,
            'processing_status' => MediaProcessingStatus::class,
            'variants' => 'array',
            'exif_stripped_at' => 'datetime',
        ];
    }

    /**
     * Variants anyone may load, with the address built now: the stored one keeps the host the photo was
     * processed on. Variants moved to private storage (removed by an admin) are left out.
     *
     * @return array<string, array<string, mixed>>
     */
    public function publicVariants(): array
    {
        return collect($this->variants ?? [])
            ->filter(fn ($variant) => is_array($variant) && isset($variant['path']) && ($variant['disk'] ?? 'public') === 'public')
            ->map(fn (array $variant) => ['url' => Storage::disk('public')->url($variant['path'])] + Arr::except($variant, 'drive_id'))
            ->all();
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<User, $this> */
    public function uploadedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by_user_id');
    }
}
