<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Notifications\DatabaseNotification;

/** Retention for in-app notifications (WP-2.7): read ones go after 90 days, all after 180. Runs via model:prune. */
class Notification extends DatabaseNotification
{
    use MassPrunable;

    public function prunable(): Builder
    {
        return static::query()->where(fn (Builder $q) => $q
            ->where(fn (Builder $read) => $read->whereNotNull('read_at')->where('created_at', '<', now()->subDays(90)))
            ->orWhere('created_at', '<', now()->subDays(180)));
    }
}
