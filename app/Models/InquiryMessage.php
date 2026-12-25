<?php

namespace App\Models;

use App\Enums\InquiryMessageSender;
use App\Models\Concerns\HasPublicUlid;
use App\Services\Moderation\ContentReportService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One short text message inside an inquiry (WP-2.6) or, about an offer, inside a lead (WP-8.3). Private to the customer and the addressed
 * supplier's members (InquiryMessagePolicy). Soft-deleted means an admin removed it after a report.
 */
class InquiryMessage extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return ['sender_role' => InquiryMessageSender::class, 'read_at' => 'datetime'];
    }

    /** @return BelongsTo<SupplierInquiry, $this> */
    public function inquiry(): BelongsTo
    {
        return $this->belongsTo(SupplierInquiry::class, 'supplier_inquiry_id');
    }

    /** @return BelongsTo<LeadDistribution, $this> */
    public function lead(): BelongsTo
    {
        return $this->belongsTo(LeadDistribution::class, 'lead_distribution_id');
    }

    /** What the message belongs to; null when that was deleted. */
    public function thread(): SupplierInquiry|LeadDistribution|null
    {
        return $this->lead_distribution_id === null ? $this->inquiry()->withTrashed()->first() : $this->lead;
    }

    /**
     * The threads, by `$column`, with a reported message that waits for a decision; erasing waits for it. Without the null
     * check, NOT IN would match nothing.
     *
     * @return Builder<self>
     */
    public static function underReview(string $column): Builder
    {
        return self::withTrashed()->select($column)->whereNotNull($column)
            ->whereIn('id', ContentReport::query()->select('inquiry_message_id')->whereNotNull('inquiry_message_id')->whereIn('status', ContentReportService::UNRESOLVED));
    }

    /** @return BelongsTo<User, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_user_id');
    }
}
