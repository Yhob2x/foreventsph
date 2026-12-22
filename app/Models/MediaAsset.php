<?php

namespace App\Models;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Enums\MediaVisibility;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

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
