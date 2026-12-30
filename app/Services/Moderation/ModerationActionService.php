<?php

namespace App\Services\Moderation;

use App\Enums\ModerationActionType;
use App\Exceptions\ApiException;
use App\Models\ModerationAction;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Suppliers\SupplierRecognition;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Reasons and review requests for decisions against a business or an account (O-05, BR-316, BR-317).
 * The code that makes or undoes a decision calls record() and lift() in the same transaction. Undoing the
 * decision is how a request is granted, so an admin only ever answers "no" here.
 */
class ModerationActionService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** @param  array<string, int|string>  $subject  the columns that say what it is about */
    public function record(ModerationActionType $type, array $subject, User $admin, string $reason): void
    {
        (new ModerationAction)->forceFill([...$subject, 'type' => $type, 'reason' => $reason, 'created_by_user_id' => $admin->id])->save();
    }

    /**
     * @param  list<ModerationActionType>  $types
     * @param  array<string, int|string>  $subject
     */
    public function lift(array $types, array $subject): void
    {
        // By id: an update that matches nothing locks the gap, and two admins would block each other's insert (MySQL).
        $ids = ModerationAction::query()->whereIn('type', $types)->where($subject)->whereNull('lifted_at')->pluck('id');
        if ($ids->isNotEmpty()) {
            ModerationAction::query()->whereKey($ids)->update(['lifted_at' => now(), 'updated_at' => now()]);
        }
    }

    public function appeal(ModerationAction $action, User $user, string $message): void
    {
        DB::transaction(function () use ($action, $user, $message) {
            // The person first, as suspending or reinstating an account does.
            User::query()->whereKey($user->getKey())->lockForUpdate()->firstOrFail();
            $locked = ModerationAction::query()->whereKey($action->getKey())->lockForUpdate()->firstOrFail();
            if (! $this->isInForce($locked) || $locked->appealed_at !== null || ! $locked->type->appealable()) {
                throw new ApiException(409, 'REVIEW_NOT_AVAILABLE', 'A review of this decision was already asked for, or the decision no longer applies. Reload the page.');
            }
            $locked->forceFill(['appeal' => $message, 'appealed_by_user_id' => $user->id, 'appealed_at' => now()])->save();
            $this->audit->record('moderation.review_requested', $user, $locked, changes: ['type' => $locked->type->value]);
        });
    }

    /** Keeps the decision and answers the request, once. */
    public function refuse(ModerationAction $action, User $admin, string $answer): void
    {
        DB::transaction(function () use ($action, $admin, $answer) {
            $locked = ModerationAction::query()->whereKey($action->getKey())->lockForUpdate()->firstOrFail();
            if (! $this->isInForce($locked) || $locked->appealed_at === null || $locked->answered_at !== null) {
                throw new ApiException(409, 'REVIEW_NOT_WAITING', 'This request is no longer waiting for an answer. Reload the page.');
            }
            $locked->forceFill(['answer' => $answer, 'answered_by_user_id' => $admin->id, 'answered_at' => now()])->save();
            $this->audit->record('moderation.review_refused', $admin, $locked, reason: $answer, changes: ['type' => $locked->type->value]);
            // A suspended account cannot open notices; it reads the answer when it tries to sign in.
            if ($locked->supplier !== null) {
                InAppNotice::toSupplier($locked->supplier, 'moderation.review_refused', 'Your review request was answered',
                    "An admin reviewed the decision about {$locked->supplier->name} again and kept it. The answer is on your dashboard.", '');
            }
        });
    }

    private function isInForce(ModerationAction $action): bool
    {
        return ModerationAction::query()->inForce()->whereKey($action->getKey())->exists();
    }

    /**
     * What applies to a business now, newest first, for its members.
     *
     * @return list<array<string, mixed>>
     */
    public function forSupplier(Supplier $supplier): array
    {
        return ModerationAction::query()->inForce()->where('supplier_id', $supplier->id)->with(['portfolioItem', 'package', 'service'])->latest('id')->get()
            ->map(fn (ModerationAction $action) => self::present($action))->all();
    }

    public function forAccount(User $user): ?ModerationAction
    {
        return ModerationAction::query()->whereNull('lifted_at')->where('user_id', $user->id)->latest('id')->first();
    }

    /**
     * For the affected person: never which admin decided.
     *
     * @return array<string, mixed>
     */
    public static function present(ModerationAction $action): array
    {
        return [
            'id' => $action->ulid,
            'type' => $action->type->value,
            'about' => self::about($action),
            'photo_id' => $action->portfolioItem?->ulid,
            'reason' => $action->reason,
            'decided_at' => $action->created_at?->toIso8601String(),
            'can_ask_review' => $action->appealed_at === null && $action->type->appealable(),
            'review' => $action->appealed_at === null ? null : [
                'message' => $action->appeal,
                'sent_at' => $action->appealed_at->toIso8601String(),
                'answer' => $action->answer,
                'answered_at' => $action->answered_at?->toIso8601String(),
            ],
        ];
    }

    /** The badge, image, package, service or photo it is about, if any. A photo without a text is told apart by its upload date. */
    public static function about(ModerationAction $action): ?string
    {
        if ($action->badge !== null) {
            return SupplierRecognition::BADGES[$action->badge]['label'] ?? $action->badge;
        }
        if ($action->image !== null) {
            return $action->image === 'logo' ? 'profile picture' : 'cover photo';
        }
        if ($item = $action->package ?? $action->service) {
            return $item->name;
        }
        $photo = $action->portfolioItem;

        return $photo === null ? null : ($photo->caption ?: $photo->alt_text ?: 'uploaded '.$photo->created_at?->timezone('Asia/Manila')->format('j M Y, g:i A'));
    }
}
