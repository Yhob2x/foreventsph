<?php

namespace App\Policies;

use App\Enums\SupplierMemberRole;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\SupplierTeamService;
use Illuminate\Auth\Access\Response;

/**
 * Supplier ownership (BR-003, REQ-M09-04): only accepted members of the business may read or
 * edit it through the supplier API. Non-members get 404 so the existence of other businesses
 * is not disclosed.
 *
 * Team roles (audit R13), all decided here:
 * - owner: everything, including billing, deleting the business, team management, ownership
 *   transfer, the team activity log and verification evidence (SupplierVerificationService).
 * - editor (legacy `staff`): `view` and `update` only — profile (not its name, link and contact
 *   details, BR-030), portfolio, services and packages, Promo Studio, inquiries, leads and proposals.
 *   An editor over the plan's team size has `view` only (BR-032).
 */
class SupplierPolicy
{
    public function __construct(private readonly SupplierTeamService $team, private readonly EntitlementService $entitlements) {}

    public function view(User $user, Supplier $supplier): Response
    {
        return $this->role($user, $supplier) !== null ? Response::allow() : Response::denyAsNotFound();
    }

    public function update(User $user, Supplier $supplier): Response
    {
        $readOnly = $this->readOnly($user, $supplier);
        // This read came before the supplier row lock: the write that follows must look the plan up again under it.
        $this->entitlements->flush();

        return match (true) {
            $this->role($user, $supplier) === null => Response::denyAsNotFound(),
            $readOnly => Response::deny('You can only view this business: its plan has no room for more editors. Ask the owner to make room.'),
            default => Response::allow(),
        };
    }

    public function readOnly(User $user, Supplier $supplier): bool
    {
        $role = $this->role($user, $supplier);

        return $role !== null && $role !== SupplierMemberRole::Owner && in_array($user->id, $this->team->readOnlyIds($supplier), true);
    }

    /** Who the business is and where its customers are sent (BR-030): SupplierProfileService::OWNER_FIELDS. */
    public function updateIdentity(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner can change the business name, profile link, email, phone, website and social pages.');
    }

    public function delete(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner of this business can delete it.');
    }

    /** Taking the profile offline for a while, and back (WP-9.20). */
    public function pause(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner of this business can pause its profile.');
    }

    /** Paying for and cancelling a plan (WP-4.2): the owner only; other members can see the plan. */
    public function billing(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner of this business can change its plan.');
    }

    /** Asking an admin to review a decision about the business (BR-317). */
    public function askReview(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner of this business can ask for a review.');
    }

    /** Inviting, removing, transferring ownership and reading the team activity log. */
    public function manageTeam(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner of this business can manage its team.');
    }

    public function role(User $user, Supplier $supplier): ?SupplierMemberRole
    {
        $role = $supplier->members()
            ->whereKey($user->getKey())
            ->wherePivotNotNull('accepted_at')
            ->first()?->pivot?->role;

        return $role === null ? null : ($role instanceof SupplierMemberRole ? $role : SupplierMemberRole::from($role));
    }

    private function ownerOnly(User $user, Supplier $supplier, string $message): Response
    {
        return match ($this->role($user, $supplier)) {
            null => Response::denyAsNotFound(),
            SupplierMemberRole::Owner => Response::allow(),
            default => Response::deny($message),
        };
    }
}
