<?php

namespace App\Services\Suppliers;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierInvite;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Supplier team members (audit R13): invitations, removal, leaving and ownership transfer.
 * Every change locks the supplier row so seat checks and the single-owner rule hold under
 * concurrent requests, and every change is audit-logged against the supplier, with ids only: that log is never
 * edited, so a name or email in it would outlive the account.
 *
 * No email is sent (owner decision): the owner copies the invite link and shares it themselves.
 */
class SupplierTeamService
{
    public const INVITE_DAYS = 7;

    public function __construct(
        private readonly EntitlementService $entitlements,
        private readonly AuditLogger $audit,
    ) {}

    /** Seats used: accepted members (owners included) plus pending invites. */
    public function seatsUsed(Supplier $supplier, ?string $exceptEmail = null): int
    {
        return $supplier->members()->wherePivotNotNull('accepted_at')->count()
            + SupplierInvite::query()->where('supplier_id', $supplier->id)->pending()
                ->when($exceptEmail, fn ($q, string $email) => $q->where('email', '!=', $email))->count();
    }

    /**
     * Editors over the plan's team size (BR-032): they keep their place and can look, but not change anything. Owners
     * and the editors who joined first keep working; the rest return when the plan or the team makes room.
     *
     * @return list<int> user ids
     */
    public function readOnlyIds(Supplier $supplier): array
    {
        $max = $this->entitlements->limit($supplier, 'team.max_members');
        if ($max === null) {
            return [];
        }
        [$owners, $editors] = $supplier->members()->wherePivotNotNull('accepted_at')
            ->orderBy('supplier_users.accepted_at')->orderBy('supplier_users.id')->get()
            ->partition(fn (User $member) => $member->pivot->role === SupplierMemberRole::Owner);

        return $editors->slice(max(0, $max - $owners->count()))->pluck('id')->values()->all();
    }

    /**
     * Creates an invite, or gives a pending invite for the same email a new link (only the hash
     * is stored, so a lost link cannot be shown again). Returns the invite and its plain token.
     *
     * @return array{0: SupplierInvite, 1: string}
     */
    public function invite(Supplier $supplier, User $owner, string $email): array
    {
        $email = mb_strtolower(trim($email));

        return DB::transaction(function () use ($supplier, $owner, $email) {
            $supplier = $this->lock($supplier);

            if ($supplier->members()->wherePivotNotNull('accepted_at')->whereRaw('LOWER(users.email) = ?', [$email])->exists()) {
                throw ValidationException::withMessages(['email' => 'This person is already on your team.']);
            }
            $this->assertSeat($supplier, $this->seatsUsed($supplier, $email));

            $token = Str::random(48);
            $invite = SupplierInvite::query()->where('supplier_id', $supplier->id)->where('email', $email)->pending()->first()
                ?? new SupplierInvite;
            $renewed = $invite->exists;
            $invite->forceFill([
                'supplier_id' => $supplier->id,
                'email' => $email,
                'role' => SupplierMemberRole::Editor,
                'token_hash' => SupplierInvite::hashToken($token),
                'invited_by_user_id' => $owner->id,
                'expires_at' => now()->addDays(self::INVITE_DAYS),
            ])->save();

            $this->audit->record($renewed ? 'supplier.team.invite_renewed' : 'supplier.team.invite_created', $owner, $supplier, changes: [
                'invite' => $invite->id, 'role' => SupplierMemberRole::Editor->value,
            ]);

            return [$invite, $token];
        });
    }

    public function revoke(Supplier $supplier, User $owner, SupplierInvite $invite): void
    {
        DB::transaction(function () use ($supplier, $owner, $invite) {
            $this->lock($supplier);
            $invite = SupplierInvite::query()->whereKey($invite->id)->lockForUpdate()->firstOrFail();
            if (! $invite->isPending()) {
                return;
            }
            $invite->forceFill(['revoked_at' => now()])->save();
            $this->audit->record('supplier.team.invite_revoked', $owner, $supplier, changes: ['invite' => $invite->id]);
        });
    }

    /** Pending invite for a link token, or null. */
    public function findByToken(string $token): ?SupplierInvite
    {
        return SupplierInvite::query()->where('token_hash', SupplierInvite::hashToken($token))->with('supplier')->first();
    }

    public function accept(string $token, User $user): Supplier
    {
        // Read before the transaction: under MySQL a read before the lock would freeze an old view of the seats.
        $found = SupplierInvite::query()->where('token_hash', SupplierInvite::hashToken($token))->with('supplier')->first();
        if ($found === null || $found->supplier === null) {
            throw $this->unavailable();
        }

        return DB::transaction(function () use ($found, $user) {
            // Lock order: supplier, then invite (same as invite/revoke), so concurrent accepts serialize.
            $supplier = $this->lock($found->supplier);
            $invite = SupplierInvite::query()->whereKey($found->id)->lockForUpdate()->firstOrFail();
            if (! $invite->isPending()) {
                throw $this->unavailable();
            }

            // Only the Google account whose verified address was invited may accept (ADR-0006).
            if ($user->google_id === null || $user->email_verified_at === null || mb_strtolower($user->email) !== mb_strtolower($invite->email)) {
                throw new ApiException(403, 'INVITE_EMAIL_MISMATCH', 'This invite is for a different email. Sign in with the Google account it was sent to.');
            }
            if ($supplier->members()->whereKey($user->id)->exists()) {
                throw new ApiException(409, 'ALREADY_MEMBER', 'You are already on this team.');
            }
            $this->assertSeat($supplier, $supplier->members()->wherePivotNotNull('accepted_at')->count(), joining: true);

            $supplier->members()->attach($user->id, [
                'role' => $invite->role->value,
                'invited_by_user_id' => $invite->invited_by_user_id,
                'accepted_at' => now(),
            ]);
            $invite->forceFill(['accepted_at' => now(), 'accepted_by_user_id' => $user->id])->save();
            if (! $user->hasRole('supplier')) {
                $user->assignRole('supplier');
            }

            $this->audit->record('supplier.team.invite_accepted', $user, $supplier, changes: [
                'user' => $user->ulid, 'role' => $invite->role->value,
            ], actorRole: 'supplier');
            foreach ($this->owners($supplier) as $owner) {
                InAppNotice::toUser($owner, 'team.member_joined', 'New team member', "{$user->name} joined {$supplier->name} as an editor.", '/supplier?'.http_build_query(['business' => $supplier->ulid]));
            }

            return $supplier;
        });
    }

    /** Owners remove editors; an owner is never removed (transfer ownership first). */
    public function remove(Supplier $supplier, User $owner, User $member): void
    {
        DB::transaction(function () use ($supplier, $owner, $member) {
            $supplier = $this->lock($supplier);
            $role = $this->roleOf($supplier, $member) ?? throw new ApiException(404, 'NOT_FOUND', 'This person is not on your team.');
            if ($role === SupplierMemberRole::Owner) {
                throw new ApiException(409, 'OWNER_CANNOT_BE_REMOVED', 'The owner cannot be removed. Transfer ownership first.');
            }
            $supplier->members()->detach($member->id);
            $this->audit->record('supplier.team.member_removed', $owner, $supplier, changes: ['user' => $member->ulid]);
            InAppNotice::toUser($member, 'team.member_removed', 'Removed from a team', "You no longer have access to {$supplier->name}.", '/supplier/profile');
        });
    }

    /** Anyone may leave except the last owner. */
    public function leave(Supplier $supplier, User $user): void
    {
        DB::transaction(function () use ($supplier, $user) {
            $supplier = $this->lock($supplier);
            $role = $this->roleOf($supplier, $user) ?? throw new ApiException(404, 'NOT_FOUND', 'You are not on this team.');
            if ($role === SupplierMemberRole::Owner && $this->owners($supplier)->count() <= 1) {
                throw new ApiException(409, 'LAST_OWNER', 'You are the only owner. Transfer ownership before you leave.');
            }
            $supplier->members()->detach($user->id);
            $this->audit->record('supplier.team.member_left', $user, $supplier, changes: ['user' => $user->ulid], actorRole: 'supplier');
        });
    }

    /** Single-owner model: the target becomes the owner and the previous owner an editor. */
    public function transfer(Supplier $supplier, User $owner, User $target, string $confirmName): void
    {
        if (mb_strtolower(trim($confirmName)) !== mb_strtolower($supplier->name)) {
            throw ValidationException::withMessages(['confirm_name' => 'The name does not match. Type it exactly as shown.']);
        }

        DB::transaction(function () use ($supplier, $owner, $target) {
            $supplier = $this->lock($supplier);
            // A new owner would hide from the reviewing admin who the suspended business belonged to.
            if ($supplier->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            if ($target->is($owner) || $this->roleOf($supplier, $target) === null) {
                throw ValidationException::withMessages(['user' => 'Choose a member of your team.']);
            }
            // A suspended or deleted account cannot run the business; the business would be left with no owner.
            if ($target->status !== UserStatus::Active || $target->deletion_requested_at !== null) {
                throw ValidationException::withMessages(['user' => 'Choose an active member of your team.']);
            }
            if ($this->roleOf($supplier, $owner) !== SupplierMemberRole::Owner) {
                throw new ApiException(403, 'FORBIDDEN', 'Only the owner of this business can manage its team.');
            }
            $supplier->members()->updateExistingPivot($target->id, ['role' => SupplierMemberRole::Owner->value]);
            $supplier->members()->updateExistingPivot($owner->id, ['role' => SupplierMemberRole::Editor->value]);
            // The new owner decides who joins; links of the former owner stop working.
            SupplierInvite::query()->where('supplier_id', $supplier->id)->pending()->update(['revoked_at' => now()]);
            // The former owner's yes to our social media posts is not the new owner's (WP-9.19).
            if ($supplier->promo_consent_at !== null) {
                $supplier->forceFill(['promo_consent_at' => null, 'promo_consent_text_id' => null, 'promo_consent_by_user_id' => null])->save();
                $this->audit->record('supplier.promo_consent_withdrawn', $owner, $supplier, reason: 'The business has a new owner.');
            }

            $this->audit->record('supplier.team.ownership_transferred', $owner, $supplier, changes: [
                'from' => $owner->ulid, 'to' => $target->ulid,
            ]);
            InAppNotice::toSupplier($supplier, 'team.ownership_transferred', 'New owner', "{$target->name} is now the owner of {$supplier->name}.", '');
        });
    }

    public function roleOf(Supplier $supplier, User $user): ?SupplierMemberRole
    {
        $role = $supplier->members()->whereKey($user->id)->wherePivotNotNull('accepted_at')->first()?->pivot?->role;

        return $role === null ? null : ($role instanceof SupplierMemberRole ? $role : SupplierMemberRole::from($role));
    }

    private function lock(Supplier $supplier): Supplier
    {
        return Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
    }

    /** `joining`: the reader is the invited person, who cannot change the plan or the team. */
    private function assertSeat(Supplier $supplier, int $used, bool $joining = false): void
    {
        $max = $this->entitlements->limit($supplier, 'team.max_members');
        if ($max !== null && $used >= $max) {
            if ($joining) {
                throw new ApiException(409, 'TEAM_FULL', "This team has no free place on the business's plan. Ask the owner to make room, then open this link again.", ['max' => $max]);
            }
            // Same rule as `plansOpen` in resources/js/lib/supplier/billing.ts.
            $canUpgrade = SubscriptionService::paymentInstructions() !== '' && SubscriptionPlan::query()
                ->where('is_active', true)->where('is_public', true)->where('is_default', false)
                ->whereKeyNot($this->entitlements->planFor($supplier)->id)->exists();

            throw new ApiException(409, 'TEAM_FULL', $max === 1
                ? 'Your plan has room for the owner only.'.($canUpgrade ? ' Upgrade your plan to add people.' : '')
                : "Your plan allows {$max} team members. ".($canUpgrade ? 'Upgrade your plan or remove someone first.' : 'Remove someone first.'), ['max' => $max]);
        }
    }

    /** @return Collection<int, User> */
    private function owners(Supplier $supplier)
    {
        return $supplier->members()->wherePivotNotNull('accepted_at')->wherePivot('role', SupplierMemberRole::Owner->value)->get();
    }

    private function unavailable(): ApiException
    {
        return new ApiException(410, 'INVITE_UNAVAILABLE', 'This invite link has expired, was already used or was cancelled. Ask the owner for a new link.');
    }
}
