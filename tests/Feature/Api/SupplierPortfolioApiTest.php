<?php

namespace Tests\Feature\Api;

use App\Enums\MediaProcessingStatus;
use App\Enums\SupplierMemberRole;
use App\Jobs\ProcessPortfolioImage;
use App\Models\AuditLog;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class SupplierPortfolioApiTest extends TestCase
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

    private function url(string $suffix = ''): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.'/portfolio'.$suffix;
    }

    private function uploadPayload(?UploadedFile $file = null): array
    {
        return [
            'image' => $file ?? UploadedFile::fake()->image('wedding.jpg', 1200, 800),
            'caption' => 'Garden wedding',
            'alt_text' => 'Wedding reception under a garden canopy',
            'rights_attested' => '1',
        ];
    }

    public function test_supplier_uploads_image_to_private_original_storage_and_queues_processing(): void
    {
        $response = $this->actingAs($this->owner)->postJson($this->url(), $this->uploadPayload())
            ->assertCreated()
            ->assertJsonPath('data.caption', 'Garden wedding')
            ->assertJsonPath('data.processing_status', 'pending')
            ->assertJsonPath('data.image', []);

        $item = PortfolioItem::where('ulid', $response->json('data.id'))->firstOrFail();
        $asset = $item->mediaAsset;
        $this->assertNotNull($asset);
        $this->assertSame('local', $asset->disk);
        $this->assertSame('private', $asset->visibility->value);
        $this->assertSame(MediaProcessingStatus::Pending, $asset->processing_status);
        Storage::disk('local')->assertExists($asset->path);
        $this->assertStringContainsString('/original.', $asset->path);
        $this->assertNotSame('wedding.jpg', basename($asset->path));
        Queue::assertPushed(ProcessPortfolioImage::class);
        (new ProcessPortfolioImage($asset->id))->handle();
        $asset->refresh();
        $this->assertSame(MediaProcessingStatus::Ready, $asset->processing_status);
        $this->assertNotNull($asset->exif_stripped_at);
        $this->assertSame('image/webp', $asset->variants['card']['mime_type']);
        Storage::disk('public')->assertExists($asset->variants['card']['path']);
        Storage::disk('local')->assertMissing($asset->path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.portfolio.uploaded']);
    }

    public function test_jpeg_orientation_is_applied_and_public_webp_contains_no_exif_block(): void
    {
        $file = UploadedFile::fake()->image('portrait.jpg', 1200, 800);
        $jpeg = file_get_contents($file->getRealPath());
        $tiff = 'II'.pack('v', 42).pack('V', 8).pack('v', 1)
            .pack('v', 0x0112).pack('v', 3).pack('V', 1).pack('v', 6).pack('v', 0).pack('V', 0);
        $exif = "Exif\0\0".$tiff;
        $app1 = "\xFF\xE1".pack('n', strlen($exif) + 2).$exif;
        file_put_contents($file->getRealPath(), substr($jpeg, 0, 2).$app1.substr($jpeg, 2));

        $response = $this->actingAs($this->owner)->postJson($this->url(), $this->uploadPayload($file))->assertCreated();
        $asset = PortfolioItem::where('ulid', $response->json('data.id'))->firstOrFail()->mediaAsset;
        (new ProcessPortfolioImage($asset->id))->handle();
        $asset->refresh();

        $this->assertSame(800, $asset->width);
        $this->assertSame(1200, $asset->height);
        $variant = Storage::disk('public')->get($asset->variants['large']['path']);
        $this->assertSame('image/webp', getimagesizefromstring($variant)['mime']);
        $this->assertStringNotContainsString("Exif\0\0", $variant);
        $this->assertNotNull($asset->exif_stripped_at);
    }

    public function test_upload_requires_rights_attestation_and_rejects_non_image_content(): void
    {
        $this->actingAs($this->owner)->postJson($this->url(), [
            'image' => UploadedFile::fake()->image('photo.jpg'),
            'rights_attested' => '0',
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['rights_attested']]]);

        $this->postJson($this->url(), $this->uploadPayload(UploadedFile::fake()->create('fake.jpg', 50, 'application/pdf')))
            ->assertUnprocessable();
        $this->postJson($this->url(), $this->uploadPayload(UploadedFile::fake()->image('oversized.jpg')->size(51201)))
            ->assertUnprocessable();

        $this->assertDatabaseCount('portfolio_items', 0);
        $this->assertDatabaseCount('media_assets', 0);
    }

    private function item(string $visibility): PortfolioItem
    {
        return PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $this->supplier->id,
            'item_type' => 'image',
            'visibility' => $visibility,
            'moderation_status' => 'approved',
            'rights_attested_at' => now(),
        ]);
    }

    public function test_free_plan_limit_counts_visible_and_hidden_by_plan_photos(): void
    {
        for ($i = 0; $i < 12; $i++) {
            PortfolioItem::forceCreate([
                'ulid' => (string) Str::ulid(),
                'supplier_id' => $this->supplier->id,
                'item_type' => 'image',
                'visibility' => $i === 0 ? 'hidden_by_plan' : 'visible',
                'moderation_status' => 'approved',
                'rights_attested_at' => now(),
                'sort_order' => $i,
            ]);
        }

        $this->actingAs($this->owner)->postJson($this->url(), $this->uploadPayload())
            ->assertUnprocessable()
            ->assertJsonPath('error.details.image.0', 'Your plan allows 12 photos.');
        $this->assertDatabaseCount('portfolio_items', 12);
        $this->assertDatabaseCount('media_assets', 0);
    }

    public function test_photos_the_supplier_hid_do_not_count_toward_the_limit(): void
    {
        for ($i = 0; $i < 11; $i++) {
            $this->item('visible');
        }
        $this->item('hidden');
        $this->item('hidden');
        $deleted = $this->item('visible');
        $deleted->delete();

        $this->actingAs($this->owner)->getJson('/api/v1/supplier/businesses/'.$this->supplier->ulid.'/entitlements')
            ->assertOk()->assertJsonPath('data.limits.portfolio_photos.used', 11);
        $this->postJson($this->url(), $this->uploadPayload())->assertCreated();
        $this->postJson($this->url(), $this->uploadPayload())
            ->assertUnprocessable()
            ->assertJsonPath('error.details.image.0', 'Your plan allows 12 photos.');
        $this->assertSame(14, PortfolioItem::where('supplier_id', $this->supplier->id)->count());
    }

    public function test_stored_items_including_hidden_ones_stop_at_twice_the_plan_limit(): void
    {
        for ($i = 0; $i < 43; $i++) {
            $this->item('hidden');
        }

        $this->actingAs($this->owner)->postJson($this->url(), $this->uploadPayload())->assertCreated(); // 44 = 2 × (12 portfolio + 10 catalog)
        $message = 'You can keep up to 44 photos and videos, including hidden ones. Delete some to add more.';
        $this->postJson($this->url(), $this->uploadPayload())->assertUnprocessable()->assertJsonPath('error.details.image.0', $message);
        $this->postJson($this->url('/videos'), ['url' => 'https://youtu.be/dQw4w9WgXcQ', 'rights_attested' => '1'])
            ->assertUnprocessable()->assertJsonPath('error.details.url.0', $message);
        $this->assertSame(44, PortfolioItem::where('supplier_id', $this->supplier->id)->count());
    }

    public function test_showing_a_hidden_photo_is_refused_when_the_plan_is_full(): void
    {
        for ($i = 0; $i < 12; $i++) {
            $this->item('visible');
        }
        $hidden = $this->item('hidden');

        $this->actingAs($this->owner)->patchJson($this->url('/'.$hidden->ulid), ['visibility' => 'visible'])
            ->assertUnprocessable()
            ->assertJsonPath('error.details.visibility.0', 'Your plan allows 12 visible photos. Hide or delete another photo first.');
        $this->assertSame('hidden', $hidden->fresh()->visibility->value);

        // Hiding another photo frees a slot, so the first one can be shown again.
        $visible = PortfolioItem::where('supplier_id', $this->supplier->id)->where('visibility', 'visible')->firstOrFail();
        $this->patchJson($this->url('/'.$visible->ulid), ['visibility' => 'hidden'])->assertOk();
        $this->patchJson($this->url('/'.$hidden->ulid), ['visibility' => 'visible'])->assertOk()->assertJsonPath('data.visibility', 'visible');
        // Editing a caption of a hidden photo never checks the cap.
        $this->patchJson($this->url('/'.$visible->ulid), ['caption' => 'Still hidden'])->assertOk();
    }

    public function test_supplier_can_edit_visibility_reorder_and_soft_delete_items(): void
    {
        $first = PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $this->supplier->id,
            'caption' => 'First photo',
            'alt_text' => 'First',
            'sort_order' => 0,
            'rights_attested_at' => now(),
        ]);
        $second = PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $this->supplier->id,
            'caption' => 'Second photo',
            'alt_text' => 'Second',
            'sort_order' => 1,
            'rights_attested_at' => now(),
        ]);

        $this->actingAs($this->owner)->patchJson($this->url('/'.$first->ulid), ['visibility' => 'hidden'])
            ->assertOk()->assertJsonPath('data.visibility', 'hidden');
        $this->patchJson($this->url('/'.$second->ulid), ['caption' => 'Updated caption'])
            ->assertOk()->assertJsonPath('data.caption', 'Updated caption');
        $this->patchJson($this->url('/reorder'), ['items' => [$second->ulid, $first->ulid]])->assertNoContent();
        $this->assertSame(0, $second->fresh()->sort_order);
        $this->assertSame(1, $first->fresh()->sort_order);

        $this->deleteJson($this->url('/'.$first->ulid))->assertNoContent();
        $this->assertSoftDeleted('portfolio_items', ['id' => $first->id]);
        $this->assertSame(2, AuditLog::where('action', 'supplier.portfolio.updated')->count());
        $this->assertSame(1, AuditLog::where('action', 'supplier.portfolio.deleted')->count());
    }

    public function test_suspended_business_cannot_change_portfolio_items(): void
    {
        $item = PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $this->supplier->id,
            'item_type' => 'image',
            'visibility' => 'visible',
            'moderation_status' => 'approved',
            'rights_attested_at' => now(),
        ]);
        $this->supplier->forceFill(['status' => 'suspended'])->save();

        $this->actingAs($this->owner)->patchJson($this->url('/'.$item->ulid), ['caption' => 'Blocked'])
            ->assertConflict()->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->patchJson($this->url('/reorder'), ['items' => [$item->ulid]])
            ->assertConflict()->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->deleteJson($this->url('/'.$item->ulid))
            ->assertConflict()->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->postJson($this->url(), $this->uploadPayload())
            ->assertConflict()->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->assertSame('visible', $item->fresh()->visibility->value);
    }

    public function test_hidden_by_plan_items_cannot_be_made_visible_by_a_supplier(): void
    {
        $item = PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $this->supplier->id,
            'item_type' => 'image',
            'visibility' => 'hidden_by_plan',
            'moderation_status' => 'approved',
            'rights_attested_at' => now(),
        ]);

        $this->actingAs($this->owner)->patchJson($this->url('/'.$item->ulid), ['visibility' => 'visible'])
            ->assertUnprocessable()
            ->assertJsonPath('error.details.visibility.0', 'This photo is hidden by your current plan and cannot be made visible manually.');
        $this->assertSame('hidden_by_plan', $item->fresh()->visibility->value);
    }

    public function test_upload_endpoint_enforces_its_named_rate_limit(): void
    {
        // The Free cap (12) is above the rate limit (10 a minute), so all ten are accepted.
        for ($i = 0; $i < 10; $i++) {
            $this->actingAs($this->owner)->postJson($this->url(), $this->uploadPayload(UploadedFile::fake()->image('wedding.jpg', 1200 + $i, 800)))->assertCreated();
        }

        $this->postJson($this->url(), $this->uploadPayload())->assertTooManyRequests();
    }

    public function test_portfolio_resources_are_scoped_to_supplier_membership(): void
    {
        $item = PortfolioItem::forceCreate([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $this->supplier->id,
            'caption' => 'Private draft',
            'rights_attested_at' => now(),
        ]);
        $stranger = User::factory()->create();
        $stranger->assignRole('supplier');

        $this->actingAs($stranger)->getJson($this->url())->assertNotFound();
        $this->patchJson($this->url('/'.$item->ulid), ['caption' => 'Hijacked'])->assertNotFound();
        $this->deleteJson($this->url('/'.$item->ulid))->assertNotFound();
        $this->assertSame('Private draft', $item->fresh()->caption);
    }
}
