<?php

namespace App\Models;

use App\Enums\ContentReportReason;
use App\Enums\ContentReportStatus;
use App\Enums\ContentReportTarget;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContentReport extends Model
{
    use HasPublicUlid;

    protected $hidden = ['reporter_ip_hash'];

    protected function casts(): array
    {
        return [
            'target_type' => ContentReportTarget::class,
            'reason' => ContentReportReason::class,
            'status' => ContentReportStatus::class,
            'resolved_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<PortfolioItem, $this> */
    public function portfolioItem(): BelongsTo
    {
        return $this->belongsTo(PortfolioItem::class);
    }

    /** @return BelongsTo<InquiryMessage, $this> */
    public function inquiryMessage(): BelongsTo
    {
        return $this->belongsTo(InquiryMessage::class);
    }

    /** @return BelongsTo<EventPlanTemplate, $this> */
    public function eventPlanTemplate(): BelongsTo
    {
        return $this->belongsTo(EventPlanTemplate::class);
    }
}
