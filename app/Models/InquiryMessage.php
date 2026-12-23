<?php

namespace App\Models;

use App\Enums\InquiryMessageSender;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One short text message inside an inquiry (WP-2.6). Private to the customer and the addressed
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

    /** @return BelongsTo<User, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_user_id');
    }
}
