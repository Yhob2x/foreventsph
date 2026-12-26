<?php

namespace App\Models;

use App\Enums\CaptionStyle;
use App\Enums\ContentApprovalAction;
use App\Enums\ContentCategory;
use App\Enums\ContentStatus;
use App\Enums\ContentType;
use App\Enums\PromoRatio;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/** A social media post of the Content Studio (WP-9.19). Written only by ContentStudioService. */
class GeneratedContent extends Model
{
    use HasPublicUlid;

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return [
            'category' => ContentCategory::class, 'type' => ContentType::class, 'status' => ContentStatus::class, 'status_before_archive' => ContentStatus::class,
            'ratio' => PromoRatio::class, 'caption_style' => CaptionStyle::class,
            'filters' => 'array', 'design' => 'array', 'supplier_ulids' => 'array', 'hashtags' => 'array',
            'approved_at' => 'datetime', 'scheduled_for' => 'datetime', 'published_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<ContentTemplate, $this> deleted templates still draw their posts */
    public function template(): BelongsTo
    {
        return $this->belongsTo(ContentTemplate::class, 'content_template_id')->withTrashed();
    }

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_user_id')->withTrashed();
    }

    /** @return BelongsTo<User, $this> */
    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by_user_id')->withTrashed();
    }

    /** @return HasMany<ContentDataSnapshot, $this> */
    public function snapshots(): HasMany
    {
        return $this->hasMany(ContentDataSnapshot::class);
    }

    /** The data the post shows now. @return HasOne<ContentDataSnapshot, $this> */
    public function snapshot(): HasOne
    {
        return $this->hasOne(ContentDataSnapshot::class)->latestOfMany('id');
    }

    /** @return HasMany<ContentApproval, $this> */
    public function approvals(): HasMany
    {
        return $this->hasMany(ContentApproval::class);
    }

    /** The approval whose pictures are downloaded. @return HasOne<ContentApproval, $this> */
    public function approval(): HasOne
    {
        return $this->hasOne(ContentApproval::class)->ofMany(['id' => 'max'], fn ($query) => $query->where('action', ContentApprovalAction::Approved));
    }

    /** @return HasMany<ContentPublicationLog, $this> */
    public function publications(): HasMany
    {
        return $this->hasMany(ContentPublicationLog::class);
    }
}
