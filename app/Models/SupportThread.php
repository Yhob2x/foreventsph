<?php

namespace App\Models;

use App\Enums\SupportThreadStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * One person's help chat with the admins (WP-9.15). Belongs to an account, or to a browser: `visitor_token_hash` is the
 * hash of a random cookie, so the id alone never opens a chat.
 */
class SupportThread extends Model
{
    use HasPublicUlid;

    protected $fillable = ['user_id', 'visitor_email', 'visitor_token_hash', 'status', 'last_message_at'];

    protected $hidden = ['visitor_token_hash'];

    protected function casts(): array
    {
        return ['status' => SupportThreadStatus::class, 'last_message_at' => 'datetime'];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<SupportMessage, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(SupportMessage::class);
    }

    /** @return HasOne<SupportMessage, $this> */
    public function latestMessage(): HasOne
    {
        return $this->hasOne(SupportMessage::class)->latestOfMany();
    }
}
