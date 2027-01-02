<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Http\Controllers\Api\Supplier\BillingController;
use App\Jobs\ApplyPlanPhotoCaps;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use RuntimeException;
use Tests\TestCase;

/** Audit R11: catalog item photos (service-linked albums) have their own cap; a before/after pair counts as one photo. */
class CatalogPhotoCapApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    private int $sort = 0;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->published()->create();
        $this->supplier->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
    }

    private function url(string $suffix): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.$suffix;
    }

    private function item(?PortfolioAlbum $album = null, string $visibility = 'visible'): PortfolioItem
    {
        return PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'portfolio_album_id' => $album?->id,
            'item_type' => 'image', 'visibility' => $visibility, 'moderation_status' => 'approved',
            'rights_attested_at' => now(), 'sort_order' => $this->sort++,
        ]);
    }

    /** @return list<PortfolioItem> */
    private function items(int $count, ?PortfolioAlbum $album = null): array
    {
        return array_map(fn () => $this->item($album), range(1, $count));
    }

    private function service(): SupplierService
    {
        return SupplierService::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id,
            'supplier_category_id' => SupplierCategory::where('slug', 'photography')->value('id'), 'name' => 'Wedding coverage',
        ]);
    }

    private function album(?SupplierService $service = null, string $layout = 'gallery'): PortfolioAlbum
    {
        return PortfolioAlbum::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'title' => 'Album',
            'visibility' => 'visible', 'supplier_service_id' => $service?->id, 'layout' => $layout,
        ]);
    }

    private function usage(): array
    {
        $limits = $this->actingAs($this->owner)->getJson($this->url('/entitlements'))->assertOk()->json('data.limits');

        return [$limits['portfolio_photos']['used'], $limits['catalog_photos']['used']];
    }

    private function setFreeLimit(string $key, string $value): void
    {
        $free = SubscriptionPlan::where('is_default', true)->value('id');
        SubscriptionLimit::where('subscription_plan_id', $free)->whereRelation('feature', 'feature_key', $key)->update(['value' => $value]);
        ApplyPlanPhotoCaps::dispatchSync($free);
    }

    public function test_catalog_photos_use_their_own_cap(): void
    {
        $catalog = $this->album($this->service());
        $loose = $this->items(12);
        $this->items(9, $catalog);

        $this->assertSame([12, 9], $this->usage());
        $this->getJson($this->url('/entitlements'))
            ->assertJsonPath('data.limits.catalog_photos.max', 10)->assertJsonPath('data.limits.team_members.max', 1);

        // The portfolio is full, but moving a photo into the catalog album uses a catalog slot instead.
        $this->patchJson($this->url('/portfolio/'.$loose[0]->ulid), ['album' => $catalog->ulid])->assertOk();
        $this->assertSame([11, 10], $this->usage());
        $this->patchJson($this->url('/portfolio/'.$loose[1]->ulid), ['album' => $catalog->ulid])
            ->assertUnprocessable()->assertJsonPath('error.details.album.0', 'Your plan allows 10 photos in albums linked to a service.');
        $this->assertNull($loose[1]->fresh()->portfolio_album_id);

        // Showing a hidden catalog photo is checked against the catalog cap too.
        $hidden = $this->item($catalog, 'hidden');
        $this->patchJson($this->url('/portfolio/'.$hidden->ulid), ['visibility' => 'visible'])
            ->assertUnprocessable()->assertJsonPath('error.details.visibility.0', 'Your plan allows 10 photos in albums linked to a service.');
    }

    public function test_a_before_after_pair_counts_as_one_photo(): void
    {
        $pairs = $this->album(layout: 'pairs');
        $this->items(5, $pairs); // 2 pairs + 1 single
        $this->items(9);

        $this->assertSame([12, 0], $this->usage());

        // As a gallery the album would use 5 slots: refused, nothing changes.
        $this->patchJson($this->url('/albums/'.$pairs->ulid), ['layout' => 'gallery'])
            ->assertUnprocessable()->assertJsonPath('error.details.layout.0', 'Your plan allows 12 portfolio photos.');
        $this->assertSame('pairs', $pairs->fresh()->layout->value);

        // Linking a service moves the album to the catalog cap, still counted in pairs.
        $this->patchJson($this->url('/albums/'.$pairs->ulid), ['service' => $this->service()->ulid])->assertOk();
        $this->assertSame([9, 3], $this->usage());
        $this->patchJson($this->url('/albums/'.$pairs->ulid), ['layout' => 'gallery'])->assertOk();
        $this->assertSame([9, 5], $this->usage());
    }

    public function test_downgrade_hides_excess_catalog_photos_and_upgrade_restores_them(): void
    {
        $catalog = $this->album($this->service());
        $pairs = $this->album($this->service(), 'pairs');
        $loose = $this->items(3);
        $gallery = $this->items(3, $catalog);
        $paired = $this->items(4, $pairs);

        $this->setFreeLimit('catalog.max_photos', '3');
        $hidden = PortfolioItem::where('visibility', 'hidden_by_plan')->orderBy('sort_order')->pluck('id')->all();
        // Three slots: the gallery's 3 photos fill them in sort order; both pairs are over.
        $this->assertSame(array_column($paired, 'id'), $hidden);

        $this->setFreeLimit('catalog.max_photos', '4');
        // One more slot keeps the first pair (both photos).
        $this->assertSame([$paired[2]->id, $paired[3]->id], PortfolioItem::where('visibility', 'hidden_by_plan')->orderBy('sort_order')->pluck('id')->all());

        $this->setFreeLimit('catalog.max_photos', '10');
        $this->assertSame(0, PortfolioItem::where('visibility', 'hidden_by_plan')->count());
        $this->assertSame(10, PortfolioItem::whereIn('id', array_column([...$loose, ...$gallery, ...$paired], 'id'))->where('visibility', 'visible')->count());
    }

    public function test_offers_list_catalog_photos_and_team_members(): void
    {
        $free = $this->actingAs($this->owner)->getJson($this->url('/billing'))->assertOk()->json('data.plans.0.limits');
        $this->assertSame(10, $free['catalog_photos']);
        $this->assertSame(1, $free['team_members']);

        // Paid plans are not offered until an admin turns them on; read their offer directly.
        $pro = BillingController::offer(SubscriptionPlan::where('code', 'pro')->with('limits.feature')->sole(), false)['limits'];
        $this->assertSame([60, 5], [$pro['catalog_photos'], $pro['team_members']]);
    }

    public function test_one_business_that_fails_does_not_stop_the_new_limit_for_the_others(): void
    {
        $broken = $this->supplier;
        $this->supplier = Supplier::factory()->published()->create();
        $this->items(3);
        Supplier::retrieved(function (Supplier $supplier) use ($broken): void {
            // The job first reads ids only, then the whole row under a lock.
            throw_if($supplier->id === $broken->id && $supplier->hasAttribute('name'), RuntimeException::class, 'Broken row');
        });
        try {
            $this->setFreeLimit('portfolio.max_photos', '2');
            $this->fail('The job must count as failed.');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('1 business', $e->getMessage());
        }
        $this->assertSame(1, PortfolioItem::where('supplier_id', $this->supplier->id)->where('visibility', 'hidden_by_plan')->count());
    }
}
