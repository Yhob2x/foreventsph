<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Plan catalogue (MASTER_BLUEPRINT §10.1): Free (default) plus the paid plans an admin edits (WP-4.1).
 */
#[Fillable(['code', 'name', 'description', 'price_monthly', 'price_annual', 'is_default', 'is_active', 'is_public', 'sort_order'])]
class SubscriptionPlan extends Model
{
    protected function casts(): array
    {
        return [
            'price_monthly' => 'decimal:2',
            'price_annual' => 'decimal:2',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'is_public' => 'boolean',
        ];
    }

    /** @return HasMany<SupplierSubscription, $this> */
    public function subscriptions(): HasMany
    {
        return $this->hasMany(SupplierSubscription::class);
    }

    /** @return HasMany<SubscriptionLimit, $this> */
    public function limits(): HasMany
    {
        return $this->hasMany(SubscriptionLimit::class);
    }
}
