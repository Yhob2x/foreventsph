<?php

namespace App\Http\Resources;

use App\Models\Supplier;
use App\Models\User;
use App\Services\Auth\AdminTwoFactor;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The signed-in user. Public ULIDs only; never the numeric id, status reasons or 2FA secrets
 * (only whether two-factor sign-in is on or still needs setting up).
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
            'interests' => $this->resource->loadMissing('interests')->interests->pluck('slug')->values()->all(),
            'roles' => $this->getRoleNames()->values()->all(),
            'two_factor_enabled' => app(AdminTwoFactor::class)->enabled($this->resource),
            'two_factor_setup_required' => app(AdminTwoFactor::class)->setupRequired($this->resource),
            'suppliers' => $this->suppliers->map(fn (Supplier $supplier) => [
                'id' => $supplier->ulid,
                'name' => $supplier->name,
                'slug' => $supplier->slug,
                'status' => $supplier->status->value,
                'role' => $supplier->pivot->role->value,
            ])->values()->all(),
        ];
    }
}
