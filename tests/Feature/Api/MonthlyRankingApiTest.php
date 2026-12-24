<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** "Best of the month" (owner request 2026-12-24): ranking, admin actions, public page and picture. */
class MonthlyRankingApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
        // January 2027 in Manila: December 2026 has ended.
        $this->travelTo(Carbon::parse('2027-01-10 04:00:00', 'UTC'));
    }

    /** Appreciations by new users at a UTC time. */
    private function appreciate(PortfolioItem $item, int $count, string $utc = '2026-12-15 04:00:00'): void
    {
        foreach (User::factory()->count($count)->create() as $user) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $user->id, 'portfolio_item_id' => $item->id, 'created_at' => $utc, 'updated_at' => $utc]);
        }
    }

    private function ranks(string $month = '2026-12'): array
    {
        return collect($this->actingAs($this->admin)->getJson("/api/v1/admin/monthly-rankings/{$month}")->assertOk()->json('data.entries'))
            ->map(fn ($e) => [$e['rank'], $e['id'], $e['appreciations']])->all();
    }

    public function test_counts_only_appreciations_inside_the_manila_month(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->appreciate($photo, 1, '2026-11-30 16:30:00'); // 00:30 on 1 December in Manila
        $this->appreciate($photo, 1, '2026-11-30 15:30:00'); // still November in Manila
        $this->appreciate($photo, 1, '2026-12-31 15:59:00'); // 23:59 on 31 December in Manila
        $this->appreciate($photo, 1, '2026-12-31 16:00:00'); // January in Manila

        $this->assertSame([[1, $photo->ulid, 2]], $this->ranks());
    }

    public function test_orders_by_count_then_earlier_last_appreciation_caps_per_supplier_and_skips_zero(): void
    {
        $busy = $this->publicSupplier();
        [$a, $b, $c] = [$this->publicPhoto($busy), $this->publicPhoto($busy), $this->publicPhoto($busy)];
        $other = $this->publicSupplier();
        [$late, $early, $none] = [$this->publicPhoto($other), $this->publicPhoto($other), $this->publicPhoto($other)];
        $hidden = $this->publicPhoto($this->publicSupplier(), ['visibility' => 'hidden']);
        $this->appreciate($a, 5);
        $this->appreciate($b, 4);
        $this->appreciate($c, 3); // third work of the same supplier: left out
        $this->appreciate($late, 2, '2026-12-20 04:00:00');
        $this->appreciate($early, 2, '2026-12-10 04:00:00');
        $this->appreciate($hidden, 9);
        $this->appreciate($none, 1, '2026-11-10 04:00:00'); // only appreciated in another month

        $this->assertSame([[1, $a->ulid, 5], [2, $b->ulid, 4], [3, $early->ulid, 2], [4, $late->ulid, 2]], $this->ranks());
    }

    public function test_appreciations_by_suspended_or_deleting_accounts_are_not_counted(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->appreciate($photo, 3);
        [$suspended, $deleting] = DB::table('portfolio_appreciations')->orderBy('id')->limit(2)->pluck('user_id')->all();
        User::whereKey($suspended)->update(['status' => UserStatus::Suspended]);
        User::whereKey($deleting)->update(['deletion_requested_at' => now()]);

        $this->assertSame([[1, $photo->ulid, 1]], $this->ranks());
    }

    public function test_endpoints_are_admin_only(): void
    {
        $this->getJson('/api/v1/admin/monthly-rankings/2026-12')->assertUnauthorized();
        $user = User::factory()->create();
        $this->actingAs($user)->getJson('/api/v1/admin/monthly-rankings/2026-12')->assertForbidden();
        $this->actingAs($user)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertForbidden();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/monthly-rankings/2026-13')->assertNotFound();
        $this->assertSame(0, MonthlyRanking::count());
    }

    public function test_exclude_reranks_and_is_audited_and_locked_after_publishing(): void
    {
        $first = $this->publicPhoto($this->publicSupplier());
        $second = $this->publicPhoto($this->publicSupplier());
        $this->appreciate($first, 3);
        $this->appreciate($second, 1);
        $url = "/api/v1/admin/monthly-rankings/2026-12/items/{$first->ulid}/exclude";

        $this->actingAs($this->admin)->postJson($url)->assertOk()->assertJsonPath('data.excluded.0.id', $first->ulid);
        $this->actingAs($this->admin)->postJson($url)->assertOk();
        $this->assertSame([[1, $second->ulid, 1]], $this->ranks());
        $this->assertSame(1, AuditLog::where('action', 'ranking.excluded')->count());

        $this->actingAs($this->admin)->deleteJson($url)->assertOk()->assertJsonCount(0, 'data.excluded');
        $this->assertSame(1, AuditLog::where('action', 'ranking.restored')->count());
        $this->assertSame($first->ulid, $this->ranks()[0][1]);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk();
        $this->actingAs($this->admin)->postJson($url)->assertStatus(409)->assertJsonPath('error.code', 'RANKING_PUBLISHED');
    }

    public function test_publish_freezes_notifies_once_and_unpublish_hides_the_page(): void
    {
        $supplier = $this->publicSupplier();
        $member = $this->memberOf($supplier);
        $photo = $this->publicPhoto($supplier);
        $this->appreciate($photo, 2);

        $this->get('/best-of/2026-12')->assertNotFound();
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')
            ->assertOk()->assertJsonPath('data.status', 'published')->assertJsonPath('data.public_url', rtrim((string) config('app.url'), '/').'/best-of/2026-12');
        $this->assertSame(1, AuditLog::where('action', 'ranking.published')->count());

        // Later appreciations do not change the published list.
        $this->appreciate($photo, 3);
        $this->assertSame([[1, $photo->ulid, 2]], $this->ranks());

        $notice = $member->notifications()->sole();
        $this->assertSame('ranking.best_of_month', $notice->data['type']);
        $this->assertSame('Your work is #1 in Best of December 2026', $notice->data['title']);
        $this->assertSame('/best-of/2026-12', $notice->data['link']);

        $this->get('/best-of/2026-12')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('public/best-of-month', false)
            ->where('title', 'Best of December 2026')
            ->where('entries.0.rank', 1)->where('entries.0.appreciations', 2)->where('entries.0.supplier.slug', $supplier->slug));
        $this->get('/best-of/2026-12')->assertSee('Best of December 2026 — foreventsPh', false);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/unpublish')->assertOk()->assertJsonPath('data.status', 'draft');
        $this->assertSame(1, AuditLog::where('action', 'ranking.unpublished')->count());
        $this->get('/best-of/2026-12')->assertNotFound();
        $this->get('/best-of/2026-12/image.png')->assertNotFound();

        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk();
        $this->assertSame(1, $member->notifications()->count());
    }

    public function test_month_that_has_not_ended_or_has_no_work_cannot_be_published(): void
    {
        $this->appreciate($this->publicPhoto($this->publicSupplier()), 1, '2027-01-05 04:00:00');

        $this->actingAs($this->admin)->getJson('/api/v1/admin/monthly-rankings/2027-01')->assertOk()
            ->assertJsonPath('data.month_ended', false)->assertJsonCount(1, 'data.entries');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2027-01/publish')
            ->assertUnprocessable()->assertJsonPath('error.code', 'MONTH_NOT_ENDED');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')
            ->assertUnprocessable()->assertJsonPath('error.code', 'RANKING_EMPTY');
        $this->assertSame(0, MonthlyRanking::whereNotNull('published_at')->count());
    }

    public function test_share_pictures_have_the_right_sizes(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        foreach (range(1, 5) as $i) {
            $photo = $this->publicPhoto($this->publicSupplier());
            $image = imagecreatetruecolor(80, 60);
            ob_start();
            imagepng($image);
            Storage::disk('public')->put($photo->mediaAsset->variants['card']['path'], (string) ob_get_clean());
            $this->appreciate($photo, $i);
        }
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk();

        $wide = $this->get('/best-of/2026-12/image.png')->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertSame([1200, 630], array_slice(getimagesizefromstring($wide->getContent()), 0, 2));
        $square = $this->get('/best-of/2026-12/image.png?size=square&download=1')->assertOk();
        $this->assertSame([1080, 1080], array_slice(getimagesizefromstring($square->getContent()), 0, 2));
        $this->assertStringContainsString('attachment', (string) $square->headers->get('Content-Disposition'));
        $this->assertCount(2, Storage::disk('local')->allFiles('share-cards/best-of/2026-12'));
    }

    public function test_home_links_last_month_once_published(): void
    {
        $this->get('/')->assertInertia(fn (AssertableInertia $page) => $page->where('bestOfMonth', null));
        $this->appreciate($this->publicPhoto($this->publicSupplier()), 1);
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk();

        $this->get('/')->assertInertia(fn (AssertableInertia $page) => $page
            ->where('bestOfMonth', ['month' => '2026-12', 'title' => 'Best of December 2026']));
    }
}
