<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanRole;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\EventPlan;
use App\Models\EventPlanMember;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Who may open a plan (WP-6.1), with the rules of supplier team invites: a single-use link for one email address,
 * stored as a hash, valid for 7 days, and no email is sent (whoever invites shares the link). Changes lock the plan row,
 * and the role of the person who makes them is read again under that lock.
 */
class EventPlanMemberService
{
    public const INVITE_DAYS = 7;

    /** Members and open invites together, without the owner. */
    public const MAX_MEMBERS = 10;

    public function __construct(private readonly EventPlanService $plans, private readonly AuditLogger $audit) {}

    /** Invites someone, or gives their open invite a new link and role. @return string the link's token, shown once */
    public function invite(EventPlan $plan, User $actor, string $email, EventPlanRole $role): string
    {
        $email = mb_strtolower(trim($email));
        if ($email === mb_strtolower($actor->email)) {
            throw ValidationException::withMessages(['email' => 'You are already in this plan.']);
        }
        $token = Str::random(48);
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $email, $role, $token): void {
            $this->assertMayGive($plan, $actor, $role);
            if ($email === mb_strtolower((string) $plan->owner?->email)) {
                throw ValidationException::withMessages(['email' => 'This person is already in your plan.']);
            }
            // An invite that ran out frees its place.
            $plan->members()->whereNull('user_id')->where('expires_at', '<=', now())->where('email', '!=', $email)->delete();
            $member = $plan->members()->where('email', $email)->first();
            if ($member?->user_id !== null) {
                throw ValidationException::withMessages(['email' => 'This person is already in your plan.']);
            }
            if ($member !== null) {
                $this->assertMayGive($plan, $actor, $member->role);
            }
            if ($member === null && $plan->members()->count() >= self::MAX_MEMBERS) {
                throw new ApiException(409, 'PLAN_MEMBERS_FULL', 'A plan can have up to '.self::MAX_MEMBERS.' people besides you.', ['max' => self::MAX_MEMBERS]);
            }
            $member ??= $plan->members()->make();
            $member->forceFill([
                'email' => $email, 'role' => $role, 'token_hash' => hash('sha256', $token),
                'invited_by_user_id' => $actor->id, 'expires_at' => now()->addDays(self::INVITE_DAYS),
            ])->save();
            $this->plans->log($plan, $actor, 'members.invited');
            $this->audit->record('event_plan.member_invited', $actor, $plan, changes: ['invite' => $member->ulid, 'role' => $role->value]);
        });

        return $token;
    }

    public function findByToken(string $token): ?EventPlanMember
    {
        return EventPlanMember::query()->where('token_hash', hash('sha256', $token))->whereHas('plan')->with('plan.owner')->first();
    }

    public function accept(string $token, User $user): EventPlan
    {
        $found = $this->findByToken($token) ?? throw $this->unavailable();
        $this->plans->change($found->plan, function (EventPlan $plan) use ($found, $user): void {
            $member = $plan->members()->whereKey($found->id)->where('token_hash', $found->token_hash)->first();
            if ($member === null || ! $member->isPending()) {
                throw $this->unavailable();
            }
            // Whoever made the link must still be allowed to: not after losing the role, a suspension or a closed account.
            $inviter = User::find($member->invited_by_user_id);
            if ($inviter?->status !== UserStatus::Active || ! $plan->roleOf($inviter)?->canManage()) {
                throw $this->unavailable();
            }
            // Holding the link is not enough: it must be the account whose verified address was invited.
            if ($user->email_verified_at === null || mb_strtolower($user->email) !== $member->email) {
                throw new ApiException(403, 'INVITE_EMAIL_MISMATCH', 'This invite is for a different email. Sign in with the Google account it was sent to.');
            }
            if ($plan->roleOf($user) !== null) {
                throw new ApiException(409, 'ALREADY_MEMBER', 'You are already in this plan.');
            }
            $member->forceFill(['user_id' => $user->id, 'accepted_at' => now(), 'token_hash' => null, 'expires_at' => null])->save();
            $this->plans->log($plan, $user, 'members.joined');
            $this->audit->record('event_plan.member_joined', $user, $plan, changes: ['user' => $user->ulid, 'role' => $member->role->value]);
            InAppNotice::toUser(User::find($plan->owner_user_id), 'event_plan.member_joined', 'Someone joined your plan', "Someone who was invited joined \"{$plan->title}\".", "/account/plans/{$plan->ulid}/people");
        });

        return $found->plan;
    }

    public function setRole(EventPlan $plan, User $actor, string $ulid, EventPlanRole $role): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $ulid, $role): void {
            $member = $plan->members()->where('ulid', $ulid)->firstOrFail();
            $this->assertMayGive($plan, $actor, $member->role);
            $this->assertMayGive($plan, $actor, $role);
            if ($member->role === $role) {
                return;
            }
            $before = $member->role->value;
            $member->forceFill(['role' => $role])->save();
            if ($member->user_id !== null && ! $role->canManage()) {
                $this->dropInvitesOf($plan, $member->user_id);
            }
            $this->plans->log($plan, $actor, 'members.role_changed');
            $this->audit->record('event_plan.member_role_changed', $actor, $plan, changes: ['member' => $member->ulid, 'role' => ['before' => $before, 'after' => $role->value]]);
        });
    }

    /** Removes a member or cancels an invite; the link stops working at once. */
    public function remove(EventPlan $plan, User $actor, string $ulid): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $ulid): void {
            $member = $plan->members()->where('ulid', $ulid)->firstOrFail();
            $this->assertMayGive($plan, $actor, $member->role);
            $this->drop($plan, $member);
            $this->plans->log($plan, $actor, $member->user_id === null ? 'members.invite_cancelled' : 'members.removed');
            $this->audit->record('event_plan.member_removed', $actor, $plan, changes: ['member' => $member->ulid]);
            if ($member->user_id !== null) {
                InAppNotice::toUser(User::find($member->user_id), 'event_plan.member_removed', 'Removed from a plan', "You no longer have access to \"{$plan->title}\".", '/account/plans');
            }
        });
    }

    public function leave(EventPlan $plan, User $user): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($user): void {
            $member = $plan->members()->where('user_id', $user->id)->first()
                ?? throw new ApiException(409, 'OWNER_CANNOT_LEAVE', 'You own this plan. Delete it instead of leaving.');
            $this->drop($plan, $member);
            $this->plans->log($plan, $user, 'members.left');
            $this->audit->record('event_plan.member_left', $user, $plan, changes: ['user' => $user->ulid]);
        });
    }

    /** Administrators look after editors and viewers; only the owner makes, changes or removes an administrator. */
    private function assertMayGive(EventPlan $plan, User $actor, EventPlanRole $role): void
    {
        $own = $plan->roleOf($actor);
        if ($own !== EventPlanRole::Owner && ! ($own === EventPlanRole::Administrator && $role !== EventPlanRole::Administrator)) {
            throw new ApiException(403, 'FORBIDDEN', 'Only the owner of this plan can do that.');
        }
    }

    private function drop(EventPlan $plan, EventPlanMember $member): void
    {
        if ($member->user_id !== null) {
            $plan->tasks()->where('assigned_user_id', $member->user_id)->update(['assigned_user_id' => null]);
            $this->dropInvitesOf($plan, $member->user_id);
            // The organizer's person is gone, so the plan can have another organizer. Their staff leaving changes nothing.
            if ($member->role === EventPlanRole::Administrator && $plan->organizer?->members()->whereKey($member->user_id)->exists()) {
                $plan->forceFill(['organizer_supplier_id' => null])->save();
            }
        }
        $member->delete();
    }

    /** Links they made and nobody used yet would let people in after they lost the right to invite. */
    private function dropInvitesOf(EventPlan $plan, int $userId): void
    {
        $plan->members()->whereNull('user_id')->where('invited_by_user_id', $userId)->delete();
    }

    private function unavailable(): ApiException
    {
        return new ApiException(410, 'INVITE_UNAVAILABLE', 'This invite link has expired, was already used or was cancelled. Ask the plan\'s owner for a new link.');
    }
}
