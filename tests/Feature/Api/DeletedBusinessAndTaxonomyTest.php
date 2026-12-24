<?php

namespace Tests\Feature\Api;

use App\Enums\MediaProcessingStatus;
use App\Enums\SupplierMemberRole;
use App\Exceptions\ApiException;
use App\Jobs\ProcessPortfolioImage;
use App\Models\ContentReport;
use App\Models\EditorialPick;
use App\Models\EventType;
use App\Models\FeaturedPlacement;
use App\Models\MediaAsset;
use App\Models\MonthlyRanking;
use App\Models\PromoCollection;
use App\Models\PromoTemplate;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierService;
use App\Models\SupplierSubscription;
use App\Models\SupplierVerification;
use App\Models\SupplierVerificationEvidence;
use App\Models\User;
use App\Services\Moderation\PortfolioModerationService;
use App\Services\Suppliers\PortfolioService;
use App\Services\Suppliers\SupplierProfileService;
use App\Support\Audit\AuditLogger;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\PromoTemplateSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** What stays behind after a business is deleted, and rows that other records still need (audit 2026-12-23). */
class DeletedBusinessAndTaxonomyTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private User $admin;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, EventTypeSeeder::class, SubscriptionCatalogueSeeder::class]);
        Storage::fake('local');
        Storage::fake('public');
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
    }

    private function own(Supplier $supplier): Supplier
    {
        $supplier->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return $supplier;
    }

    private function deleteBusiness(Supplier $supplier): void
    {
        $this->actingAs($this->owner)->deleteJson("/api/v1/supplier/businesses/{$supplier->ulid}", ['confirm_name' => $supplier->name])->assertNoContent();
        $this->app['auth']->forgetGuards();
    }

    public function test_evidence_of_a_deleted_business_leaves_the_queue_and_is_purged_after_90_days(): void
    {
        $supplier = $this->own(Supplier::factory()->create());
        $this->actingAs($this->owner)->post("/api/v1/supplier/businesses/{$supplier->ulid}/verification", ['evidence' => [
            ['type' => 'business_document', 'file' => UploadedFile::fake()->create('permit.pdf', 30, 'application/pdf')],
        ]])->assertCreated();
        $path = MediaAsset::sole()->path;
        $this->deleteBusiness($supplier);

        $this->actingAs($this->admin)->getJson('/api/v1/admin/verifications')->assertOk()->assertJsonCount(0, 'data');

        $this->travel(89)->days();
        $this->artisan('verification:evidence-purge')->assertSuccessful();
        Storage::disk('local')->assertExists($path);
        $this->travel(2)->days();
        $this->artisan('verification:evidence-purge')->assertSuccessful();
        Storage::disk('local')->assertMissing($path);
    }

    public function test_undecided_evidence_of_a_live_business_is_never_purged(): void
    {
        $supplier = $this->own(Supplier::factory()->create());
        $this->actingAs($this->owner)->post("/api/v1/supplier/businesses/{$supplier->ulid}/verification", ['evidence' => [
            ['type' => 'business_document', 'file' => UploadedFile::fake()->create('permit.pdf', 30, 'application/pdf')],
        ]])->assertCreated();
        $this->travel(400)->days();
        $this->artisan('verification:evidence-purge')->assertSuccessful();
        Storage::disk('local')->assertExists(MediaAsset::sole()->path);
    }

    public function test_public_photo_links_stop_working_when_the_business_is_deleted(): void
    {
        $supplier = $this->own($this->publicSupplier());
        $photo = $this->publicPhoto($supplier);
        foreach ($photo->mediaAsset->variants as $variant) {
            Storage::disk('public')->put($variant['path'], 'webp');
        }
        $this->deleteBusiness($supplier);

        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_a_photo_deleted_while_it_is_processed_leaves_no_public_files(): void
    {
        $this->deleteWhileProcessing(fn (Supplier $supplier) => app(PortfolioService::class)->delete($supplier, $supplier->portfolioItems()->sole(), $this->owner));
    }

    public function test_a_business_deleted_while_its_photo_is_processed_leaves_no_public_files(): void
    {
        $this->deleteWhileProcessing(fn (Supplier $supplier) => app(SupplierProfileService::class)->delete($supplier, $this->owner));
    }

    private function deleteWhileProcessing(callable $delete): void
    {
        Queue::fake();
        $supplier = $this->own(Supplier::factory()->create());
        $this->actingAs($this->owner)->post("/api/v1/supplier/businesses/{$supplier->ulid}/portfolio", [
            'image' => UploadedFile::fake()->image('a.jpg', 1200, 900), 'rights_attested' => '1',
        ])->assertCreated();
        $asset = MediaAsset::sole();
        // Deletes the moment the job has marked the photo as processing.
        $done = false;
        MediaAsset::saved(function (MediaAsset $saved) use ($supplier, $delete, &$done): void {
            if (! $done && $saved->processing_status === MediaProcessingStatus::Processing) {
                $done = true;
                $saved->load('supplier'); // the job loaded it before
                $delete($supplier);
            }
        });
        // The original is already read in real life; keep it readable here.
        $original = Storage::disk('local')->get($asset->path);
        Storage::disk('local')->delete($asset->path);
        MediaAsset::saved(fn () => Storage::disk('local')->put($asset->path, $original));

        (new ProcessPortfolioImage($asset->id))->handle();

        $this->assertTrue($done);
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_a_removed_photo_of_a_deleted_business_cannot_be_restored(): void
    {
        $supplier = $this->own($this->publicSupplier());
        $photo = $this->publicPhoto($supplier);
        foreach ($photo->mediaAsset->variants as $variant) {
            Storage::disk('public')->put($variant['path'], 'webp');
        }
        app(PortfolioModerationService::class)->remove($photo, $this->admin, 'Reported');
        $this->deleteBusiness($supplier);

        $this->assertThrows(fn () => app(PortfolioModerationService::class)->restore($photo->fresh(), $this->admin, 'Mistake'), ApiException::class);
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_a_category_closed_by_an_admin_stays_with_the_business_when_others_are_saved(): void
    {
        $supplier = $this->own(Supplier::factory()->create());
        $closed = SupplierCategory::where('slug', 'catering')->firstOrFail();
        $supplier->categories()->attach($closed->id, ['is_primary' => true, 'sort_order' => 0]);
        $supplier->services()->create(['supplier_category_id' => $closed->id, 'name' => 'Buffet', 'is_active' => true]);
        $closed->update(['is_active' => false]);

        $this->actingAs($this->owner)->putJson("/api/v1/supplier/businesses/{$supplier->ulid}/categories", ['categories' => ['photography']])->assertOk();
        $this->assertSame(['photography', 'catering'], $supplier->categories()->orderByPivot('sort_order')->pluck('slug')->all());
        $this->assertSame('photography', $supplier->categories()->wherePivot('is_primary', true)->sole()->slug);
    }

    public function test_a_stopped_image_job_ends_as_failed(): void
    {
        $asset = $this->publicPhoto($this->publicSupplier())->mediaAsset;
        (new ProcessPortfolioImage($asset->id))->failed(null);
        $this->assertSame(MediaProcessingStatus::Ready, $asset->fresh()->processing_status);
        $asset->forceFill(['processing_status' => MediaProcessingStatus::Processing])->save();
        $half = "suppliers/{$asset->supplier->ulid}/{$asset->collection->value}/{$asset->ulid}/thumb.webp";
        Storage::disk('public')->put($half, 'webp');
        (new ProcessPortfolioImage($asset->id))->failed(null);
        Storage::disk('public')->assertMissing($half);
        $this->assertSame(MediaProcessingStatus::Failed, $asset->fresh()->processing_status);
    }

    public function test_deleting_a_category_that_only_a_deleted_business_used_is_a_conflict(): void
    {
        $supplier = $this->own(Supplier::factory()->create());
        $category = SupplierCategory::where('slug', 'catering')->firstOrFail();
        $supplier->categories()->attach($category->id, ['is_primary' => true, 'sort_order' => 0]);
        $this->deleteBusiness($supplier);

        $this->actingAs($this->admin)->deleteJson('/api/v1/admin/categories/catering')->assertConflict()->assertJsonPath('error.code', 'TAXONOMY_IN_USE');
        $this->assertModelExists($category);
        $this->assertDatabaseMissing('audit_logs', ['action' => 'taxonomy.category.deleted']);
        $this->deleteJson('/api/v1/admin/event-types/'.EventType::firstOrFail()->slug)->assertNoContent();
    }

    public function test_the_audit_log_opens_after_a_category_edit(): void
    {
        $this->actingAs($this->admin)->patchJson('/api/v1/admin/categories/catering', ['name' => 'Catering and food'])->assertOk();
        $this->getJson('/api/v1/admin/audit-logs')->assertOk()->assertJsonPath('data.0.action', 'taxonomy.category.updated')->assertJsonPath('data.0.auditable_ref', null)
            ->assertJsonPath('data.0.subject', 'Catering and food');
    }

    public function test_the_audit_log_names_the_supplier_also_after_it_is_deleted(): void
    {
        $supplier = Supplier::factory()->create(['name' => 'Aling Nena']);
        $service = new SupplierService(['name' => 'Buffet', 'supplier_category_id' => SupplierCategory::where('slug', 'catering')->value('id')]);
        $service->supplier()->associate($supplier)->save();
        app(AuditLogger::class)->record('supplier.service.created', $this->admin, $service);
        // No name, title or caption of its own.
        $verification = new SupplierVerification;
        $verification->forceFill(['supplier_id' => $supplier->id, 'status' => 'pending', 'submitted_at' => now()])->save();
        app(AuditLogger::class)->record('supplier.verification.submitted', $this->admin, $verification);
        $service->delete();
        $supplier->delete();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/audit-logs')->assertOk()
            ->assertJsonPath('data.0.subject', 'Aling Nena')->assertJsonPath('data.1.subject', 'Aling Nena · Buffet');
    }

    public function test_the_audit_log_names_billing_promotion_and_review_records_without_a_query_per_row(): void
    {
        $supplier = Supplier::factory()->create(['name' => 'Aling Nena']);
        $plan = SubscriptionPlan::where('code', 'pro')->sole();
        $make = function (string $model, array $attributes) {
            $record = new $model;
            $record->forceFill($attributes)->save();

            return $record;
        };
        $window = ['supplier_id' => $supplier->id, 'starts_at' => now(), 'ends_at' => now()->addDay()];
        $subscription = $make(SupplierSubscription::class, ['supplier_id' => $supplier->id, 'subscription_plan_id' => $plan->id, 'status' => 'active', 'billing_interval' => 'monthly', 'price_amount' => 0]);
        $verification = $make(SupplierVerification::class, ['supplier_id' => $supplier->id, 'status' => 'pending', 'submitted_at' => now()]);
        $collection = $make(PromoCollection::class, ['slug' => 'holidays', 'name' => 'Holidays']);
        $records = fn () => [
            [$subscription, 'Aling Nena'],
            [$make(SubscriptionPayment::class, ['supplier_subscription_id' => $subscription->id, 'supplier_id' => $supplier->id, 'amount' => 1, 'status' => 'pending', 'method' => 'gcash_manual', 'idempotency_key' => (string) Str::uuid()]), 'Aling Nena'],
            [$make(FeaturedPlacement::class, [...$window, 'slot' => 'search_top', 'label' => 'Featured', 'created_by_user_id' => $this->admin->id]), 'Aling Nena'],
            [$make(EditorialPick::class, [...$window, 'kind' => 'new_supplier', 'created_by_user_id' => $this->admin->id]), 'Aling Nena'],
            [$make(ContentReport::class, ['supplier_id' => $supplier->id, 'target_type' => 'supplier', 'reason' => 'spam', 'status' => 'open']), 'Aling Nena'],
            [$make(SupplierVerificationEvidence::class, ['supplier_verification_id' => $verification->id, 'evidence_type' => 'business_page', 'url' => 'https://example.test']), 'Aling Nena'],
            [$plan, 'Pro'],
            [$collection, 'Holidays'],
        ];
        $log = fn (array $rows) => array_map(fn (array $row) => app(AuditLogger::class)->record('test.entry', $this->admin, $row[0]), $rows);
        $first = [...$records(), [$make(MonthlyRanking::class, ['month' => '2026-11', 'title' => 'x']), 'November 2026']];
        $log($first);
        $supplier->delete();

        $subjects = fn () => $this->actingAs($this->admin)->getJson('/api/v1/admin/audit-logs')->assertOk()->json('data.*.subject');
        $this->assertSame(array_reverse(array_column($first, 1)), $subjects());

        $queries = function () use ($subjects) {
            DB::enableQueryLog();
            DB::flushQueryLog();
            $subjects();

            return count(DB::getQueryLog());
        };
        $before = $queries();
        $log($records());
        $this->assertSame($before, $queries());
    }

    public function test_the_audit_log_names_a_promo_template_and_a_collection_that_was_deleted(): void
    {
        $this->seed(PromoTemplateSeeder::class);
        $template = PromoTemplate::query()->firstOrFail();
        app(AuditLogger::class)->record('promo.template.updated', $this->admin, $template);
        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/promo/collections', ['name' => 'Short lived'])->assertCreated()->json('data.id');
        $this->deleteJson("/api/v1/admin/promo/collections/{$id}")->assertNoContent();

        $this->getJson('/api/v1/admin/audit-logs')->assertOk()->assertJsonPath('data.0.action', 'promo.collection.deleted')
            ->assertJsonPath('data.0.subject', 'Short lived')->assertJsonPath('data.2.subject', $template->name);
    }

    public function test_audit_log_dates_are_manila_days_and_the_actor_is_found_by_name_or_email(): void
    {
        $other = User::factory()->create(['name' => 'Berta Cruz', 'email' => 'berta@example.test']);
        foreach (['2026-12-09 15:59:59' => 'day.nine', '2026-12-09 16:00:00' => 'day.ten.start', '2026-12-10 15:59:59' => 'day.ten.end', '2026-12-10 16:00:00' => 'day.eleven'] as $utc => $action) {
            $this->travelTo(Carbon::parse($utc, 'UTC'));
            app(AuditLogger::class)->record($action, $action === 'day.ten.end' ? $other : $this->admin);
        }
        $actions = fn (string $query) => $this->actingAs($this->admin)->getJson("/api/v1/admin/audit-logs?{$query}")->assertOk()->json('data.*.action');

        $this->assertSame(['day.ten.end', 'day.ten.start'], $actions('from=2026-12-10&to=2026-12-10'));
        $this->assertSame(['day.eleven'], $actions('from=2026-12-11'));
        $this->assertSame(['day.nine'], $actions('to=2026-12-09'));
        $this->assertSame(['day.ten.end'], $actions('actor=berta'));
        $this->assertSame(['day.ten.end'], $actions('actor='.urlencode('BERTA@example')));
        $this->assertSame([], $actions('actor=nobody'));
        $this->getJson('/api/v1/admin/audit-logs?from=2026-12-10&to=2026-12-09')->assertUnprocessable();
    }

    public function test_followed_topics_can_be_saved_after_one_is_deactivated(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');
        $this->actingAs($user)->putJson('/api/v1/me/interests', ['categories' => ['catering', 'photography']])->assertOk();
        SupplierCategory::where('slug', 'catering')->update(['is_active' => false]);

        $kept = $this->actingAs($user->fresh())->getJson('/api/v1/me')->assertOk()->json('data.interests');
        $this->assertSame(['photography'], $kept);
        $this->putJson('/api/v1/me/interests', ['categories' => $kept])->assertOk();
    }
}
