<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * Versioned consent wording (MASTER_BLUEPRINT §14.3). A wording change creates a new version;
 * rows referenced by a consent are never edited.
 */
#[Fillable(['consent_key', 'version', 'body', 'body_sha256', 'effective_at', 'retired_at'])]
class ConsentText extends Model
{
    protected function casts(): array
    {
        return [
            'effective_at' => 'datetime',
            'retired_at' => 'datetime',
        ];
    }

    /** @param Builder<ConsentText> $query */
    public function scopeCurrent(Builder $query, string $key): void
    {
        $query->where('consent_key', $key)
            ->whereNull('retired_at')
            ->where('effective_at', '<=', now())
            ->latest('effective_at');
    }
}
