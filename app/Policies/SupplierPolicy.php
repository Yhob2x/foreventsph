<?php

namespace App\Policies;

use App\Enums\SupplierMemberRole;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Supplier ownership (BR-003, REQ-M09-04): only accepted members of the business may read or
 * edit it through the supplier API. Non-members get 404 so the existence of other businesses
 * is not disclosed.
 *
 * Team roles (audit R13), all decided here:
 * - owner: everything, including billing, deleting the business, team management, ownership
 *   transfer, the team activity log and verification evidence (SupplierVerificationService).
 * - editor (legacy `staff`): `view` and `update` only — profile, portfolio, services and
 *   packages, Promo Studio, inquiries, leads and proposals.
 */
class SupplierPolicy
{
    public function view(User $user, Supplier $supplier): Response
    {
        return $this->role($user, $supplier) !== null ? Response::allow() : Response::denyAsNotFound();
    }

    public function update(User $user, Supplier $supplier): Response
    {
        return $this->view($user, $supplier);
    }

    public function delete(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner of this business can delete it.');
    }

    /** Paying for and cancelling a plan (WP-4.2): the owner only; other members can see the plan. */
    public function billing(User $user, Supplier $supplier): Response
    {
        return $this->ownerOnly($user, $supplier, 'Only the owner of this business can change its plan.');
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
