<?php

namespace Tests\Feature\Api;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class HealthQueueApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_reports_a_delayed_queue_without_failing(): void
    {
        config(['queue.default' => 'database']);
        DB::table('jobs')->insert(['queue' => 'default', 'payload' => '{}', 'attempts' => 0, 'available_at' => now()->subMinutes(30)->getTimestamp(), 'created_at' => now()->subMinutes(30)->getTimestamp()]);

        $this->getJson('/api/v1/health')->assertOk()->assertJsonPath('checks.queue', 'delayed');
    }
}
