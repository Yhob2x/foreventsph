<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\VerificationStatus;
use App\Models\EventType;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PortfolioFeedApiTest extends TestCase
{
    use RefreshDatabase;

    private Location $city;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([SupplierCategorySeeder::class, EventTypeSeeder::class]);
        $province = new Location;
        $province->forceFill([
            'name' => 'Negros Occidental', 'slug' => 'negros-occidental', 'type' => LocationType::Province,
            'is_active' => true, 'psgc_code' => '9910000000',
        ])->save();
        $this->city = new Location;
        $this->city->forceFill([
            'name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City,
            'is_active' => true, 'psgc_code' => '9920000000', 'parent_id' => $province->id, 'province_id' => $province->id,
        ])->save();
    }

    private function supplier(string $category = 'photography', bool $published = true, array $attributes = []): Supplier
    {
        $factory = Supplier::factory();
        $supplier = ($published ? $factory->published() : $factory)->create($attributes);
        $supplier->categories()->attach(SupplierCategory::where('slug', $category)->firstOrFail()->id, ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach($this->city->id);

        return $supplier;
    }

    private function photo(Supplier $supplier, array $item = [], string $status = 'ready'): PortfolioItem
    {
        $ulid = (string) Str::ulid();
        $variant = fn (string $name, int $w) => ['disk' => 'public', 'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/{$name}.webp", 'width' => $w, 'height' => (int) ($w * 0.75), 'mime_type' => 'image/webp'];
        $asset = MediaAsset::forceCreate([
            'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
            'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => $status === 'ready' ? 'public' : 'private',
            'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => str_repeat('a', 64),
            'variants' => $status === 'ready' ? ['card' => $variant('card', 800), 'large' => $variant('large', 1600)] : null,
            'processing_status' => $status,
        ]);

        return PortfolioItem::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'media_asset_id' => $asset->id,
            'item_type' => 'image', 'caption' => 'Garden wedding', 'alt_text' => 'Couple under trees',
            'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(), 'sort_order' => 0,
        ], $item));
    }

    public function test_feed_lists_only_public_photos_newest_first_with_an_allowlist(): void
    {
        $studio = $this->supplier();
        $older = $this->photo($studio);
        $newer = $this->photo($studio);
        $this->photo($studio, ['visibility' => 'hidden']);
        $this->photo($studio, ['moderation_status' => 'flagged']);
        $this->photo($studio, [], 'processing');
        $this->photo($this->supplier(published: false));

        $response = $this->getJson('/api/v1/portfolio')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $newer->ulid)
            ->assertJsonPath('data.1.id', $older->ulid)
            ->assertJsonPath('data.0.supplier.slug', $studio->slug)
            ->assertJsonPath('data.0.supplier.category.name', 'Photography')
            ->assertJsonPath('data.0.image.width', 800);

        $this->assertSame(['id', 'caption', 'alt_text', 'image', 'appreciations', 'views', 'appreciated', 'album', 'supplier'], array_keys($response->json('data.0')));
        $this->assertSame(['slug', 'name', 'logo_url', 'category'], array_keys($response->json('data.0.supplier')));
        $this->assertStringEndsWith('/card.webp', $response->json('data.0.image.url'));
    }

    public function test_feed_filters_by_category_and_pages_with_a_cursor(): void
    {
        $photographer = $this->supplier('photography');
        $caterer = $this->supplier('catering');
        $this->photo($photographer);
        $this->photo($photographer);
        $this->photo($caterer);

        $this->getJson('/api/v1/portfolio?category=catering')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.supplier.slug', $caterer->slug);

        $first = $this->getJson('/api/v1/portfolio?per_page=2')->assertOk()->assertJsonCount(2, 'data');
        $cursor = $first->json('meta.next_cursor');
        $this->assertNotNull($cursor);
        $this->getJson('/api/v1/portfolio?per_page=2&cursor='.urlencode($cursor))->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('meta.next_cursor', null);

        $this->getJson('/api/v1/portfolio?per_page=100')->assertUnprocessable();
    }

    public function test_suppliers_take_turns_within_a_page_without_losing_photos(): void
    {
        $names = [];
        $add = function (Supplier $supplier, string $name) use (&$names): void {
            $names[$this->photo($supplier)->ulid] = $name;
        };
        [$a, $b, $c] = [$this->supplier(), $this->supplier('catering'), $this->supplier('venues')];
        foreach (['c1', 'b1', 'b2'] as $name) {
            $add($name[0] === 'c' ? $c : $b, $name);
        }
        foreach (['a1', 'a2', 'a3', 'a4'] as $name) {
            $add($a, $name); // One supplier's upload is the newest.
        }
        $feed = fn (string $query = '') => $this->getJson('/api/v1/portfolio?'.$query)->assertOk();
        $order = fn ($response): array => array_map(fn (string $id): string => $names[$id], array_column($response->json('data'), 'id'));

        $this->assertSame(['a4', 'b2', 'c1', 'a3', 'b1', 'a2', 'a1'], $order($feed()));
        $this->assertSame($order($feed()), $order($feed())); // Never random.

        // Pages stay chronological, and no photo is skipped or repeated between them.
        $first = $feed('per_page=5');
        $this->assertSame(['a4', 'b2', 'a3', 'a2', 'a1'], $order($first));
        $this->assertSame(['b1', 'c1'], $order($feed('per_page=5&cursor='.urlencode($first->json('meta.next_cursor')))));

        // An order the visitor chose is left alone.
        $this->assertSame(['a4', 'a3', 'a2', 'a1', 'b2', 'b1', 'c1'], $order($feed('sort=viewed')));
    }

    public function test_feed_excludes_a_supplier(): void
    {
        $a = $this->supplier('photography');
        $b = $this->supplier('photography');
        $this->photo($a);
        $this->photo($b);

        $this->getJson("/api/v1/portfolio?category=photography&exclude_supplier={$a->slug}")->assertOk()
            ->assertJsonPath('data.*.supplier.slug', [$b->slug]);
        $this->getJson('/api/v1/portfolio?category=photography&exclude_supplier=no-such-supplier')->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_for_you_feed_filters_by_several_categories(): void
    {
        $this->photo($this->supplier('photography'));
        $this->photo($this->supplier('catering'));
        $other = $this->supplier('photography');
        $other->categories()->detach();
        $this->photo($other);

        $this->getJson('/api/v1/portfolio?categories=catering,photography')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/portfolio?categories=catering')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_feed_filters_by_supplier_search_words(): void
    {
        $bloom = $this->supplier(attributes: ['name' => 'Bloom Studio']);
        $this->photo($bloom);
        $this->photo($this->supplier('catering', attributes: ['name' => 'Lechon House']));

        $this->getJson('/api/v1/portfolio?q=Bloom')->assertOk()
            ->assertJsonPath('data.*.supplier.slug', [$bloom->slug]);
    }

    public function test_feed_filters_by_location_including_province_towns(): void
    {
        $local = $this->supplier();
        $this->photo($local);
        $elsewhere = $this->supplier();
        $other = new Location;
        $other->forceFill(['name' => 'Cebu City', 'slug' => 'cebu-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '0720000000'])->save();
        $elsewhere->serviceAreas()->sync([$other->id]);
        $this->photo($elsewhere);

        $this->getJson('/api/v1/portfolio?location=kabankalan-city')->assertOk()
            ->assertJsonPath('data.*.supplier.slug', [$local->slug]);
        $this->getJson('/api/v1/portfolio?location=negros-occidental')->assertOk()
            ->assertJsonPath('data.*.supplier.slug', [$local->slug]);
        $this->getJson('/api/v1/portfolio?location=nowhere')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_feed_filters_by_event_price_and_verified(): void
    {
        $match = $this->supplier(attributes: ['min_package_price' => '3500.00', 'verification_status' => VerificationStatus::Verified]);
        $match->eventTypes()->attach(EventType::where('slug', 'wedding')->value('id'));
        $this->photo($match);
        $this->photo($this->supplier(attributes: ['min_package_price' => '8500.00']));
        foreach (Supplier::whereNotNull('min_package_price')->get() as $priced) {
            $priced->packages()->forceCreate(['supplier_id' => $priced->id, 'name' => 'Package', 'price_type' => 'fixed', 'price_from' => $priced->min_package_price, 'is_active' => true]);
        }

        foreach (['event=wedding', 'max_price=5000', 'verified=1'] as $filter) {
            $this->getJson("/api/v1/portfolio?{$filter}")->assertOk()
                ->assertJsonPath('data.*.supplier.slug', [$match->slug]);
        }
    }

    public function test_feed_rejects_a_one_character_search(): void
    {
        $this->getJson('/api/v1/portfolio?q=a')->assertUnprocessable();
    }
}
