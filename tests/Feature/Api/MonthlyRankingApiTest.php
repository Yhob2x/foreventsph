<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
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

    /** Appreciations by verified accounts older than 7 days at a UTC time. */
    private function appreciate(PortfolioItem $item, int $count, string $utc = '2026-12-15 04:00:00'): void
    {
        foreach (User::factory()->count($count)->create(['created_at' => '2026-10-01 00:00:00']) as $user) {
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

    public function test_new_or_unverified_accounts_the_own_team_and_left_out_suppliers_do_not_count(): void
    {
        $supplier = $this->publicSupplier();
        $supplier->forceFill(['public_email' => 'Shop@example.test'])->save();
        $photo = $this->publicPhoto($supplier);
        $this->appreciate($photo, 5);
        [$new, $unverified, $member, $page] = DB::table('portfolio_appreciations')->orderBy('id')->limit(4)->pluck('user_id')->all();
        User::whereKey($new)->update(['created_at' => '2026-12-10 04:00:00']); // 5 days old at the time
        User::whereKey($unverified)->update(['email_verified_at' => null]);
        $supplier->members()->attach($member, ['role' => 'staff']);
        User::whereKey($page)->update(['email' => 'shop@example.test']);
        $this->assertSame([[1, $photo->ulid, 1]], $this->ranks());

        $supplier->forceFill(['rankings_excluded_at' => now()])->save();
        $this->assertSame([], $this->ranks());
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

        $why = ['reason' => 'Not the supplier\'s own photo'];
        $member = $this->memberOf($first->supplier);
        $this->actingAs($this->admin)->postJson($url)->assertUnprocessable();
        $this->actingAs($this->admin)->postJson($url, $why)->assertOk()->assertJsonPath('data.excluded.0.id', $first->ulid);
        $this->actingAs($this->admin)->postJson($url, $why)->assertOk();
        $notice = $member->notifications()->sole(); // told once, with the reason
        $this->assertSame('ranking.photo_left_out', $notice->data['type']);
        $this->assertStringContainsString('Reason: Not the supplier\'s own photo', $notice->data['body']);
        $this->assertSame([[1, $second->ulid, 1]], $this->ranks());
        $this->assertSame($why['reason'], AuditLog::where('action', 'ranking.excluded')->sole()->reason);

        $this->actingAs($this->admin)->deleteJson($url)->assertOk()->assertJsonCount(0, 'data.excluded');
        $this->assertSame(1, AuditLog::where('action', 'ranking.restored')->count());
        $this->assertSame(1, $member->notifications()->where('data->type', 'ranking.photo_restored')->count());
        $this->assertSame($first->ulid, $this->ranks()[0][1]);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk();
        $this->actingAs($this->admin)->postJson($url, $why)->assertStatus(409)->assertJsonPath('error.code', 'RANKING_PUBLISHED');
    }

    public function test_publish_freezes_and_notifies_and_unpublish_needs_a_reason_and_hides_the_page(): void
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

        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/unpublish')->assertUnprocessable();
        $this->get('/best-of/2026-12')->assertOk();
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/unpublish', ['reason' => 'Wrong photo on the list'])->assertOk()->assertJsonPath('data.status', 'draft');
        $this->assertSame('Wrong photo on the list', AuditLog::where('action', 'ranking.unpublished')->sole()->reason);
        $this->get('/best-of/2026-12')->assertNotFound();
        $this->get('/best-of/2026-12/image.png')->assertNotFound();

        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk();
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk(); // already published: nobody is told again
        $this->assertSame(2, $member->notifications()->where('data->type', 'ranking.best_of_month')->count());
    }

    public function test_a_corrected_list_tells_every_supplier_it_touches(): void
    {
        [$first, $second] = [$this->publicPhoto($this->publicSupplier()), $this->publicPhoto($this->publicSupplier())];
        $this->appreciate($first, 3);
        $this->appreciate($second, 1);
        $members = [$this->memberOf($first->supplier), $this->memberOf($second->supplier)];
        $base = '/api/v1/admin/monthly-rankings/2026-12';
        $post = fn (string $path, array $data = []) => $this->actingAs($this->admin)->postJson("{$base}/{$path}", $data)->assertOk();
        $new = function (User $member): array {
            $titles = $member->unreadNotifications()->get()->pluck('data.title')->all();
            $member->unreadNotifications()->update(['read_at' => now()]);

            return $titles;
        };

        $post('publish');
        $this->assertSame([['Your work is #1 in Best of December 2026'], ['Your work is #2 in Best of December 2026']], array_map($new, $members));

        $post('unpublish', ['reason' => 'Wrong photo on the list']);
        $this->assertSame('Your work was on this list. You will be told if it is published again. Reason: Wrong photo on the list',
            $members[1]->unreadNotifications()->sole()->data['body']);
        $this->assertSame([['Best of December 2026 was taken down'], ['Best of December 2026 was taken down']], array_map($new, $members));

        $post("items/{$first->ulid}/exclude", ['reason' => 'Not their own photo']);
        $this->assertSame([['A photo was left out of Best of December 2026'], []], array_map($new, $members));

        $post('publish');
        $this->assertSame([['Your work is no longer in Best of December 2026'], ['Your work is #1 in Best of December 2026']], array_map($new, $members));

        // The one that is off the list hears nothing more about it.
        $post('unpublish', ['reason' => 'Checked once more']);
        $post('publish');
        $this->assertSame([], $new($members[0]));
        $this->assertCount(2, $new($members[1]));
    }

    /** A public supplier whose first category is not photography. */
    private function supplierIn(string $slug): Supplier
    {
        $supplier = $this->publicSupplier();
        $supplier->categories()->updateExistingPivot(SupplierCategory::where('slug', 'photography')->firstOrFail()->id, ['sort_order' => 1]);
        $supplier->categories()->attach(SupplierCategory::where('slug', $slug)->firstOrFail()->id, ['is_primary' => false, 'sort_order' => 0]);

        return $supplier;
    }

    private function categoryRanks($response, string $path): array
    {
        return collect($response->json($path))->mapWithKeys(fn ($c) => [$c['slug'] => array_map(fn ($e) => [$e['rank'], $e['id']], $c['entries'])])->all();
    }

    public function test_categories_get_their_own_list_when_three_suppliers_have_appreciated_work(): void
    {
        // Photography fills the whole top 10.
        $photographers = [];
        foreach (range(1, 5) as $i) {
            $supplier = $this->publicSupplier();
            $photographers[$i] = [$this->publicPhoto($supplier), $this->publicPhoto($supplier)];
            $this->appreciate($photographers[$i][0], 10 + $i);
            $this->appreciate($photographers[$i][1], 10);
        }
        $caterers = [];
        foreach ([4, 3, 2, 1] as $i => $count) {
            $caterers[$i] = $this->publicPhoto($this->supplierIn('catering'));
            $this->appreciate($caterers[$i], $count);
        }
        $second = $this->publicPhoto($caterers[0]->supplier); // one place per supplier
        $this->appreciate($second, 3);
        // Two suppliers are too few for a list.
        $this->appreciate($this->publicPhoto($this->supplierIn('venues')), 5);
        $this->appreciate($this->publicPhoto($this->supplierIn('venues')), 5);
        $member = $this->memberOf($caterers[1]->supplier);
        $both = $this->memberOf($photographers[5][0]->supplier);
        $none = $this->memberOf($caterers[3]->supplier);

        $url = '/api/v1/admin/monthly-rankings/2026-12';
        $expected = [
            'photography' => [[1, $photographers[5][0]->ulid], [2, $photographers[4][0]->ulid], [3, $photographers[3][0]->ulid]],
            'catering' => [[1, $caterers[0]->ulid], [2, $caterers[1]->ulid], [3, $caterers[2]->ulid]],
        ];
        $this->assertEquals($expected, $this->categoryRanks($this->actingAs($this->admin)->getJson($url)->assertOk()->assertJsonCount(10, 'data.entries'), 'data.categories'));

        // Published: frozen, and the overall list is still only the top 10.
        $this->actingAs($this->admin)->postJson("{$url}/publish")->assertOk();
        $this->appreciate($caterers[3], 9);
        $this->assertEquals($expected, $this->categoryRanks($this->actingAs($this->admin)->getJson($url)->assertJsonCount(10, 'data.entries'), 'data.categories'));
        $this->get('/best-of/2026-12')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->has('entries', 10)->has('categories', 2)
            ->where('categories', fn ($categories) => collect($categories)->firstWhere('slug', 'catering')['entries'][1]['id'] === $caterers[1]->ulid));

        $this->assertSame('Your work is #2 in Catering, Best of December 2026', $member->notifications()->sole()->data['title']);
        $this->assertSame('Your work is #1 in Best of December 2026', $both->notifications()->sole()->data['title']);
        $this->assertStringContainsString('Also #1 in Photography.', $both->notifications()->sole()->data['body']);
        $this->assertSame(0, $none->notifications()->count());

        // A photo hidden later leaves the list; the others keep their place.
        $caterers[0]->forceFill(['visibility' => 'hidden'])->save();
        $this->assertSame([[2, $caterers[1]->ulid], [3, $caterers[2]->ulid]],
            $this->categoryRanks($this->actingAs($this->admin)->getJson($url), 'data.categories')['catering']);

        // Everyone on any list is told of a take-down, once, and of the next version.
        $member->notifications()->delete();
        $both->notifications()->delete();
        $this->actingAs($this->admin)->postJson("{$url}/unpublish", ['reason' => 'Wrong photo on the list'])->assertOk();
        $this->assertSame('ranking.taken_down', $member->notifications()->sole()->data['type']);
        $this->assertSame('ranking.taken_down', $both->notifications()->sole()->data['type']);
        $member->notifications()->delete();
        $this->actingAs($this->admin)->postJson("{$url}/items/{$caterers[1]->ulid}/exclude", ['reason' => 'Not their own photo'])->assertOk();
        $this->actingAs($this->admin)->postJson("{$url}/publish")->assertOk();
        $this->assertSame(['ranking.photo_left_out', 'ranking.place_lost'], $member->notifications()->get()->pluck('data.type')->sort()->values()->all());
        // The corrected list is counted again, with the late appreciations and without the hidden and the excluded photo.
        $this->assertSame([[1, $caterers[3]->ulid], [2, $second->ulid], [3, $caterers[2]->ulid]],
            $this->categoryRanks($this->actingAs($this->admin)->getJson($url), 'data.categories')['catering']);
    }

    public function test_a_category_on_a_published_list_cannot_be_deleted(): void
    {
        foreach (range(1, 3) as $i) {
            $this->appreciate($this->publicPhoto($this->supplierIn('catering')), $i);
        }
        $this->actingAs($this->admin)->postJson('/api/v1/admin/monthly-rankings/2026-12/publish')->assertOk();
        $catering = SupplierCategory::where('slug', 'catering')->firstOrFail();
        DB::table('supplier_category_assignments')->where('supplier_category_id', $catering->id)->delete();

        $this->actingAs($this->admin)->deleteJson("/api/v1/admin/categories/{$catering->slug}")->assertStatus(409);
        $this->assertModelExists($catering);

        // Deactivated instead: its list is no longer shown.
        $url = '/api/v1/admin/monthly-rankings/2026-12';
        $this->actingAs($this->admin)->getJson($url)->assertJsonCount(1, 'data.categories');
        $catering->update(['is_active' => false]);
        $this->actingAs($this->admin)->getJson($url)->assertJsonCount(0, 'data.categories')->assertJsonCount(3, 'data.entries');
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
