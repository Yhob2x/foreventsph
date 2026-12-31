<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\VerificationStatus;
use App\Models\EventType;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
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

        $this->assertSame(['id', 'caption', 'alt_text', 'image', 'appreciations', 'views', 'photos', 'appreciated', 'album', 'collaborators', 'supplier'], array_keys($response->json('data.0')));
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

    public function test_suppliers_take_turns_across_pages_without_losing_photos(): void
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

        // The turns go on over the next page, and no photo is skipped or repeated between them.
        $first = $feed('per_page=5');
        $this->assertSame(['a4', 'b2', 'c1', 'a3', 'b1'], $order($first));
        $this->assertSame(['a2', 'a1'], $order($feed('per_page=5&cursor='.urlencode($first->json('meta.next_cursor')))));

    }

    public function test_the_popularity_orders_take_turns_too(): void
    {
        [$a, $b, $c] = [$this->supplier(), $this->supplier('catering'), $this->supplier('venues')];
        $names = [];
        // Name, supplier, count. C has the newest photo.
        foreach ([['a90', $a, 90], ['a80', $a, 80], ['a70', $a, 70], ['b20', $b, 20], ['b30', $b, 30], ['a0', $a, 0], ['c0', $c, 0]] as [$name, $supplier, $count]) {
            $photo = $this->photo($supplier);
            $photo->forceFill(['appreciations_count' => $count, 'views_count' => $count])->save();
            $names[$photo->ulid] = $name;
        }
        $feed = fn (string $query) => $this->getJson('/api/v1/portfolio?'.$query)->assertOk();
        $order = fn ($response): array => array_map(fn (string $id): string => $names[$id], array_column($response->json('data'), 'id'));

        foreach (['appreciated', 'viewed'] as $sort) {
            // Everyone's best photo first, then everyone's second best. Photos without a count come after all others.
            $expected = ['a90', 'b30', 'a80', 'b20', 'a70', 'c0', 'a0'];
            $this->assertSame($expected, $order($feed("sort={$sort}")));

            $paged = [];
            $cursor = null;
            do {
                $page = $feed("sort={$sort}&per_page=2".($cursor ? '&cursor='.urlencode($cursor) : ''));
                $paged = [...$paged, ...$order($page)];
                $cursor = $page->json('meta.next_cursor');
            } while ($cursor);
            $this->assertSame($expected, $paged);
        }
    }

    public function test_a_supplier_does_not_follow_itself_when_a_new_turn_starts(): void
    {
        [$a, $b, $c] = [$this->supplier(), $this->supplier('catering'), $this->supplier('venues')];
        // C has the oldest newest photo and the newest second photo.
        foreach ([$a, $b, $c, $c, $a, $b] as $supplier) {
            $this->photo($supplier);
        }

        $this->getJson('/api/v1/portfolio')->assertOk()
            ->assertJsonPath('data.*.supplier.slug', [$b->slug, $a->slug, $c->slug, $b->slug, $a->slug, $c->slug]);
    }

    public function test_a_cursor_from_another_order_is_refused(): void
    {
        $studio = $this->supplier();
        $this->photo($studio);
        $this->photo($studio);
        foreach (['newest', 'appreciated', 'viewed'] as $from) {
            $cursor = $this->getJson("/api/v1/portfolio?per_page=1&sort={$from}")->assertOk()->json('meta.next_cursor');
            foreach (array_diff(['newest', 'appreciated', 'viewed'], [$from]) as $to) {
                $this->getJson("/api/v1/portfolio?per_page=1&sort={$to}&cursor=".urlencode($cursor))->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['cursor']]]);
            }
        }
    }

    public function test_every_category_reaches_the_first_page_after_bulk_uploads(): void
    {
        // One supplier per category, each uploading 6 photos in one go: newest first would show 4 of them on page 1.
        $slugs = SupplierCategory::where('is_active', true)->orderBy('id')->pluck('slug');
        $this->assertGreaterThan(10, $slugs->count());
        foreach ($slugs as $slug) {
            $supplier = $this->supplier($slug);
            foreach (range(1, 6) as $ignored) {
                $this->photo($supplier);
            }
        }

        $seen = [];
        $cursor = null;
        do {
            $page = $this->getJson('/api/v1/portfolio?per_page=24'.($cursor ? '&cursor='.urlencode($cursor) : ''))->assertOk();
            array_push($seen, ...$page->json('data'));
            $cursor = $page->json('meta.next_cursor');
        } while ($cursor);

        $this->assertCount($slugs->count() * 6, $seen);
        $this->assertCount(count($seen), array_unique(array_column($seen, 'id')));
        $first = array_slice($seen, 0, $slugs->count());
        $this->assertEqualsCanonicalizing($slugs->all(), array_map(fn (array $photo): string => $photo['supplier']['category']['slug'], $first));
        foreach (range(1, count($seen) - 1) as $i) {
            $this->assertNotSame($seen[$i - 1]['supplier']['slug'], $seen[$i]['supplier']['slug'], "Photos {$i} and the one before are from one supplier");
        }
    }

    public function test_categories_carry_the_photo_their_feed_shows_first(): void
    {
        $thumbnail = fn (string $slug) => collect($this->getJson('/api/v1/categories')->assertOk()->json('data'))->firstWhere('slug', $slug)['thumbnail_url'];
        $feedFirst = fn (string $slug) => $this->getJson("/api/v1/portfolio?category={$slug}")->assertOk()->json('data.0.image.url');

        $studio = $this->supplier();
        $this->photo($studio);
        $this->photo($this->supplier());
        $this->photo($studio, ['visibility' => 'hidden']);
        $this->photo($studio, ['moderation_status' => 'flagged']);
        $this->photo($studio, [], 'processing');
        $this->photo($this->supplier(published: false));
        $this->photo($this->supplier('catering'), ['visibility' => 'hidden']);

        $this->assertNotNull($thumbnail('photography'));
        $this->assertSame($feedFirst('photography'), $thumbnail('photography'));
        $this->assertNull($thumbnail('catering'));

        // The small version when there is one.
        $asset = $this->photo($studio)->mediaAsset;
        $asset->variants = [...$asset->variants, 'thumb' => [...$asset->variants['card'], 'path' => str_replace('card', 'thumb', $asset->variants['card']['path'])]];
        $asset->save();
        $this->travel(6)->minutes(); // which photo is remembered for five minutes
        $this->assertSame(str_replace('card', 'thumb', $feedFirst('photography')), $thumbnail('photography'));

        // The category page does not need it.
        $this->assertArrayNotHasKey('thumbnail_url', $this->getJson('/api/v1/categories/photography')->assertOk()->json('data'));
    }

    public function test_categories_of_one_business_show_different_photos(): void
    {
        $thumbnails = fn (): array => collect($this->getJson('/api/v1/categories')->assertOk()->json('data'))->pluck('thumbnail_url')->filter()->values()->all();
        $studio = $this->supplier();
        $studio->categories()->attach(SupplierCategory::whereIn('slug', ['videography', 'catering'])->pluck('id'));
        $wedding = $this->photo($studio);
        $this->assertCount(1, array_unique($thumbnails())); // one photo: better shared than no picture

        $team = [$this->photo($studio), $this->photo($studio)];
        $this->album($studio, $team);
        $this->travel(6)->minutes();
        $this->assertCount(3, $thumbnails());
        $this->assertCount(3, array_unique($thumbnails()));

        // Photos of one album look alike, so another work goes before a second photo of the album.
        $studio->categories()->detach(SupplierCategory::where('slug', 'catering')->value('id'));
        $this->travel(6)->minutes();
        $url = fn (PortfolioItem $photo): string => $photo->mediaAsset->publicVariants()['card']['url'];
        $this->assertEqualsCanonicalizing([$url($wedding), $url($team[1])], $thumbnails());
    }

    public function test_category_photos_take_the_same_number_of_queries_for_any_number_of_categories(): void
    {
        $count = function (): int {
            DB::enableQueryLog();
            DB::flushQueryLog();
            $this->getJson('/api/v1/categories')->assertOk();

            return count(DB::getQueryLog());
        };
        $this->photo($this->supplier('photography'));
        $count(); // warm caches
        $one = $count();
        $this->photo($this->supplier('catering'));
        $this->photo($this->supplier('venues'));
        $this->travel(6)->minutes();
        $count(); // the remembered photos are renewed
        $this->assertSame($one, $count());
    }

    public function test_a_remembered_category_photo_is_gone_once_its_supplier_is_suspended(): void
    {
        $studio = $this->supplier();
        $this->photo($studio);
        $thumbnail = fn () => collect($this->getJson('/api/v1/categories')->assertOk()->json('data'))->firstWhere('slug', 'photography')['thumbnail_url'];
        $this->assertNotNull($thumbnail());

        $studio->forceFill(['status' => 'suspended'])->save();
        $this->assertNull($thumbnail());
    }

    private function album(Supplier $supplier, array $photos, array $attributes = []): PortfolioAlbum
    {
        $album = $supplier->portfolioAlbums()->make()->forceFill(['title' => 'Team shoot', 'visibility' => 'visible', ...$attributes]);
        $album->save();
        PortfolioItem::whereKey(array_column($photos, 'id'))->update(['portfolio_album_id' => $album->id]);

        return $album;
    }

    public function test_an_album_is_one_card_with_its_cover_and_all_its_counts(): void
    {
        $studio = $this->supplier();
        [$first, $cover, $hidden] = [
            $this->photo($studio, ['sort_order' => 1, 'views_count' => 2, 'appreciations_count' => 1]),
            $this->photo($studio, ['sort_order' => 2, 'views_count' => 3]),
            $this->photo($studio, ['sort_order' => 0, 'views_count' => 50, 'visibility' => 'hidden']),
        ];
        $album = $this->album($studio, [$first, $cover, $hidden], ['cover_portfolio_item_id' => $cover->id]);
        $loose = $this->photo($studio);

        $this->getJson('/api/v1/portfolio')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $loose->ulid)->assertJsonPath('data.0.photos', 1)->assertJsonPath('data.0.album', null)
            ->assertJsonPath('data.1.id', $cover->ulid)->assertJsonPath('data.1.photos', 2)
            ->assertJsonPath('data.1.album', ['id' => $album->ulid, 'title' => 'Team shoot'])
            ->assertJsonPath('data.1.views', 5)->assertJsonPath('data.1.appreciations', 1);

        // The chosen cover is not public any more: the first public photo in the supplier's order stands in.
        $cover->update(['visibility' => 'hidden']);
        $this->getJson('/api/v1/portfolio')->assertJsonCount(2, 'data')->assertJsonPath('data.1.id', $first->ulid)->assertJsonPath('data.1.photos', 1);

        // Nobody may see a hidden or deleted album, so its photos stand alone.
        $cover->update(['visibility' => 'visible']);
        $album->forceFill(['visibility' => 'hidden'])->save();
        $this->getJson('/api/v1/portfolio')->assertJsonCount(3, 'data')->assertJsonPath('data.1.album', null)->assertJsonPath('data.1.photos', 1);
        $album->forceFill(['visibility' => 'visible'])->save();
        $album->delete();
        $this->getJson('/api/v1/portfolio')->assertJsonCount(3, 'data')->assertJsonPath('data.1.album', null);
    }

    public function test_an_album_takes_one_turn_and_is_ordered_by_its_total(): void
    {
        $studio = $this->supplier();
        $other = $this->supplier();
        $album = [$this->photo($studio, ['views_count' => 4]), $this->photo($studio, ['views_count' => 4])];
        $this->album($studio, $album);
        $single = $this->photo($studio, ['views_count' => 5]);
        $others = [$this->photo($other, ['views_count' => 6]), $this->photo($other)];

        // 8 views together: before the single photo with 5 and before the other business with 6.
        $ids = [];
        $cursor = null;
        do {
            $page = $this->getJson('/api/v1/portfolio?sort=viewed&per_page=1'.($cursor ? '&cursor='.$cursor : ''))->assertOk();
            $ids[] = $page->json('data.0.id');
            $cursor = $page->json('meta.next_cursor');
        } while ($cursor);
        $this->assertSame([$album[0]->ulid, $others[0]->ulid, $single->ulid, $others[1]->ulid], $ids);

        // Newest: an album is as new as its newest photo.
        PortfolioItem::whereKey($this->photo($studio)->id)->update(['portfolio_album_id' => $album[0]->fresh()->portfolio_album_id]);
        $this->getJson('/api/v1/portfolio')->assertJsonPath('data.0.id', $album[0]->ulid)->assertJsonPath('data.0.photos', 3)->assertJsonCount(4, 'data');
    }

    public function test_an_admin_pick_from_an_album_stays_a_single_photo(): void
    {
        $studio = $this->supplier();
        $photos = [$this->photo($studio), $this->photo($studio, ['curated_at' => now(), 'views_count' => 3])];
        $this->album($studio, $photos);

        $this->getJson('/api/v1/portfolio?curated=1')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $photos[1]->ulid)->assertJsonPath('data.0.photos', 1)->assertJsonPath('data.0.views', 3);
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
