<?php

namespace App\Models;

use App\Enums\ContentApprovalAction;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One step of a post's review. An approval owns the pictures and texts as they were approved. */
class ContentApproval extends Model
{
    use HasPublicUlid;

    public const UPDATED_AT = null;

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['action' => ContentApprovalAction::class, 'frozen' => 'array'];
    }

    /** @return HasMany<GeneratedContentAsset, $this> */
    public function assets(): HasMany
    {
        return $this->hasMany(GeneratedContentAsset::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}
