<?php

namespace App\Models;

use App\Enums\SupplierMemberRole;
use Illuminate\Database\Eloquent\Relations\Pivot;

/**
 * Membership of a user in a supplier business; the basis of every ownership check.
 * Exactly one owner per supplier is enforced by the membership service (invariant I-16).
 */
class SupplierUser extends Pivot
{
    protected $table = 'supplier_users';

    public $incrementing = true;

    protected function casts(): array
    {
        return [
            'role' => SupplierMemberRole::class,
            'accepted_at' => 'datetime',
        ];
    }
}
