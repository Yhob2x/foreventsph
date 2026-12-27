<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

/** What runs in the background, for the admin overview (WP-9.20): without it a stopped worker or scheduler goes unnoticed. */
final class SystemStatus
{
    private const SCHEDULER_KEY = 'system:scheduler-seen';

    private const FAILURES_KEY = 'system:task-failures';

    /** Called by the scheduler every minute. */
    public static function schedulerRan(): void
    {
        Cache::forever(self::SCHEDULER_KEY, now()->getTimestamp());
    }

    /** "never" on a new installation, "late" after 10 minutes without a run. */
    public static function scheduler(): string
    {
        $seen = Cache::get(self::SCHEDULER_KEY);

        return match (true) {
            $seen === null => 'never',
            (int) $seen < now()->subMinutes(10)->getTimestamp() => 'late',
            default => 'ok',
        };
    }

    public static function taskFailed(string $task): void
    {
        Cache::put(self::FAILURES_KEY, [$task => now()->toIso8601String()] + self::failedTasks(), now()->addDays(7));
    }

    /** It worked again, so nobody has to look. */
    public static function taskFinished(string $task): void
    {
        $failed = self::failedTasks();
        if (isset($failed[$task])) {
            Cache::put(self::FAILURES_KEY, array_diff_key($failed, [$task => true]), now()->addDays(7));
        }
    }

    /** @return array<string, string> command => when it failed last, until it works again */
    public static function failedTasks(): array
    {
        return Cache::get(self::FAILURES_KEY, []);
    }

    /** "delayed" when a database-queue job has waited more than 10 minutes, so the worker is likely stopped. */
    public static function queue(): string
    {
        if (config('queue.default') !== 'database') {
            return 'unknown';
        }
        try {
            $oldest = DB::table(config('queue.connections.database.table', 'jobs'))->whereNull('reserved_at')->min('available_at');
        } catch (Throwable) {
            return 'unknown';
        }

        return $oldest !== null && (int) $oldest < now()->subMinutes(10)->getTimestamp() ? 'delayed' : 'ok';
    }
}
