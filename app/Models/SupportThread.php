<?php

namespace App\Models;

use App\Enums\SupportCategory;
use App\Enums\SupportPriority;
use App\Enums\SupportThreadStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A support ticket (WP-9.18), or a visitor's help chat (WP-9.15) in the same admin inbox. Belongs to an account, or to a
 * browser: `visitor_token_hash` is the hash of a random cookie, so the id alone never opens a chat.
 */
class SupportThread extends Model
{
    use HasPublicUlid;

    /** Without letters and digits that look alike: people read the number out loud. */
    private const NUMBER_CHARACTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

    protected $fillable = ['user_id', 'visitor_email', 'visitor_token_hash', 'category', 'subject', 'status', 'last_message_at'];

    protected $hidden = ['visitor_token_hash'];

    protected static function booted(): void
    {
        // Random, so a number does not tell how many tickets there are.
        static::creating(fn (self $thread) => $thread->ticket_number = 'FP-'.implode('', array_map(
            fn () => self::NUMBER_CHARACTERS[random_int(0, strlen(self::NUMBER_CHARACTERS) - 1)], range(1, 8))));
    }

    protected function casts(): array
    {
        return [
            'status' => SupportThreadStatus::class, 'category' => SupportCategory::class, 'priority' => SupportPriority::class,
            'last_message_at' => 'datetime', 'first_response_at' => 'datetime', 'resolved_at' => 'datetime', 'closed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<User, $this> */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_admin_id');
    }

    /** Internal notes included: for admins only. @return HasMany<SupportMessage, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(SupportMessage::class);
    }

    /** What the person may see. Everything that answers a customer, supplier or visitor reads through here. @return HasMany<SupportMessage, $this> */
    public function publicMessages(): HasMany
    {
        return $this->messages()->where('is_internal_note', false);
    }

    /** Answers the person did not open yet. @return HasMany<SupportMessage, $this> */
    public function unreadAnswers(): HasMany
    {
        return $this->publicMessages()->where('from_admin', true)->whereNull('read_at');
    }

    /** What the person wrote and no admin opened yet. @return HasMany<SupportMessage, $this> */
    public function unreadQuestions(): HasMany
    {
        return $this->messages()->where('from_admin', false)->whereNull('read_at');
    }

    /** An admin has something to do: new, opened but not acted on yet, waiting for an admin, or a message nobody opened. @param Builder<self> $query */
    public function scopeNeedsAnswer(Builder $query): void
    {
        $query->where(fn (Builder $q) => $q->whereIn('status', [SupportThreadStatus::New, SupportThreadStatus::Open, SupportThreadStatus::WaitingForAdmin])
            ->orWhere(fn (Builder $unread) => $unread->whereNotIn('status', [SupportThreadStatus::Resolved, SupportThreadStatus::Closed])->whereHas('unreadQuestions')));
    }

    /** Where its private files are; the whole folder goes with the ticket. */
    public function folder(): string
    {
        return "support/{$this->ulid}";
    }
}
