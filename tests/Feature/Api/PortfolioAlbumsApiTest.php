<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Models\AuditLog;
use App\Models\EventType;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Models\User;
use App\Support\Media\VideoLink;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** WP-2.10: event albums, video links, the photo-level event filter and the Free cap of 12. */
class PortfolioAlbumsApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class, EventTypeSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $city = new Location;
        $city->forceFill([
            'name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City,
            'is_active' => true, 'psgc_code' => '9920000000',
        ])->save();

        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = $this->business($this->owner);
    }

    private function business(User $owner): Supplier
    {
        $supplier = Supplier::factory()->published()->create();
        $supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach(Location::where('slug', 'kabankalan-city')->value('id'));

        return $supplier;
    }

    private function url(string $suffix = '', ?Supplier $supplier = null): string
    {
        return '/api/v1/supplier/businesses/'.($supplier ?? $this->supplier)->ulid.$suffix;
    }

    private function photo(Supplier $supplier, array $item = []): PortfolioItem
    {
        $ulid = (string) Str::ulid();
        $variant = fn (string $name, int $w) => ['disk' => 'public', 'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/{$name}.webp", 'width' => $w, 'height' => (int) ($w * 0.75), 'mime_type' => 'image/webp'];
        $asset = MediaAsset::forceCreate([
            'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
            'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => 'public',
            'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => str_repeat('a', 64),
            'variants' => ['card' => $variant('card', 800), 'large' => $variant('large', 1600)], 'processing_status' => 'ready',
        ]);

        return PortfolioItem::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'media_asset_id' => $asset->id,
            'item_type' => 'image', 'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(),
        ], $item));
    }

    private function album(Supplier $supplier, array $attributes = []): PortfolioAlbum
    {
        return PortfolioAlbum::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'title' => 'Santos wedding', 'visibility' => 'visible',
        ], $attributes));
    }

    public function test_owner_creates_updates_reorders_and_lists_albums(): void
    {
        $service = SupplierService::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id,
            'supplier_category_id' => SupplierCategory::where('slug', 'photography')->value('id'), 'name' => 'Wedding coverage',
        ]);

        $first = $this->actingAs($this->owner)->postJson($this->url('/albums'), [
            'title' => 'Santos wedding', 'description' => 'Garden ceremony', 'event_type' => 'wedding', 'location' => 'kabankalan-city',
            'event_month' => '2026-11', 'category' => 'photography', 'service' => $service->ulid,
        ])->assertCreated()
            ->assertJsonPath('data.event_type', 'wedding')->assertJsonPath('data.location', 'kabankalan-city')
            ->assertJsonPath('data.event_month', '2026-11')->assertJsonPath('data.category', 'photography')
            ->assertJsonPath('data.service', $service->ulid)->assertJsonPath('data.layout', 'gallery')
            ->assertJsonPath('data.visibility', 'visible')->assertJsonPath('data.items_count', 0)
            ->json('data.id');
        $this->assertSame(
            ['id', 'title', 'description', 'event_type', 'location', 'event_month', 'category', 'service', 'cover', 'layout', 'tags', 'visibility', 'sort_order', 'items_count'],
            array_keys($this->getJson($this->url('/albums'))->assertOk()->json('data.0')),
        );
        $second = $this->postJson($this->url('/albums'), ['title' => 'Reyes debut'])->assertCreated()->json('data.id');

        $photo = $this->photo($this->supplier);
        $this->patchJson($this->url('/portfolio/'.$photo->ulid), ['album' => $first])->assertOk()->assertJsonPath('data.album', $first);
        $this->patchJson($this->url('/albums/'.$first), ['cover' => $photo->ulid, 'event_type' => null, 'visibility' => 'hidden'])
            ->assertOk()->assertJsonPath('data.cover', $photo->ulid)->assertJsonPath('data.event_type', null)->assertJsonPath('data.items_count', 1);

        $this->patchJson($this->url('/albums/reorder'), ['albums' => [$second, $first]])->assertNoContent();
        $this->getJson($this->url('/albums'))->assertJsonPath('data.0.id', $second)->assertJsonPath('data.1.id', $first);
        $this->patchJson($this->url('/albums/reorder'), ['albums' => [$second]])->assertUnprocessable();

        $this->assertTrue(AuditLog::where('action', 'supplier.portfolio.album.created')->exists());
        $this->assertTrue(AuditLog::where('action', 'supplier.portfolio.album.updated')->exists());
    }

    public function test_album_fields_are_validated(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('/albums'), [
            'title' => str_repeat('a', 151), 'event_type' => 'not-real', 'location' => 'manila', 'event_month' => '2026-13',
            'category' => 'catering', 'layout' => 'mosaic',
        ])->assertUnprocessable()->assertJsonValidationErrors(['title', 'event_type', 'location', 'event_month', 'category', 'layout'], 'error.details');
        $this->postJson($this->url('/albums'), [])->assertUnprocessable()->assertJsonValidationErrors(['title'], 'error.details');
    }

    public function test_non_members_get_404_and_cross_supplier_ids_are_rejected(): void
    {
        $otherOwner = User::factory()->create();
        $otherOwner->assignRole('supplier');
        $other = $this->business($otherOwner);
        $theirAlbum = $this->album($other);
        $theirPhoto = $this->photo($other);
        $theirService = SupplierService::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $other->id,
            'supplier_category_id' => SupplierCategory::where('slug', 'photography')->value('id'), 'name' => 'Their coverage',
        ]);
        $mine = $this->album($this->supplier);
        $myPhoto = $this->photo($this->supplier);

        $this->actingAs($this->owner);
        $this->getJson($this->url('/albums', $other))->assertNotFound();
        $this->postJson($this->url('/albums', $other), ['title' => 'x'])->assertNotFound();
        $this->postJson($this->url('/albums', $other), [])->assertNotFound();
        $this->patchJson($this->url('/albums/'.$theirAlbum->ulid, $other), ['title' => 'x'])->assertNotFound();
        $this->deleteJson($this->url('/albums/'.$theirAlbum->ulid, $other))->assertNotFound();
        // Their album through my business is unknown here.
        $this->patchJson($this->url('/albums/'.$theirAlbum->ulid), ['title' => 'x'])->assertNotFound();

        $this->patchJson($this->url('/portfolio/'.$myPhoto->ulid), ['album' => $theirAlbum->ulid])
            ->assertUnprocessable()->assertJsonValidationErrors(['album'], 'error.details');
        $this->patchJson($this->url('/albums/'.$mine->ulid), ['cover' => $theirPhoto->ulid])
            ->assertUnprocessable()->assertJsonValidationErrors(['cover'], 'error.details');
        // A photo of mine that is not in this album cannot be its cover either.
        $this->patchJson($this->url('/albums/'.$mine->ulid), ['cover' => $myPhoto->ulid])->assertUnprocessable();
        $this->patchJson($this->url('/albums/'.$mine->ulid), ['service' => $theirService->ulid])
            ->assertUnprocessable()->assertJsonValidationErrors(['service'], 'error.details');
        $this->patchJson($this->url('/albums/'.$mine->ulid), ['category' => 'videography'])
            ->assertUnprocessable()->assertJsonValidationErrors(['category'], 'error.details');
        $this->assertNull($myPhoto->fresh()->portfolio_album_id);
    }

    public function test_deleting_an_album_keeps_its_photos_as_loose_items(): void
    {
        $album = $this->album($this->supplier);
        $photo = $this->photo($this->supplier, ['portfolio_album_id' => $album->id]);
        $album->forceFill(['cover_portfolio_item_id' => $photo->id])->save();

        $this->actingAs($this->owner)->deleteJson($this->url('/albums/'.$album->ulid))->assertNoContent();

        $this->assertSoftDeleted('portfolio_albums', ['id' => $album->id, 'cover_portfolio_item_id' => null]);
        $this->assertNull($photo->fresh()->portfolio_album_id);
        $this->assertNotNull($photo->fresh()->ulid);
        $this->getJson($this->url('/albums'))->assertJsonCount(0, 'data');
        $this->assertTrue(AuditLog::where('action', 'supplier.portfolio.album.deleted')->exists());
    }

    public function test_deleting_or_moving_the_cover_photo_clears_the_cover(): void
    {
        $album = $this->album($this->supplier);
        $cover = $this->photo($this->supplier, ['portfolio_album_id' => $album->id]);
        $album->forceFill(['cover_portfolio_item_id' => $cover->id])->save();

        $this->actingAs($this->owner)->patchJson($this->url('/portfolio/'.$cover->ulid), ['album' => null])->assertOk()->assertJsonPath('data.album', null);
        $this->assertNull($album->fresh()->cover_portfolio_item_id);

        $next = $this->photo($this->supplier, ['portfolio_album_id' => $album->id]);
        $album->forceFill(['cover_portfolio_item_id' => $next->id])->save();
        $this->deleteJson($this->url('/portfolio/'.$next->ulid))->assertNoContent();
        $this->assertNull($album->fresh()->cover_portfolio_item_id);
    }

    public function test_public_profile_lists_visible_albums_with_public_items_only(): void
    {
        $wedding = $this->album($this->supplier, [
            'title' => 'Santos wedding', 'event_type_id' => EventType::where('slug', 'wedding')->value('id'),
            'location_id' => Location::where('slug', 'kabankalan-city')->value('id'), 'event_month' => '2026-11-01',
            'supplier_category_id' => SupplierCategory::where('slug', 'photography')->value('id'), 'sort_order' => 1,
        ]);
        $a = $this->photo($this->supplier, ['portfolio_album_id' => $wedding->id, 'sort_order' => 1]);
        $b = $this->photo($this->supplier, ['portfolio_album_id' => $wedding->id, 'sort_order' => 2]);
        $wedding->forceFill(['cover_portfolio_item_id' => $b->id])->save();
        $hidden = $this->album($this->supplier, ['title' => 'Hidden album', 'visibility' => 'hidden']);
        $this->photo($this->supplier, ['portfolio_album_id' => $hidden->id]);
        $empty = $this->album($this->supplier, ['title' => 'Only hidden photos']);
        $this->photo($this->supplier, ['portfolio_album_id' => $empty->id, 'visibility' => 'hidden']);
        $loose = $this->photo($this->supplier, ['sort_order' => 5]);

        $data = $this->getJson('/api/v1/suppliers/'.$this->supplier->slug)->assertOk()->json('data');

        $this->assertCount(1, $data['albums']);
        $album = $data['albums'][0];
        $this->assertSame(['id', 'title', 'description', 'event_type', 'location', 'event_month', 'category', 'cover', 'layout', 'items', 'count', 'tags', 'collaborators'], array_keys($album));
        $this->assertSame($wedding->ulid, $album['id']);
        $this->assertSame(['slug' => 'wedding', 'name' => EventType::where('slug', 'wedding')->value('name')], $album['event_type']);
        $this->assertSame('City of Kabankalan', $album['location']);
        $this->assertSame('2026-11', $album['event_month']);
        $this->assertSame([$a->ulid, $b->ulid], $album['items']);
        $this->assertSame(2, $album['count']);
        $this->assertStringContainsString($b->mediaAsset->ulid, $album['cover']['url']);

        $items = collect($data['portfolio'])->keyBy('id');
        $this->assertSame(['id' => $wedding->ulid, 'title' => 'Santos wedding'], $items[$a->ulid]['album']);
        $this->assertNull($items[$loose->ulid]['album']);
        // Photos of a hidden album still show, as loose work.
        $this->assertCount(4, $data['portfolio']);
        $json = json_encode($data);
        foreach (['"supplier_id"', '"portfolio_album_id"', '"cover_portfolio_item_id"', '"media_asset_id"', '"external_video_url"'] as $private) {
            $this->assertStringNotContainsString($private, $json);
        }
    }

    public function test_feed_event_filter_is_per_photo_with_supplier_fallback(): void
    {
        $weddingId = EventType::where('slug', 'wedding')->value('id');
        $debutId = EventType::where('slug', 'debut')->value('id');
        $this->supplier->eventTypes()->attach([$weddingId, $debutId]);
        $weddingAlbum = $this->album($this->supplier, ['event_type_id' => $weddingId]);
        $untagged = $this->album($this->supplier, ['title' => 'Untagged']);
        $hiddenDebut = $this->album($this->supplier, ['title' => 'Hidden', 'event_type_id' => $debutId, 'visibility' => 'hidden']);
        $inWedding = $this->photo($this->supplier, ['portfolio_album_id' => $weddingAlbum->id]);
        $inUntagged = $this->photo($this->supplier, ['portfolio_album_id' => $untagged->id]);
        $inHidden = $this->photo($this->supplier, ['portfolio_album_id' => $hiddenDebut->id]);
        $loose = $this->photo($this->supplier);

        $ids = fn (string $event) => collect($this->getJson('/api/v1/portfolio?event='.$event)->assertOk()->json('data'))->pluck('id')->sort()->values()->all();

        $this->assertSame(collect([$inWedding, $inUntagged, $inHidden, $loose])->pluck('ulid')->sort()->values()->all(), $ids('wedding'));
        // The wedding album's photo is not a debut photo, even though the supplier also does debuts.
        $this->assertSame(collect([$inUntagged, $inHidden, $loose])->pluck('ulid')->sort()->values()->all(), $ids('debut'));
        $this->assertSame([], $ids('corporate'));

        $feed = collect($this->getJson('/api/v1/portfolio')->json('data'))->keyBy('id');
        $this->assertSame(['title' => 'Santos wedding'], $feed[$inWedding->ulid]['album']);
        $this->assertNull($feed[$inHidden->ulid]['album']);
        $this->assertNull($feed[$loose->ulid]['album']);
    }

    public function test_video_link_allowlist_normalizes_known_hosts_and_rejects_others(): void
    {
        $accepted = [
            'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s' => ['youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
            'https://youtu.be/dQw4w9WgXcQ' => ['youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
            'https://m.youtube.com/shorts/dQw4w9WgXcQ' => ['youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
            'https://vimeo.com/76979871' => ['vimeo', 'https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
            'https://vimeo.com/76979871/abcdef1234' => ['vimeo', 'https://vimeo.com/76979871/abcdef1234', 'https://player.vimeo.com/video/76979871?h=abcdef1234'],
            'https://player.vimeo.com/video/76979871?h=abcdef1234' => ['vimeo', 'https://vimeo.com/76979871/abcdef1234', 'https://player.vimeo.com/video/76979871?h=abcdef1234'],
            'https://www.youtube.com/live/dQw4w9WgXcQ?feature=share' => ['youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
            'https://player.vimeo.com/video/76979871' => ['vimeo', 'https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
            'https://www.facebook.com/somepage/videos/1234567890/' => ['facebook', 'https://www.facebook.com/watch/?v=1234567890', null],
            'https://www.facebook.com/watch/?v=1234567890' => ['facebook', 'https://www.facebook.com/watch/?v=1234567890', null],
            'https://fb.watch/abcDEF12/' => ['facebook', 'https://fb.watch/abcDEF12/', null],
        ];
        foreach ($accepted as $input => [$provider, $url, $embed]) {
            $parsed = VideoLink::parse($input);
            $this->assertNotNull($parsed, $input);
            $this->assertSame($provider, $parsed['provider'], $input);
            $this->assertSame($url, $parsed['url'], $input);
            if ($embed !== null) {
                $this->assertSame($embed, $parsed['embed_url'], $input);
            } else {
                $this->assertStringStartsWith('https://www.facebook.com/plugins/video.php?href=', $parsed['embed_url']);
            }
        }
        foreach ([
            'https://www.youtube.com/watch?v=short', 'https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
            'javascript:alert(1)', 'ftp://vimeo.com/76979871', 'https://vimeo.com/channels/staff', 'https://www.facebook.com/somepage',
            'https://www.tiktok.com/@a/video/1', '',
        ] as $rejected) {
            $this->assertNull(VideoLink::parse($rejected), $rejected);
        }

        $this->actingAs($this->owner)->postJson($this->url('/portfolio/videos'), ['url' => 'https://www.tiktok.com/@a/video/1', 'rights_attested' => '1'])
            ->assertUnprocessable()->assertJsonPath('error.details.url.0', 'Paste a YouTube, Vimeo or Facebook video link.');
        $this->postJson($this->url('/portfolio/videos'), ['url' => 'https://youtu.be/dQw4w9WgXcQ'])
            ->assertUnprocessable()->assertJsonValidationErrors(['rights_attested'], 'error.details');

        $this->postJson($this->url('/portfolio/videos'), ['url' => 'https://youtu.be/dQw4w9WgXcQ', 'caption' => 'Same-day edit', 'rights_attested' => '1'])
            ->assertCreated()->assertJsonPath('data.type', 'video_link')->assertJsonPath('data.video.provider', 'youtube')
            ->assertJsonPath('data.video.embed_url', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
            ->assertJsonPath('data.processing_status', null);
        $this->assertDatabaseHas('portfolio_items', [
            'supplier_id' => $this->supplier->id, 'item_type' => 'video_link', 'media_asset_id' => null,
            'external_video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        ]);
    }

    public function test_video_links_count_toward_the_portfolio_cap(): void
    {
        for ($i = 0; $i < 11; $i++) {
            $this->photo($this->supplier);
        }
        $payload = ['url' => 'https://vimeo.com/76979871', 'rights_attested' => '1'];
        $this->actingAs($this->owner)->postJson($this->url('/portfolio/videos'), $payload)->assertCreated();
        $this->postJson($this->url('/portfolio/videos'), $payload)
            ->assertUnprocessable()->assertJsonPath('error.details.url.0', 'Your plan allows 12 portfolio items, and videos count too.');
        $this->getJson($this->url('/entitlements'))->assertJsonPath('data.limits.portfolio_photos.used', 12);
    }

    public function test_videos_show_on_the_profile_but_not_in_the_photo_feed(): void
    {
        $photo = $this->photo($this->supplier);
        $this->actingAs($this->owner)->postJson($this->url('/portfolio/videos'), ['url' => 'https://youtu.be/dQw4w9WgXcQ', 'rights_attested' => '1'])->assertCreated();
        $video = PortfolioItem::where('item_type', 'video_link')->sole();

        $feed = $this->getJson('/api/v1/portfolio')->assertOk()->json('data');
        $this->assertSame([$photo->ulid], array_column($feed, 'id'));

        $data = $this->getJson('/api/v1/suppliers/'.$this->supplier->slug)->assertOk()->json('data');
        $item = collect($data['portfolio'])->firstWhere('id', $video->ulid);
        $this->assertSame('video_link', $item['type']);
        $this->assertSame(['provider' => 'youtube', 'embed_url' => 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'], $item['video']);
        $this->assertNull($item['image_url']);
        $this->assertStringNotContainsString('ytimg', json_encode($data));
        // Card preview strips stay photo-only.
        $card = collect($this->getJson('/api/v1/suppliers')->json('data'))->firstWhere('slug', $this->supplier->slug);
        $this->assertCount(1, $card['preview_photos']);
        // Video items can be viewed (counted) like photos.
        $this->postJson('/api/v1/portfolio/'.$video->ulid.'/views')->assertSuccessful();
    }

    public function test_cap_migration_only_changes_the_untouched_seed_value(): void
    {
        $migration = require database_path('migrations/2026_12_22_150001_raise_free_plan_portfolio_photos_to_twelve.php');
        $limit = fn () => DB::table('subscription_limits')
            ->where('subscription_feature_id', DB::table('subscription_features')->where('feature_key', 'portfolio.max_photos')->value('id'))
            ->value('value');
        $set = fn (string $value) => DB::table('subscription_limits')
            ->where('subscription_feature_id', DB::table('subscription_features')->where('feature_key', 'portfolio.max_photos')->value('id'))
            ->update(['value' => $value]);

        $this->assertSame('12', $limit()); // the seeder already uses the new value
        $set('6');
        $migration->up();
        $this->assertSame('12', $limit());
        $migration->down();
        $this->assertSame('6', $limit());

        $set('9'); // an admin's own value is kept both ways
        $migration->up();
        $this->assertSame('9', $limit());
        $migration->down();
        $this->assertSame('9', $limit());
    }
}
