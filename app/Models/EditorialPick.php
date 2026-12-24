<?php

namespace App\Models;

use App\Enums\EditorialPickKind;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A supplier the team spotlights for a window (recognition audit R-3). Labeled "Editor's pick", apart from paid Featured. */
class EditorialPick extends Model
{
    use HasPublicUlid;

    /** Most picks shown at once. */
    public const MAX = 3;

    protected function casts(): array
    {
        return [
            'kind' => EditorialPickKind::class,
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
        ];
    }

    public function scopeLiveAt(Builder $query, \DateTimeInterface $at): void
    {
        $query->where('starts_at', '<=', $at)->where('ends_at', '>', $at);
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed(); // The admin list still names a deleted business.
    }
}
