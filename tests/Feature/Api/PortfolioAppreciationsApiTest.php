<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

class PortfolioAppreciationsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    public function test_signed_in_user_appreciates_once_and_takes_it_back(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $user = User::factory()->create();

        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        $this->assertSame(1, $photo->fresh()->appreciations_count);
        $this->assertSame(1, DB::table('portfolio_appreciations')->count());

        $this->actingAs($user)->deleteJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        $this->actingAs($user)->deleteJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        $this->assertSame(0, $photo->fresh()->appreciations_count);
        $this->assertSame(0, DB::table('portfolio_appreciations')->count());
    }

    /** @param list<PortfolioItem> $photos */
    private function album(Supplier $supplier, array $photos, array $attributes = []): PortfolioAlbum
    {
        $album = $supplier->portfolioAlbums()->make()->forceFill(['title' => 'Team shoot', 'visibility' => 'visible', ...$attributes]);
        $album->save();
        PortfolioItem::whereKey(array_column($photos, 'id'))->update(['portfolio_album_id' => $album->id]);

        return $album;
    }

    public function test_an_album_is_appreciated_once_whichever_photo_is_pressed(): void
    {
        $supplier = $this->publicSupplier();
        [$first, $cover, $loose] = [$this->publicPhoto($supplier), $this->publicPhoto($supplier), $this->publicPhoto($supplier)];
        $album = $this->album($supplier, [$first, $cover], ['cover_portfolio_item_id' => $cover->id]);
        [$user, $other] = [User::factory()->create(), User::factory()->create()];

        foreach ([$first, $cover, $first] as $photo) {
            $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        }
        $this->actingAs($other)->putJson("/api/v1/me/appreciations/{$first->ulid}")->assertNoContent();
        // Kept on the cover, so an album is one work in the monthly Best of.
        $this->assertSame([0, 2, 0], [$first->fresh()->appreciations_count, $cover->fresh()->appreciations_count, $loose->fresh()->appreciations_count]);

        // Every photo of the album, on the profile and in the feed, shows the album's count and state.
        $this->actingAs($user);
        $profile = collect($this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data.portfolio'))->keyBy('id');
        foreach ([[$first, 2, true], [$cover, 2, true], [$loose, 0, false]] as [$photo, $count, $on]) {
            $this->assertSame([$count, $on], [$profile[$photo->ulid]['appreciations'], $profile[$photo->ulid]['appreciated']]);
        }
        // Appreciated before the cover changed: still the album's.
        $album->forceFill(['cover_portfolio_item_id' => $first->id])->save();
        $card = collect($this->getJson('/api/v1/portfolio')->assertOk()->json('data'))->firstWhere('id', $first->ulid);
        $this->assertSame([2, true], [$card['appreciations'], $card['appreciated']]);
        $first->forceFill(['curated_at' => now()])->save();
        $pick = $this->getJson('/api/v1/portfolio?curated=1')->assertOk()->json('data.0');
        $this->assertSame([$first->ulid, 2, true], [$pick['id'], $pick['appreciations'], $pick['appreciated']]);

        $this->actingAs($user)->deleteJson("/api/v1/me/appreciations/{$first->ulid}")->assertNoContent();
        $this->assertSame(1, $cover->fresh()->appreciations_count);
        $this->assertSame([$other->id], DB::table('portfolio_appreciations')->pluck('user_id')->all());
    }

    public function test_taking_an_album_back_removes_every_older_photo_appreciation(): void
    {
        $supplier = $this->publicSupplier();
        $photos = [$this->publicPhoto($supplier), $this->publicPhoto($supplier)];
        $user = User::factory()->create();
        foreach ($photos as $photo) { // before they became an album
            $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        }
        $this->album($supplier, $photos);

        $this->actingAs($user)->deleteJson("/api/v1/me/appreciations/{$photos[0]->ulid}")->assertNoContent();
        $this->assertSame([0, 0], [$photos[0]->fresh()->appreciations_count, $photos[1]->fresh()->appreciations_count]);
        $this->assertSame(0, DB::table('portfolio_appreciations')->count());
    }

    public function test_an_appreciation_on_a_photo_hidden_later_does_not_block_the_album(): void
    {
        $supplier = $this->publicSupplier();
        [$first, $second] = [$this->publicPhoto($supplier), $this->publicPhoto($supplier)];
        $this->album($supplier, [$first, $second]);
        $user = User::factory()->create();
        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$first->ulid}")->assertNoContent();
        $first->forceFill(['visibility' => 'hidden'])->save();

        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$second->ulid}")->assertNoContent();
        $this->assertSame([0, 1], [$first->fresh()->appreciations_count, $second->fresh()->appreciations_count]);
    }

    public function test_photos_of_a_hidden_album_are_appreciated_one_by_one(): void
    {
        $supplier = $this->publicSupplier();
        $photos = [$this->publicPhoto($supplier), $this->publicPhoto($supplier)];
        $this->album($supplier, $photos, ['visibility' => 'hidden']);
        $user = User::factory()->create();
        foreach ($photos as $photo) {
            $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        }
        $this->assertSame([1, 1], [$photos[0]->fresh()->appreciations_count, $photos[1]->fresh()->appreciations_count]);
    }

    public function test_guest_gets_401(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertUnauthorized();
        $this->deleteJson("/api/v1/me/appreciations/{$photo->ulid}")->assertUnauthorized();
    }

    public function test_hidden_or_unpublished_photo_returns_404(): void
    {
        $user = User::factory()->create();
        $hidden = $this->publicPhoto($this->publicSupplier(), ['visibility' => 'hidden']);
        $unpublished = $this->publicPhoto($this->publicSupplier(published: false));

        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$hidden->ulid}")->assertNotFound();
        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$unpublished->ulid}")->assertNotFound();
        $this->assertSame(0, $hidden->fresh()->appreciations_count);
    }

    public function test_member_of_supplier_gets_422_own_business(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);

        $this->actingAs($this->memberOf($supplier))->putJson("/api/v1/me/appreciations/{$photo->ulid}")
            ->assertUnprocessable()->assertJsonPath('error.code', 'OWN_BUSINESS');
        $this->assertSame(0, $photo->fresh()->appreciations_count);
    }

    public function test_export_lists_my_appreciations(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $user = User::factory()->create();
        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();

        $this->actingAs($user->fresh())->getJson('/api/v1/me/export')->assertOk()
            ->assertJsonPath('data.appreciations.0.photo_id', $photo->ulid)
            ->assertJsonPath('data.appreciations.0.supplier', $photo->supplier->name);
    }

    public function test_purge_removes_appreciations_and_their_counts(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $user = User::factory()->create();
        $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$photo->ulid}")->assertNoContent();
        $user->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()->subDays(31)])->save();

        $this->artisan('account:purge-deleted')->assertSuccessful();

        $this->assertSame(0, DB::table('portfolio_appreciations')->count());
        $this->assertSame(0, $photo->fresh()->appreciations_count);
    }

    public function test_feed_order_ignores_appreciations(): void
    {
        $supplier = $this->publicSupplier();
        $older = $this->publicPhoto($supplier);
        $newer = $this->publicPhoto($supplier);
        foreach (User::factory()->count(5)->create() as $user) {
            $this->actingAs($user)->putJson("/api/v1/me/appreciations/{$older->ulid}")->assertNoContent();
        }

        $ids = collect($this->getJson('/api/v1/portfolio')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertSame([$newer->ulid, $older->ulid], $ids);
    }
}
