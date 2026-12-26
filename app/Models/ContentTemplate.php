<?php

namespace App\Models;

use App\Enums\ContentLayout;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** A layout with its starting colors, type and sections (WP-9.19). Built-in templates (`seed_key`) are never changed; admins copy them. */
class ContentTemplate extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['layout' => ContentLayout::class, 'hidden_sections' => 'array'];
    }

    public function isBuiltIn(): bool
    {
        return $this->seed_key !== null;
    }

    /** @return HasMany<GeneratedContent, $this> */
    public function contents(): HasMany
    {
        return $this->hasMany(GeneratedContent::class);
    }
}
