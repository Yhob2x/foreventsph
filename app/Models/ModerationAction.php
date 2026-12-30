<?php

namespace App\Models;

use App\Enums\ModerationActionType;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One decision against a business or account, its reason, and the request to review it (BR-316, BR-317). */
class ModerationAction extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'type' => ModerationActionType::class,
            'lifted_at' => 'datetime',
            'appealed_at' => 'datetime',
            'answered_at' => 'datetime',
        ];
    }

    /** Still in force, and about something that still exists (a deleted photo or business needs no answer). */
    public function scopeInForce(Builder $query): void
    {
        $query->whereNull('lifted_at')
            ->where(fn (Builder $q) => $q->whereNull('supplier_id')->orWhereHas('supplier'))
            ->where(fn (Builder $q) => $q->whereNull('portfolio_item_id')->orWhereHas('portfolioItem'))
            ->where(fn (Builder $q) => $q->whereNull('supplier_package_id')->orWhereHas('package'))
            ->where(fn (Builder $q) => $q->whereNull('supplier_service_id')->orWhereHas('service'));
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<PortfolioItem, $this> */
    public function portfolioItem(): BelongsTo
    {
        return $this->belongsTo(PortfolioItem::class);
    }

    /** @return BelongsTo<SupplierPackage, $this> */
    public function package(): BelongsTo
    {
        return $this->belongsTo(SupplierPackage::class, 'supplier_package_id');
    }

    /** @return BelongsTo<SupplierService, $this> */
    public function service(): BelongsTo
    {
        return $this->belongsTo(SupplierService::class, 'supplier_service_id');
    }

    /** @return BelongsTo<User, $this> */
    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }
}
