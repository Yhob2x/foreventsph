<?php

namespace App\Models;

use App\Enums\PromoComposition;
use App\Enums\PromoPurpose;
use App\Enums\PromoTemplateStatus;
use App\Enums\PromoTier;
use App\Models\Concerns\HasPublicUlid;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One promo design in the library: a drawn layout (composition) with its own colours, type and starting text. */
#[Fillable([
    'promo_collection_id', 'name', 'description', 'tier', 'purpose', 'composition', 'look', 'copy', 'ratios', 'formats',
    'available_from', 'available_until', 'repeats_yearly', 'sort_order',
])]
class PromoTemplate extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'tier' => PromoTier::class,
            'purpose' => PromoPurpose::class,
            'composition' => PromoComposition::class,
            'status' => PromoTemplateStatus::class,
            'look' => 'array',
            'copy' => 'array',
            'ratios' => 'array',
            'formats' => 'array',
            'published_at' => 'datetime',
            'available_from' => 'date:Y-m-d',
            'available_until' => 'date:Y-m-d',
            'repeats_yearly' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    /** Published and in season today (Manila), so suppliers can start a design with it. */
    public function isLive(): bool
    {
        if ($this->status !== PromoTemplateStatus::Published) {
            return false;
        }
        $format = $this->repeats_yearly ? 'm-d' : 'Y-m-d';
        $today = LocalDate::now()->format($format);
        $from = $this->available_from?->format($format);
        $until = $this->available_until?->format($format);
        // A yearly season may run over New Year, for example October to January.
        if ($this->repeats_yearly && $from !== null && $until !== null && $from > $until) {
            return $today >= $from || $today <= $until;
        }

        return ($from === null || $today >= $from) && ($until === null || $today <= $until);
    }

    /** @return BelongsTo<PromoCollection, $this> */
    public function collection(): BelongsTo
    {
        return $this->belongsTo(PromoCollection::class, 'promo_collection_id');
    }

    /** None means every category. @return BelongsToMany<SupplierCategory, $this> */
    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(SupplierCategory::class, 'promo_template_categories');
    }

    /** @return HasMany<PromoDesign, $this> */
    public function designs(): HasMany
    {
        return $this->hasMany(PromoDesign::class);
    }

    /** @return HasMany<PromoTemplateEvent, $this> */
    public function events(): HasMany
    {
        return $this->hasMany(PromoTemplateEvent::class);
    }
}
