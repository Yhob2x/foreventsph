<?php

namespace Tests\Feature\Api;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class HealthApiTest extends TestCase
{
    public function test_health_reports_ok_when_database_is_reachable(): void
    {
        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('service', 'foreventsPh API')
            ->assertJsonPath('version', 'v1')
            ->assertJsonPath('checks.database', 'ok')
            ->assertJsonPath('checks.storage', 'ok')
            ->assertJsonMissingPath('environment')
            ->assertJsonStructure(['status', 'service', 'version', 'time', 'checks' => ['database', 'storage', 'queue']])
            ->assertHeader('X-Request-Id');
    }

    public function test_the_storage_check_writes_a_file_at_most_once_a_minute(): void
    {
        $disk = Storage::fake('local');
        Storage::shouldReceive('disk')->with('local')->twice()->andReturn($disk); // one write and one delete

        $this->getJson('/api/v1/health')->assertJsonPath('checks.storage', 'ok');
        $this->getJson('/api/v1/health')->assertJsonPath('checks.storage', 'ok');
    }

    public function test_health_reports_degraded_without_leaking_details_when_database_is_down(): void
    {
        config([
            'database.connections.unreachable' => [
                'driver' => 'mysql',
                'host' => '127.0.0.1',
                'port' => 1,
                'database' => 'unreachable',
                'username' => 'nobody',
                'password' => 'not-a-real-password',
                'options' => [\PDO::ATTR_TIMEOUT => 1],
            ],
            'database.default' => 'unreachable',
        ]);
        DB::purge('unreachable');

        $response = $this->getJson('/api/v1/health')
            ->assertStatus(503)
            ->assertJsonPath('status', 'degraded')
            ->assertJsonPath('checks.database', 'unavailable');

        $body = $response->getContent();
        $this->assertStringNotContainsString('SQLSTATE', $body);
        $this->assertStringNotContainsString('not-a-real-password', $body);
        $this->assertStringNotContainsString('nobody', $body);
    }
}
