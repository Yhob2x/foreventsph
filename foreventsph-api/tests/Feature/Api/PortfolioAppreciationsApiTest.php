<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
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
