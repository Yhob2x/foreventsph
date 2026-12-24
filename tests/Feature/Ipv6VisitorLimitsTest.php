<?php

namespace Tests\Feature;

use App\Models\ContentReport;
use App\Models\SupplierInquiry;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** One IPv6 connection can use every address of its /64 block, so the whole block is one visitor. */
class Ipv6VisitorLimitsTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private function visitor(int $host, string $block = '2001:db8:1:2'): static
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $block.'::'.dechex($host)])->withHeader('User-Agent', 'Browser A');
    }

    public function test_views_count_once_per_block(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);

        foreach ([1, 2, 3] as $host) {
            $this->visitor($host)->postJson("/api/v1/portfolio/{$photo->ulid}/views")->assertNoContent();
            $this->visitor($host)->postJson("/api/v1/suppliers/{$supplier->slug}/views")->assertNoContent();
        }
        $this->assertSame(1, $photo->fresh()->views_count);
        $this->assertSame(1, (int) DB::table('supplier_daily_stats')->where('supplier_id', $supplier->id)->value('profile_views'));

        $this->visitor(1, '2001:db8:1:3')->postJson("/api/v1/portfolio/{$photo->ulid}/views")->assertNoContent();
        $this->assertSame(2, $photo->fresh()->views_count);
    }

    public function test_password_guessing_from_one_block_is_limited(): void
    {
        foreach (range(1, 20) as $host) {
            $this->visitor($host)->postJson('/login', ['email' => "person{$host}@example.test", 'password' => 'wrong-password'])->assertUnprocessable();
        }

        $this->visitor(21)->postJson('/login', ['email' => 'person21@example.test', 'password' => 'wrong-password'])->assertTooManyRequests();
        $this->visitor(1, '2001:db8:1:3')->postJson('/login', ['email' => 'person22@example.test', 'password' => 'wrong-password'])->assertUnprocessable();
    }

    public function test_inquiries_from_one_block_share_the_hourly_limit_also_in_the_database(): void
    {
        $this->seed(ConsentTextSeeder::class);
        $url = '/api/v1/suppliers/'.$this->publicSupplier()->slug.'/inquiries';
        $inquiry = fn (int $n) => ['contact_name' => 'Ana', 'contact_email' => "ana{$n}@example.test", 'message' => 'Are you free on our date?', 'consent' => true];

        foreach (range(1, 5) as $n) {
            $this->visitor($n)->postJson($url, $inquiry($n))->assertCreated();
        }
        $this->visitor(6)->postJson($url, $inquiry(6))->assertTooManyRequests();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->visitor(7)->postJson($url, $inquiry(7))->assertTooManyRequests();
        $this->assertSame(5, SupplierInquiry::count());
    }

    public function test_one_block_reports_the_same_thing_once(): void
    {
        $this->seed(RoleSeeder::class);
        $photo = $this->publicPhoto($this->publicSupplier());

        foreach ([1, 2] as $host) {
            $this->visitor($host)->postJson('/api/v1/reports', ['target_type' => 'portfolio_item', 'target' => $photo->ulid, 'reason' => 'copyright'])->assertStatus(202);
        }

        $this->assertSame(1, ContentReport::count());
    }

    public function test_plain_route_limits_count_the_block_and_still_count_each_account_alone(): void
    {
        Route::middleware('throttle:2,1')->get('/_test/limited', fn () => 'ok');

        $this->visitor(1)->get('/_test/limited')->assertOk();
        $this->visitor(2)->get('/_test/limited')->assertOk();
        $this->visitor(3)->get('/_test/limited')->assertTooManyRequests();
        $this->visitor(1, '2001:db8:1:3')->get('/_test/limited')->assertOk();
        $this->actingAs(User::factory()->create());
        $this->visitor(4)->get('/_test/limited')->assertOk();
    }
}
