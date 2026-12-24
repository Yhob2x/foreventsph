<?php

namespace App\Http\Resources;

use App\Models\Supplier;
use App\Models\User;
use App\Policies\SupplierPolicy;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The signed-in user. Public ULIDs only; never the numeric id or status reasons.
 *
 * @mixin User
 */
class MeResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->ulid,
            'name' => $this->name,
            'email' => $this->email,
            'email_verified' => $this->email_verified_at !== null,
            'mobile_number' => $this->resource->loadMissing('profile')->profile?->mobile_number,
            'interests' => $this->resource->loadMissing('interests')->interests->where('is_active', true)->pluck('slug')->values()->all(),
            'roles' => $this->getRoleNames()->values()->all(),
            // Admin area only: which lists the menu may ask for. The API enforces them.
            'permissions' => $this->when($this->hasAnyRole(['admin', 'super_admin']), fn () => $this->getAllPermissions()->pluck('name')->values()->all()),
            'suppliers' => $this->suppliers->map(fn (Supplier $supplier) => [
                'id' => $supplier->ulid,
                'name' => $supplier->name,
                'slug' => $supplier->slug,
                'status' => $supplier->status->value,
                'role' => $supplier->pivot->role->value,
                'read_only' => app(SupplierPolicy::class)->readOnly($this->resource, $supplier),
            ])->values()->all(),
        ];
    }
}
