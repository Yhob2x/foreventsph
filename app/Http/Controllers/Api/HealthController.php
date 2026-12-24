<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/**
 * Liveness + dependency check used by the frontend connection test,
 * uptime monitoring and deploy smoke tests.
 *
 * Never exposes connection details, credentials or exception messages.
 */
class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $database = $this->databaseStatus();
        $storage = $this->storageStatus();
        $healthy = $database === 'ok' && $storage === 'ok';

        return response()->json([
            'status' => $healthy ? 'ok' : 'degraded',
            'service' => 'foreventsPh API',
            'version' => 'v1',
            'time' => now()->toIso8601String(),
            'checks' => [
                'database' => $database,
                'storage' => $storage,
                // Informational: a stopped worker leaves photos on "Processing" while the site still works.
                'queue' => $database === 'ok' ? $this->queueStatus() : 'unknown',
            ],
        ], $healthy ? 200 : 503);
    }

    /** Uploads and share cards need a writable disk. Anyone can call this, so it writes at most once a minute. */
    private function storageStatus(): string
    {
        $probe = 'health/'.Str::random(12);
        try {
            $ok = Cache::remember('health:storage', 60, fn () => Storage::disk('local')->put($probe, 'ok') && Storage::disk('local')->delete($probe));

            return $ok ? 'ok' : 'unavailable';
        } catch (Throwable $e) {
            Log::warning('Health check: storage not writable', ['exception' => $e::class]);

            return 'unavailable';
        }
    }

    /** "delayed" when a database-queue job has waited more than 10 minutes, so the worker is likely stopped. */
    private function queueStatus(): string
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

    private function databaseStatus(): string
    {
        try {
            DB::connection()->select('select 1');

            return 'ok';
        } catch (Throwable $e) {
            Log::warning('Health check: database unavailable', ['exception' => $e::class]);

            return 'unavailable';
        }
    }
}
