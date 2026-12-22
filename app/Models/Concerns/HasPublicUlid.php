<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Concerns\HasUlids;

/**
 * Adds a public `ulid` column while keeping the BIGINT auto-increment primary key.
 * Sequential ids are never serialized by API Resources (docs/DATABASE_DESIGN.md §2).
 */
trait HasPublicUlid
{
    use HasUlids;

    /**
     * @return list<string>
     */
    public function uniqueIds(): array
    {
        return ['ulid'];
    }
}
