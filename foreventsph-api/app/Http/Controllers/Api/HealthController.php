<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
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
        $healthy = $database === 'ok';

        return response()->json([
            'status' => $healthy ? 'ok' : 'degraded',
            'service' => 'foreventsPh API',
            'version' => 'v1',
            'environment' => app()->environment(),
            'time' => now()->toIso8601String(),
            'checks' => [
                'database' => $database,
            ],
        ], $healthy ? 200 : 503);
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
