<?php

namespace App\Models;

use App\Enums\CollaboratorStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A supplier credited on another supplier's event album (WP-2.17). Attribution only, never co-ownership. */
class PortfolioAlbumCollaborator extends Model
{
    use HasPublicUlid;

    /** Non-removed credits per album; a spam guard, not a plan entitlement. */
    public const MAX_PER_ALBUM = 10;

    /** Days before a supplier that declined or left a credit can be asked again for the same album (BR-070). */
    public const COOLDOWN_DAYS = 30;

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['status' => CollaboratorStatus::class, 'responded_at' => 'datetime'];
    }

    /** @return BelongsTo<PortfolioAlbum, $this> */
    public function album(): BelongsTo
    {
        return $this->belongsTo(PortfolioAlbum::class, 'portfolio_album_id');
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }

    /** The role shown publicly: the free-text label, else the category name. */
    public function roleName(): ?string
    {
        return $this->role_label ?? $this->category?->name;
    }
}
