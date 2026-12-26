<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One message of a support ticket or help chat (WP-9.15, WP-9.18). `read_at`: when the other side saw it, the person or
 * the first admin. An internal note is for admins only: read messages for the person through SupportThread::publicMessages.
 */
class SupportMessage extends Model
{
    use HasPublicUlid;

    protected $fillable = ['sender_user_id', 'from_admin', 'is_internal_note', 'body'];

    protected function casts(): array
    {
        return ['from_admin' => 'boolean', 'is_internal_note' => 'boolean', 'read_at' => 'datetime'];
    }

    /** @return BelongsTo<User, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_user_id');
    }

    /** @return HasMany<SupportAttachment, $this> */
    public function attachments(): HasMany
    {
        return $this->hasMany(SupportAttachment::class);
    }
}
