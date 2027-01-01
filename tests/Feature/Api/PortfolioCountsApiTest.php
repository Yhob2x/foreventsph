<?php

namespace Tests\Feature\Api;

use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-2.3: real counts on feed photos and supplier cards; display only, never ranking. */
class PortfolioCountsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    public function test_feed_items_carry_counts_logo_and_appreciated_flag(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        PortfolioItem::whereKey($photo->id)->update(['views_count' => 403]);
        $fan = User::factory()->create();
        $this->actingAs($fan)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();

        $this->getJson('/api/v1/portfolio')->assertOk()
            ->assertJsonPath('data.0.appreciations', 1)
            ->assertJsonPath('data.0.views', 403)
            ->assertJsonPath('data.0.appreciated', true)
            ->assertJsonPath('data.0.supplier.logo_url', null);

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/portfolio')->assertOk()->assertJsonPath('data.0.appreciated', false);
    }

    public function test_supplier_cards_carry_real_totals_saves_and_four_newest_preview_photos(): void
    {
        $supplier = $this->publicSupplier();
        $photos = collect(range(1, 6))->map(fn () => $this->publicPhoto($supplier));
        PortfolioItem::whereKey($photos[0]->id)->update(['appreciations_count' => 7, 'views_count' => 100]);
        PortfolioItem::whereKey($photos[1]->id)->update(['appreciations_count' => 3, 'views_count' => 20]);
        $this->publicPhoto($supplier, ['visibility' => 'hidden', 'appreciations_count' => 50, 'views_count' => 500]);
        User::factory()->count(2)->create()->each(fn (User $u) => $u->favoriteSuppliers()->attach($supplier->id));

        $card = $this->getJson('/api/v1/suppliers')->assertOk()->json('data.0');
        $this->assertSame(10, $card['appreciations']);
        $this->assertSame(120, $card['views']);
        $this->assertSame(2, $card['saves']);
        $this->assertCount(4, $card['preview_photos']);
        $this->assertStringContainsString($photos[5]->mediaAsset->ulid, $card['preview_photos'][0]['url']);

        $detail = $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data');
        $this->assertSame([10, 120, 2], [$detail['appreciations'], $detail['views'], $detail['saves']]);
    }

    public function test_card_strip_shows_one_thumbnail_per_album_in_profile_order_then_loose_photos(): void
    {
        $supplier = $this->publicSupplier();
        $album = fn (array $values) => PortfolioAlbum::forceCreate($values + ['ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'title' => 'Event', 'visibility' => 'visible']);
        [$second, $first, $hidden] = [$album(['sort_order' => 2]), $album(['sort_order' => 1]), $album(['sort_order' => 0, 'visibility' => 'hidden'])];
        $in = fn (PortfolioAlbum $a, array $values = []) => $this->publicPhoto($supplier, $values + ['portfolio_album_id' => $a->id]);

        $loose = $this->publicPhoto($supplier);
        $in($second);
        $chosen = $in($second);
        $in($second);
        $second->forceFill(['cover_portfolio_item_id' => $chosen->id])->save();
        // A cover the public may not see: the first public photo stands in.
        $private = $in($first, ['visibility' => 'hidden']);
        $fallback = $in($first, ['sort_order' => 1]);
        $in($first, ['sort_order' => 2]);
        $first->forceFill(['cover_portfolio_item_id' => $private->id])->save();
        $unlisted = $in($hidden);
        $other = $this->publicPhoto($this->publicSupplier());

        $cards = collect($this->getJson('/api/v1/suppliers')->assertOk()->json('data'))->keyBy('slug');
        $shown = fn (string $slug) => array_map(fn ($photo) => explode('/', explode('/portfolio/', $photo['url'])[1])[0], $cards[$slug]['preview_photos']);
        $this->assertSame(collect([$fallback, $chosen, $unlisted, $loose])->map(fn ($p) => $p->mediaAsset->ulid)->all(), $shown($supplier->slug));
        $this->assertSame([$other->mediaAsset->ulid], $shown($other->supplier->slug));
    }

    public function test_profile_portfolio_items_carry_counts_and_appreciated_flag(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $fan = User::factory()->create();
        $this->actingAs($fan)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();

        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()
            ->assertJsonPath('data.portfolio.0.appreciations', 1)
            ->assertJsonPath('data.portfolio.0.appreciated', true);
        $this->app['auth']->forgetGuards();
        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->assertJsonPath('data.portfolio.0.appreciated', false);
    }

    public function test_feed_sorts_by_most_appreciated_or_most_viewed_only_when_asked(): void
    {
        $supplier = $this->publicSupplier();
        $quiet = $this->publicPhoto($supplier, ['appreciations_count' => 1, 'views_count' => 90]);
        $loved = $this->publicPhoto($supplier, ['appreciations_count' => 9, 'views_count' => 10]);
        $newest = $this->publicPhoto($supplier);

        $ids = fn (string $query) => collect($this->getJson('/api/v1/portfolio'.$query)->assertOk()->json('data'))->pluck('id')->all();
        $this->assertSame([$newest->ulid, $loved->ulid, $quiet->ulid], $ids(''));
        $this->assertSame([$loved->ulid, $quiet->ulid, $newest->ulid], $ids('?sort=appreciated'));
        $this->assertSame([$quiet->ulid, $loved->ulid, $newest->ulid], $ids('?sort=viewed'));
        $this->getJson('/api/v1/portfolio?sort=price_low')->assertUnprocessable();
    }

    public function test_sorted_feed_pages_with_the_cursor_without_repeats(): void
    {
        $supplier = $this->publicSupplier();
        foreach ([3, 3, 3, 1, 0] as $count) {
            $this->publicPhoto($supplier, ['appreciations_count' => $count]);
        }

        $first = $this->getJson('/api/v1/portfolio?sort=appreciated&per_page=2')->assertOk();
        $seen = collect($first->json('data'))->pluck('id');
        $cursor = $first->json('meta.next_cursor');
        while ($cursor) {
            $page = $this->getJson('/api/v1/portfolio?sort=appreciated&per_page=2&cursor='.urlencode($cursor))->assertOk();
            $seen = $seen->merge(collect($page->json('data'))->pluck('id'));
            $cursor = $page->json('meta.next_cursor');
        }
        $this->assertCount(5, $seen);
        $this->assertCount(5, $seen->unique());
    }

    public function test_supplier_order_ignores_counts(): void
    {
        $complete = $this->publicSupplier(attributes: ['completeness_score' => 90, 'name' => 'Alpha']);
        $popular = $this->publicSupplier(attributes: ['completeness_score' => 10, 'name' => 'Beta']);
        $this->publicPhoto($complete);
        $this->publicPhoto($popular, ['appreciations_count' => 999, 'views_count' => 99999]);

        $slugs = collect($this->getJson('/api/v1/suppliers')->assertOk()->json('data'))->pluck('slug')->all();
        $this->assertSame([$complete->slug, $popular->slug], $slugs);
    }

    public function test_list_query_count_does_not_grow_with_suppliers(): void
    {
        $count = function (): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson('/api/v1/suppliers')->assertOk();

            return count(DB::getQueryLog());
        };
        foreach (range(1, 2) as $_) {
            $this->publicPhoto($this->publicSupplier());
        }
        $few = $count();
        foreach (range(1, 8) as $_) {
            $this->publicPhoto($this->publicSupplier());
        }
        $this->assertSame($few, $count());
    }
}
