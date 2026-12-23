<?php

namespace Tests\Feature\Api;

use App\Enums\MediaProcessingStatus;
use App\Models\AuditLog;
use App\Models\PortfolioItem;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** An admin removes a photo without waiting for a report, and restores one removed by mistake (M33). */
class AdminPortfolioModerationApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
    }

    private function moderate(PortfolioItem $photo, string $action, string $reason = 'Checked by the admin.'): TestResponse
    {
        return $this->postJson("/api/v1/admin/portfolio/{$photo->ulid}/{$action}", ['reason' => $reason]);
    }

    public function test_remove_hides_the_photo_and_its_files_and_restore_brings_both_back(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $paths = collect($photo->mediaAsset->variants)->pluck('path');
        $paths->each(fn (string $path) => Storage::disk('public')->put($path, 'webp'));
        $shown = fn () => count($this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data.portfolio'));

        $this->actingAs($this->admin);
        $this->moderate($photo, 'remove', '')->assertUnprocessable();
        $this->moderate($photo, 'remove')->assertOk()->assertJsonPath('data.moderation_status', 'removed');
        $this->assertSame(0, $shown());
        $paths->each(fn (string $path) => Storage::disk('public')->assertMissing($path));
        $this->getJson("/api/v1/admin/suppliers/{$supplier->ulid}")->assertOk()->assertJsonPath('data.portfolio.0.moderation_status', 'removed');

        $this->moderate($photo, 'restore')->assertOk()->assertJsonPath('data.moderation_status', 'approved');
        $this->assertSame(1, $shown());
        $paths->each(function (string $path): void {
            Storage::disk('public')->assertExists($path);
            Storage::disk('local')->assertMissing($path);
        });

        $this->assertSame(['portfolio.removed', 'portfolio.restored'], AuditLog::where('auditable_id', $photo->id)->whereIn('action', ['portfolio.removed', 'portfolio.restored'])->orderBy('id')->pluck('action')->all());
    }

    public function test_repeating_an_action_is_a_conflict_and_is_not_audited_twice(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->actingAs($this->admin);

        $this->moderate($photo, 'restore')->assertConflict();
        $this->moderate($photo, 'remove')->assertOk();
        $this->moderate($photo, 'remove')->assertConflict();
        $this->assertSame(1, AuditLog::where('action', 'portfolio.removed')->count());
    }

    public function test_a_photo_still_being_processed_cannot_be_removed_yet(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $photo->mediaAsset->forceFill(['processing_status' => MediaProcessingStatus::Processing])->save();

        $this->actingAs($this->admin);
        $this->moderate($photo, 'remove')->assertConflict()->assertJsonPath('error.code', 'PHOTO_PROCESSING');
    }

    public function test_restoring_a_photo_does_not_show_one_the_supplier_hid(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $this->actingAs($this->admin);
        $this->moderate($photo, 'remove')->assertOk();
        $photo->refresh()->forceFill(['visibility' => 'hidden'])->save();

        $this->moderate($photo, 'restore')->assertOk();
        $this->assertSame([], $this->getJson("/api/v1/suppliers/{$supplier->slug}")->json('data.portfolio'));
    }

    public function test_only_admins_can_moderate(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->moderate($photo, 'remove')->assertUnauthorized();
        $user = User::factory()->create();
        $user->assignRole('supplier');
        $this->actingAs($user);
        $this->moderate($photo, 'remove')->assertForbidden();
        $this->moderate($photo, 'restore')->assertForbidden();
    }
}
