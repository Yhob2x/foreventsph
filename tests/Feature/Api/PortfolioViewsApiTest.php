<?php

namespace Tests\Feature\Api;

use App\Models\PortfolioView;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

class PortfolioViewsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private function recordView(string $ulid, string $ip = '203.0.113.5', string $agent = 'Browser A')
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])->withHeader('User-Agent', $agent)
            ->postJson("/api/v1/portfolio/{$ulid}/views");
    }

    public function test_guest_view_counts_once_per_day(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->recordView($photo->ulid)->assertNoContent();
        $this->recordView($photo->ulid)->assertNoContent();
        $this->assertSame(1, $photo->fresh()->views_count);

        $this->travel(1)->day();
        $this->recordView($photo->ulid)->assertNoContent();
        $this->assertSame(2, $photo->fresh()->views_count);
    }

    public function test_different_visitors_count_separately(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->recordView($photo->ulid, '203.0.113.5')->assertNoContent();
        $this->recordView($photo->ulid, '198.51.100.7')->assertNoContent();
        $this->assertSame(2, $photo->fresh()->views_count);
    }

    public function test_changing_the_user_agent_does_not_count_a_guest_again(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        foreach (['Browser A', 'Browser B', 'Browser C'] as $agent) {
            $this->recordView($photo->ulid, agent: $agent)->assertNoContent();
        }
        $this->assertSame(1, $photo->fresh()->views_count);
    }

    public function test_crawlers_and_admins_are_not_counted(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->recordView($photo->ulid, agent: 'Googlebot/2.1')->assertNoContent();
        $this->seed(RoleSeeder::class);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin);
        $this->recordView($photo->ulid, '198.51.100.7')->assertNoContent();
        $this->assertSame(0, $photo->fresh()->views_count);
    }

    public function test_signed_in_user_counts_once_across_ips(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->actingAs(User::factory()->create());

        $this->recordView($photo->ulid, '203.0.113.5')->assertNoContent();
        $this->recordView($photo->ulid, '198.51.100.7')->assertNoContent();
        $this->assertSame(1, $photo->fresh()->views_count);
    }

    public function test_supplier_member_view_is_not_counted(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $this->actingAs($this->memberOf($supplier));

        $this->recordView($photo->ulid)->assertNoContent();
        $this->assertSame(0, $photo->fresh()->views_count);
    }

    public function test_hidden_photo_returns_404(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier(), ['visibility' => 'hidden']);

        $this->recordView($photo->ulid)->assertNotFound();
        $this->assertSame(0, $photo->fresh()->views_count);
    }

    public function test_no_ip_or_user_agent_is_stored(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->recordView($photo->ulid, '203.0.113.5', 'Browser A')->assertNoContent();

        $row = (array) DB::table('portfolio_views')->first();
        $this->assertMatchesRegularExpression('/^[0-9a-f]{64}$/', $row['visitor_hash']);
        $this->assertStringNotContainsString('203.0.113.5', json_encode($row));
        $this->assertStringNotContainsString('Browser A', json_encode($row));
    }

    public function test_old_rows_are_pruned(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->recordView($photo->ulid)->assertNoContent();
        DB::table('portfolio_views')->insert([
            'portfolio_item_id' => $photo->id, 'visitor_hash' => str_repeat('b', 64),
            'viewed_on' => now()->subDays(3)->toDateString(), 'created_at' => now()->subDays(3),
        ]);

        Artisan::call('model:prune', ['--model' => [PortfolioView::class]]);

        $this->assertSame(1, DB::table('portfolio_views')->count());
        $this->assertSame(1, $photo->fresh()->views_count);
    }
}
