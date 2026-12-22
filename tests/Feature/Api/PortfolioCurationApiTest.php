<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** "Best of foreventsPh" admin picks (WP-2.4). */
class PortfolioCurationApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
    }

    private function url(string $ulid): string
    {
        return "/api/v1/admin/portfolio/{$ulid}/curate";
    }

    public function test_guest_gets_401_and_non_admin_gets_403(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->postJson($this->url($photo->ulid))->assertUnauthorized();
        $this->deleteJson($this->url($photo->ulid))->assertUnauthorized();
        $this->actingAs(User::factory()->create())->postJson($this->url($photo->ulid))->assertForbidden();
        $this->assertNull($photo->fresh()->curated_at);
    }

    public function test_admin_without_required_two_factor_is_blocked(): void
    {
        config(['auth.admin_two_factor_required' => true]);
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->actingAs($this->admin)->postJson($this->url($photo->ulid))
            ->assertForbidden()->assertJsonPath('error.code', 'TWO_FACTOR_SETUP_REQUIRED');
        $this->assertNull($photo->fresh()->curated_at);
    }

    public function test_curate_and_uncurate_are_idempotent_and_audited_once(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->actingAs($this->admin)->postJson($this->url($photo->ulid))->assertOk()->assertJsonPath('data.curated', true);
        $first = $photo->fresh()->curated_at;
        $this->travel(5)->minutes();
        $this->actingAs($this->admin)->postJson($this->url($photo->ulid))->assertOk()->assertJsonPath('data.curated', true);
        $this->assertEquals($first, $photo->fresh()->curated_at);
        $this->assertSame($this->admin->id, $photo->fresh()->curated_by_user_id);

        $log = AuditLog::where('action', 'portfolio.curated')->sole();
        $this->assertSame($photo->id, $log->auditable_id);
        $this->assertSame(['supplier_id' => $photo->supplier_id], $log->changes);

        $this->actingAs($this->admin)->deleteJson($this->url($photo->ulid))->assertOk()->assertJsonPath('data.curated', false);
        $this->actingAs($this->admin)->deleteJson($this->url($photo->ulid))->assertOk()->assertJsonPath('data.curated', false);
        $this->assertNull($photo->fresh()->curated_at);
        $this->assertNull($photo->fresh()->curated_by_user_id);
        $this->assertSame(1, AuditLog::where('action', 'portfolio.uncurated')->count());
    }

    public function test_photo_that_is_not_public_gets_422(): void
    {
        $hidden = $this->publicPhoto($this->publicSupplier(), ['visibility' => 'hidden']);
        $unpublished = $this->publicPhoto($this->publicSupplier(published: false));

        foreach ([$hidden, $unpublished] as $photo) {
            $this->actingAs($this->admin)->postJson($this->url($photo->ulid))
                ->assertUnprocessable()->assertJsonPath('error.code', 'PHOTO_NOT_PUBLIC');
            $this->assertNull($photo->fresh()->curated_at);
        }
        $this->assertSame(0, AuditLog::where('action', 'portfolio.curated')->count());
    }

    public function test_curated_feed_lists_only_picks_newest_pick_first(): void
    {
        $supplier = $this->publicSupplier();
        $a = $this->publicPhoto($supplier);
        $b = $this->publicPhoto($supplier);
        $this->publicPhoto($supplier);
        $this->actingAs($this->admin)->postJson($this->url($b->ulid))->assertOk();
        $this->travel(1)->minutes();
        $this->actingAs($this->admin)->postJson($this->url($a->ulid))->assertOk();

        $response = $this->getJson('/api/v1/portfolio?curated=1')->assertOk();
        $this->assertSame([$a->ulid, $b->ulid], collect($response->json('data'))->pluck('id')->all());
        $this->assertArrayHasKey('srcset', $response->json('data.0.image'));
        $this->assertArrayNotHasKey('curated_at', $response->json('data.0'));

        // Cursor pagination keeps the same order.
        $first = $this->getJson('/api/v1/portfolio?curated=1&per_page=1')->assertOk();
        $this->assertSame($a->ulid, $first->json('data.0.id'));
        $next = $this->getJson('/api/v1/portfolio?curated=1&per_page=1&cursor='.urlencode($first->json('meta.next_cursor')))->assertOk();
        $this->assertSame([$b->ulid], collect($next->json('data'))->pluck('id')->all());
    }

    public function test_pick_of_an_ineligible_supplier_disappears(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $this->actingAs($this->admin)->postJson($this->url($photo->ulid))->assertOk();

        $supplier->forceFill(['status' => SupplierStatus::Suspended])->save();

        $this->assertSame([], $this->getJson('/api/v1/portfolio?curated=1')->assertOk()->json('data'));
    }

    public function test_default_feed_order_ignores_picks(): void
    {
        $supplier = $this->publicSupplier();
        $older = $this->publicPhoto($supplier);
        $newer = $this->publicPhoto($supplier);
        $this->actingAs($this->admin)->postJson($this->url($older->ulid))->assertOk();

        $ids = collect($this->getJson('/api/v1/portfolio')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertSame([$newer->ulid, $older->ulid], $ids);
    }

    public function test_admin_review_detail_marks_public_and_picked_photos(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $this->publicPhoto($supplier, ['visibility' => 'hidden']);
        $this->actingAs($this->admin)->postJson($this->url($photo->ulid))->assertOk();

        $portfolio = collect($this->actingAs($this->admin)->getJson("/api/v1/admin/suppliers/{$supplier->ulid}")->assertOk()->json('data.portfolio'))->keyBy('id');
        $this->assertTrue($portfolio[$photo->ulid]['publicly_visible']);
        $this->assertTrue($portfolio[$photo->ulid]['curated']);
        $this->assertSame([false], $portfolio->except($photo->ulid)->pluck('publicly_visible')->all());
    }
}
