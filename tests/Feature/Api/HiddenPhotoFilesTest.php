<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Services\Suppliers\SupplierVerificationService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** A photo the supplier hides leaves the public disk, so links people already have stop working. */
class HiddenPhotoFilesTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    public function test_hiding_moves_files_private_the_owner_still_sees_it_and_showing_brings_them_back(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $paths = collect($photo->mediaAsset->variants)->pluck('path');
        $paths->each(fn (string $path) => Storage::disk('public')->put($path, 'webp'));
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/portfolio/{$photo->ulid}";

        $this->actingAs($owner)->patchJson($url, ['visibility' => 'hidden'])->assertOk()->assertJsonPath('data.visibility', 'hidden');
        $paths->each(function (string $path): void {
            Storage::disk('public')->assertMissing($path);
            Storage::disk('local')->assertExists($path);
        });
        // The owner's list shows the hidden photo through a short-lived signed address, never the public one.
        $image = $this->getJson("/api/v1/supplier/businesses/{$supplier->ulid}/portfolio")->assertOk()->json('data.0.image');
        $this->assertNotEmpty($image);
        foreach ($image as $variant) {
            $this->assertStringContainsString('expiration=', $variant['url']);
        }

        $this->patchJson($url, ['visibility' => 'visible'])->assertOk();
        $paths->each(function (string $path): void {
            Storage::disk('public')->assertExists($path);
            Storage::disk('local')->assertMissing($path);
        });
        $this->assertSame(1, count($this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data.portfolio')));
    }

    public function test_an_admin_restoring_a_hidden_photo_keeps_its_files_private(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->seed(RoleSeeder::class);
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $paths = collect($photo->mediaAsset->variants)->pluck('path');
        $paths->each(fn (string $path) => Storage::disk('public')->put($path, 'webp'));
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $this->actingAs($admin)->postJson("/api/v1/admin/portfolio/{$photo->ulid}/remove", ['reason' => 'Checked.'])->assertOk();
        $photo->forceFill(['visibility' => 'hidden'])->save();
        $this->postJson("/api/v1/admin/portfolio/{$photo->ulid}/restore", ['reason' => 'Mistake.'])->assertOk();

        $paths->each(fn (string $path) => Storage::disk('public')->assertMissing($path));
    }

    public function test_suspending_takes_the_business_files_offline_and_reinstating_brings_back_only_public_ones(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->seed(RoleSeeder::class);
        $supplier = $this->publicSupplier();
        $shown = $this->publicPhoto($supplier);
        $hidden = $this->publicPhoto($supplier, ['visibility' => 'hidden']);
        $files = fn ($photo) => collect($photo->mediaAsset->variants)->pluck('path');
        $files($shown)->merge($files($hidden))->each(fn (string $path) => Storage::disk('public')->put($path, 'webp'));
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $reviews = app(SupplierVerificationService::class);

        $reviews->publicationDecision($supplier, $admin, 'suspend', 'Fake business.');
        $files($shown)->merge($files($hidden))->each(fn (string $path) => Storage::disk('public')->assertMissing($path));

        $reviews->publicationDecision($supplier->fresh(), $admin, 'reinstate', 'Checked again.');
        $files($shown)->each(fn (string $path) => Storage::disk('public')->assertExists($path));
        $files($hidden)->each(fn (string $path) => Storage::disk('public')->assertMissing($path));
    }
}
