<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanRole;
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
 * stored as a hash, valid for 7 days, and no email is sent (the owner shares the link). Changes lock the plan row.
 */
class EventPlanMemberService
{
    public const INVITE_DAYS = 7;

    /** Members and open invites together, without the owner. */
    public const MAX_MEMBERS = 10;

    public function __construct(private readonly EventPlanService $plans, private readonly AuditLogger $audit) {}

    /** Invites someone, or gives their open invite a new link and role. @return string the link's token, shown once */
    public function invite(EventPlan $plan, User $owner, string $email, EventPlanRole $role): string
    {
        $email = mb_strtolower(trim($email));
        if ($email === mb_strtolower($owner->email)) {
            throw ValidationException::withMessages(['email' => 'You are already in this plan.']);
        }
        $token = Str::random(48);
        $this->plans->change($plan, function (EventPlan $plan) use ($owner, $email, $role, $token): void {
            // An invite that ran out frees its place.
            $plan->members()->whereNull('user_id')->where('expires_at', '<=', now())->where('email', '!=', $email)->delete();
            $member = $plan->members()->where('email', $email)->first();
            if ($member?->user_id !== null) {
                throw ValidationException::withMessages(['email' => 'This person is already in your plan.']);
            }
            if ($member === null && $plan->members()->count() >= self::MAX_MEMBERS) {
                throw new ApiException(409, 'PLAN_MEMBERS_FULL', 'A plan can have up to '.self::MAX_MEMBERS.' people besides you.', ['max' => self::MAX_MEMBERS]);
            }
            $member ??= $plan->members()->make();
            $member->forceFill([
                'email' => $email, 'role' => $role, 'token_hash' => hash('sha256', $token),
                'invited_by_user_id' => $owner->id, 'expires_at' => now()->addDays(self::INVITE_DAYS),
            ])->save();
            $this->plans->log($plan, $owner, 'members.invited');
            $this->audit->record('event_plan.member_invited', $owner, $plan, changes: ['invite' => $member->ulid, 'role' => $role->value]);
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
            InAppNotice::toUser(User::find($plan->owner_user_id), 'event_plan.member_joined', 'Someone joined your plan', "Someone you invited joined \"{$plan->title}\".", "/account/plans/{$plan->ulid}/people");
        });

        return $found->plan;
    }

    public function setRole(EventPlan $plan, User $owner, string $ulid, EventPlanRole $role): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($owner, $ulid, $role): void {
            $member = $plan->members()->where('ulid', $ulid)->firstOrFail();
            if ($member->role === $role) {
                return;
            }
            $before = $member->role->value;
            $member->forceFill(['role' => $role])->save();
            $this->plans->log($plan, $owner, 'members.role_changed');
            $this->audit->record('event_plan.member_role_changed', $owner, $plan, changes: ['member' => $member->ulid, 'role' => ['before' => $before, 'after' => $role->value]]);
        });
    }

    /** Removes a member or cancels an invite; the link stops working at once. */
    public function remove(EventPlan $plan, User $owner, string $ulid): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($owner, $ulid): void {
            $member = $plan->members()->where('ulid', $ulid)->firstOrFail();
            $this->drop($plan, $member);
            $this->plans->log($plan, $owner, $member->user_id === null ? 'members.invite_cancelled' : 'members.removed');
            $this->audit->record('event_plan.member_removed', $owner, $plan, changes: ['member' => $member->ulid]);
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

    private function drop(EventPlan $plan, EventPlanMember $member): void
    {
        if ($member->user_id !== null) {
            $plan->tasks()->where('assigned_user_id', $member->user_id)->update(['assigned_user_id' => null]);
        }
        $member->delete();
    }

    private function unavailable(): ApiException
    {
        return new ApiException(410, 'INVITE_UNAVAILABLE', 'This invite link has expired, was already used or was cancelled. Ask the plan\'s owner for a new link.');
    }
}
