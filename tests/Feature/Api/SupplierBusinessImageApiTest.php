<?php

namespace Tests\Feature\Api;

use App\Enums\MediaCollection;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Jobs\ProcessPortfolioImage;
use App\Models\AuditLog;
use App\Models\MediaAsset;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SupplierBusinessImageApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        Storage::fake('local');
        Storage::fake('public');
        Queue::fake();

        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->create();
        $this->supplier->members()->attach($this->owner->id, [
            'role' => SupplierMemberRole::Owner->value,
            'accepted_at' => now(),
        ]);
    }

    private function url(string $kind): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.'/'.$kind;
    }

    private function payload(): array
    {
        return ['image' => UploadedFile::fake()->image('brand.jpg', 1200, 600), 'rights_attested' => '1'];
    }

    public function test_logo_upload_stores_private_original_and_becomes_public_after_processing(): void
    {
        $response = $this->actingAs($this->owner)->post($this->url('logo'), $this->payload(), ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.logo.processing_status', 'pending')
            ->assertJsonPath('data.logo.url', null)
            ->assertJsonPath('data.cover', null);
        $this->assertArrayNotHasKey('logo_media_asset_id', $response->json('data'));

        $asset = MediaAsset::query()->sole();
        $this->assertSame(MediaCollection::Logo, $asset->collection);
        $this->assertSame($asset->id, $this->supplier->fresh()->logo_media_asset_id);
        Storage::disk('local')->assertExists($asset->path);
        $this->assertStringContainsString('/logo/', $asset->path);
        Queue::assertPushed(ProcessPortfolioImage::class);
        $this->assertTrue(AuditLog::query()->where('action', 'supplier.logo.replaced')->exists());

        (new ProcessPortfolioImage($asset->id))->handle();
        Storage::disk('public')->assertExists("suppliers/{$this->supplier->ulid}/logo/{$asset->ulid}/card.webp");
        Storage::disk('local')->assertMissing($asset->path);
        $this->getJson('/api/v1/supplier/businesses/'.$this->supplier->ulid)
            ->assertJsonPath('data.logo.processing_status', 'ready')
            ->assertJsonPath('data.logo.url', fn ($url) => str_ends_with($url, '/logo/'.$asset->ulid.'/card.webp'));
    }

    public function test_replacing_the_cover_removes_the_previous_image(): void
    {
        $this->actingAs($this->owner)->post($this->url('cover'), $this->payload(), ['Accept' => 'application/json'])->assertOk();
        $first = MediaAsset::query()->sole();
        (new ProcessPortfolioImage($first->id))->handle();
        $first->refresh();

        $this->post($this->url('cover'), $this->payload(), ['Accept' => 'application/json'])->assertOk();

        $this->assertSoftDeleted($first);
        Storage::disk('local')->assertMissing($first->path);
        Storage::disk('public')->assertMissing($first->variants['card']['path']);
        $this->assertNotSame($first->id, $this->supplier->fresh()->cover_media_asset_id);
    }

    public function test_upload_requires_rights_attestation_and_a_real_image(): void
    {
        $this->actingAs($this->owner);
        $this->post($this->url('logo'), ['image' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['rights_attested']]]);
        $this->post($this->url('logo'), ['image' => UploadedFile::fake()->create('a.jpg', 10, 'text/plain'), 'rights_attested' => '1'], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['image']]]);
        $this->assertSame(0, MediaAsset::query()->count());
    }

    public function test_non_members_and_suspended_businesses_cannot_upload(): void
    {
        $stranger = User::factory()->create();
        $stranger->assignRole('supplier');
        $this->actingAs($stranger)->post($this->url('cover'), $this->payload(), ['Accept' => 'application/json'])->assertNotFound();

        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->actingAs($this->owner)->post($this->url('cover'), $this->payload(), ['Accept' => 'application/json'])->assertStatus(409);
        $this->assertSame(0, MediaAsset::query()->count());
    }
}
