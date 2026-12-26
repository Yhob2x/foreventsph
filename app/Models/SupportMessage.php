<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One text message in a help chat (WP-9.15). `read_at` is kept for admin answers only: when the person saw it. */
class SupportMessage extends Model
{
    use HasPublicUlid;

    protected $fillable = ['sender_user_id', 'from_admin', 'body'];

    protected function casts(): array
    {
        return ['from_admin' => 'boolean', 'read_at' => 'datetime'];
    }

    /** @return BelongsTo<User, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_user_id');
    }
}
