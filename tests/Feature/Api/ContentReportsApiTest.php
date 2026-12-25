<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\ContentReport;
use App\Models\ModerationAction;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Content reports (WP-2.11). */
class ContentReportsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
        RateLimiter::clear('reports');
    }

    private function report(array $input, string $ip = '203.0.113.10'): TestResponse
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])->postJson('/api/v1/reports', $input);
    }

    private function reportPhoto(string $ulid, string $ip = '203.0.113.10', array $extra = []): TestResponse
    {
        return $this->report(['target_type' => 'portfolio_item', 'target' => $ulid, 'reason' => 'copyright', ...$extra], $ip);
    }

    public function test_guest_reports_a_photo_with_hashed_ip_and_email(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->reportPhoto($photo->ulid, extra: ['reporter_email' => 'Owner@Example.test', 'details' => 'This is my photo.'])
            ->assertStatus(202)->assertJsonPath('data.message', 'Thanks — an admin will review this.');

        $report = ContentReport::sole();
        $this->assertSame($photo->id, $report->portfolio_item_id);
        $this->assertSame($photo->supplier_id, $report->supplier_id);
        $this->assertNull($report->reporter_user_id);
        $this->assertSame('owner@example.test', $report->reporter_email);
        $this->assertSame('open', $report->status->value);
        $this->assertSame(hash_hmac('sha256', '203.0.113.10', (string) config('app.key')), $report->reporter_ip_hash);
    }

    public function test_signed_in_user_reports_a_profile_recorded_by_id(): void
    {
        $supplier = $this->publicSupplier();
        $user = User::factory()->create(['email' => 'fan@example.test']);

        $this->actingAs($user)->postJson('/api/v1/reports', ['target_type' => 'supplier', 'target' => $supplier->slug, 'reason' => 'impersonation'])
            ->assertStatus(202);

        $report = ContentReport::sole();
        $this->assertSame($user->id, $report->reporter_user_id);
        $this->assertSame('fan@example.test', $report->reporter_email);
        $this->assertSame('supplier', $report->target_type->value);
        $this->assertNull($report->portfolio_item_id);
    }

    public function test_validation_other_needs_details(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->reportPhoto($photo->ulid, extra: ['reason' => 'other'])->assertUnprocessable()->assertJsonValidationErrors('details', 'error.details');
        $this->reportPhoto($photo->ulid, extra: ['reason' => 'nope'])->assertUnprocessable()->assertJsonValidationErrors('reason', 'error.details');
        $this->report(['target_type' => 'album', 'target' => $photo->ulid, 'reason' => 'spam'])->assertUnprocessable()->assertJsonValidationErrors('target_type', 'error.details');
        $this->reportPhoto($photo->ulid, extra: ['details' => str_repeat('a', 1001)])->assertUnprocessable()->assertJsonValidationErrors('details', 'error.details');
        $this->reportPhoto($photo->ulid, extra: ['reporter_email' => 'not-an-email'])->assertUnprocessable()->assertJsonValidationErrors('reporter_email', 'error.details');
        $this->assertSame(0, ContentReport::count());
    }

    public function test_hidden_or_unknown_targets_get_404(): void
    {
        $hidden = $this->publicPhoto($this->publicSupplier(), ['visibility' => 'hidden']);
        $unpublished = $this->publicSupplier(published: false);

        $this->reportPhoto($hidden->ulid)->assertNotFound();
        $this->reportPhoto('01jzzzzzzzzzzzzzzzzzzzzzzz')->assertNotFound();
        $this->report(['target_type' => 'supplier', 'target' => $unpublished->slug, 'reason' => 'spam'])->assertNotFound();
        $this->report(['target_type' => 'supplier', 'target' => 'no-such-supplier', 'reason' => 'spam'])->assertNotFound();
        $this->assertSame(0, ContentReport::count());
    }

    public function test_duplicate_open_report_from_same_reporter_is_accepted_once(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());

        $this->reportPhoto($photo->ulid)->assertStatus(202);
        $this->reportPhoto($photo->ulid, extra: ['reason' => 'spam'])->assertStatus(202);
        $this->assertSame(1, ContentReport::count());

        // Another visitor still counts.
        $this->reportPhoto($photo->ulid, '203.0.113.99')->assertStatus(202);
        $this->assertSame(2, ContentReport::count());
    }

    public function test_limiter_allows_five_an_hour_per_ip(): void
    {
        $supplier = $this->publicSupplier();
        $photos = collect(range(1, 6))->map(fn () => $this->publicPhoto($supplier));

        foreach ($photos->take(5) as $photo) {
            $this->reportPhoto($photo->ulid)->assertStatus(202);
        }
        $this->reportPhoto($photos->last()->ulid)->assertStatus(429);
        $this->assertSame(5, ContentReport::count());
    }

    public function test_admin_endpoints_need_an_admin(): void
    {
        $this->report(['target_type' => 'supplier', 'target' => $this->publicSupplier()->slug, 'reason' => 'spam'])->assertStatus(202);
        $ulid = ContentReport::sole()->ulid;
        $this->getJson('/api/v1/admin/reports')->assertUnauthorized();
        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/reports')->assertForbidden();
        $this->actingAs(User::factory()->create())->postJson("/api/v1/admin/reports/{$ulid}/dismiss", ['note' => 'Nothing wrong'])->assertForbidden();
        $this->postJson("/api/v1/admin/reports/{$ulid}/action", ['action' => 'suspend_supplier', 'note' => 'Nothing wrong', 'shown_reason' => 'What the supplier reads.'])->assertForbidden();
        $this->assertSame('open', ContentReport::sole()->status->value);
    }

    public function test_admin_lists_and_filters_reports_with_target_summary(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $this->reportPhoto($photo->ulid, extra: ['reporter_email' => 'a@example.test'])->assertStatus(202);
        $this->travel(1)->minutes();
        $this->reportPhoto($photo->ulid, '203.0.113.11')->assertStatus(202);
        $this->report(['target_type' => 'supplier', 'target' => $supplier->slug, 'reason' => 'fraud'], '203.0.113.12')->assertStatus(202);

        $response = $this->actingAs($this->admin)->getJson('/api/v1/admin/reports')->assertOk()->assertJsonPath('meta.total', 3);
        // Open reports: the longest wait comes first.
        $first = $response->json('data.2');
        $this->assertSame('supplier', $first['target']['type']);
        $this->assertSame(1, $first['open_reports_on_target']);
        $this->assertSame(['id' => $supplier->ulid, 'name' => $supplier->name, 'slug' => $supplier->slug, 'status' => 'published', 'deleted' => false], $first['target']['supplier']);
        $photoRow = $response->json('data.0');
        $this->assertSame(2, $photoRow['open_reports_on_target']);
        $this->assertSame($photo->ulid, $photoRow['target']['item']['id']);
        $this->assertSame('Garden wedding', $photoRow['target']['item']['caption']);
        $this->assertNotNull($photoRow['target']['item']['thumb_url']);
        $this->assertSame('a@example.test', $photoRow['reporter_email']);
        $this->assertArrayNotHasKey('reporter_ip_hash', $photoRow);
        $this->assertStringNotContainsString('"supplier_id"', $response->getContent());

        $this->actingAs($this->admin)->getJson('/api/v1/admin/reports?status=dismissed')->assertOk()->assertJsonPath('meta.total', 0);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/reports?status=bogus')->assertUnprocessable();
    }

    public function test_admin_finds_reports_by_business_name(): void
    {
        $lens = $this->publicSupplier();
        $lens->update(['name' => 'Lens Studio']);
        $other = $this->publicSupplier();
        $other->update(['name' => 'Bloom Studio']);
        foreach ([$lens, $other] as $index => $supplier) {
            $this->report(['target_type' => 'supplier', 'target' => $supplier->slug, 'reason' => 'fraud'], "203.0.113.2{$index}")->assertStatus(202);
        }
        // Still found after the business is deleted.
        $lens->delete();
        $found = fn (string $q, string $status = 'open') => $this->actingAs($this->admin)
            ->getJson('/api/v1/admin/reports?'.http_build_query(['q' => $q, 'status' => $status]))->assertOk();

        $found('lens')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.target.supplier.name', 'Lens Studio');
        $found('studio')->assertJsonPath('meta.total', 2);
        $found('studio', 'dismissed')->assertJsonPath('meta.total', 0);
        $this->getJson('/api/v1/admin/reports?q='.str_repeat('a', 101))->assertUnprocessable();
    }

    public function test_resolved_reports_stay_newest_first(): void
    {
        $supplier = $this->publicSupplier();
        foreach (['203.0.113.10', '203.0.113.11'] as $ip) {
            $this->report(['target_type' => 'supplier', 'target' => $supplier->slug, 'reason' => 'fraud'], $ip)->assertStatus(202);
            $this->travel(1)->minutes();
        }
        ContentReport::query()->update(['status' => 'dismissed']);

        $this->actingAs($this->admin)->getJson('/api/v1/admin/reports?status=dismissed')->assertOk()
            ->assertJsonPath('data.0.id', ContentReport::latest('id')->first()->ulid);
    }

    public function test_a_report_says_when_the_business_is_deleted_and_can_still_be_dismissed(): void
    {
        $supplier = $this->publicSupplier();
        $this->report(['target_type' => 'supplier', 'target' => $supplier->slug, 'reason' => 'fraud'])->assertStatus(202);
        $supplier->delete();

        $id = $this->actingAs($this->admin)->getJson('/api/v1/admin/reports')->assertOk()
            ->assertJsonPath('data.0.target.supplier.deleted', true)->json('data.0.id');
        $this->postJson("/api/v1/admin/reports/{$id}/dismiss", ['note' => 'Business is gone'])->assertOk()->assertJsonPath('data.resolved_count', 1);
    }

    public function test_dismiss_needs_a_note_and_resolves_all_open_reports_on_the_target(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $other = $this->publicPhoto($photo->supplier);
        $this->reportPhoto($photo->ulid)->assertStatus(202);
        $this->reportPhoto($photo->ulid, '203.0.113.11')->assertStatus(202);
        $this->reportPhoto($other->ulid, '203.0.113.12')->assertStatus(202);
        $report = ContentReport::where('portfolio_item_id', $photo->id)->firstOrFail();
        $url = "/api/v1/admin/reports/{$report->ulid}/dismiss";

        $this->actingAs($this->admin)->postJson($url, [])->assertUnprocessable()->assertJsonValidationErrors('note', 'error.details');
        $this->actingAs($this->admin)->postJson($url, ['note' => 'Licensed stock photo'])->assertOk()->assertJsonPath('data.resolved_count', 2);

        $this->assertSame(2, ContentReport::where('status', 'dismissed')->where('resolved_by_user_id', $this->admin->id)->where('resolution_note', 'Licensed stock photo')->whereNotNull('resolved_at')->count());
        $this->assertSame('open', ContentReport::where('portfolio_item_id', $other->id)->sole()->status->value);
        $this->assertSame('approved', $photo->fresh()->moderation_status->value);
        $this->actingAs($this->admin)->postJson($url, ['note' => 'Licensed stock photo'])->assertStatus(409);
    }

    public function test_remove_item_hides_the_photo_publicly_and_supplier_sees_it_removed(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $this->reportPhoto($photo->ulid)->assertStatus(202);
        $this->reportPhoto($photo->ulid, '203.0.113.11')->assertStatus(202);
        $this->assertSame([$photo->ulid], collect($this->getJson('/api/v1/portfolio')->json('data'))->pluck('id')->all());
        $report = ContentReport::firstOrFail();

        $this->actingAs($this->admin)->postJson("/api/v1/admin/reports/{$report->ulid}/action", ['action' => 'remove_item', 'note' => 'Copyright confirmed', 'shown_reason' => 'What the supplier reads.'])
            ->assertOk()->assertJsonPath('data.resolved_count', 2);

        $this->assertSame('removed', $photo->fresh()->moderation_status->value);
        $this->assertSame(2, ContentReport::where('status', 'actioned')->count());
        $this->assertSame([], $this->getJson('/api/v1/portfolio')->assertOk()->json('data'));
        $this->assertSame([], $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data.portfolio'));
        $this->reportPhoto($photo->ulid, '203.0.113.50')->assertNotFound();

        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $items = $this->actingAs($owner)->getJson("/api/v1/supplier/businesses/{$supplier->ulid}/portfolio")->assertOk()->json('data');
        $this->assertSame('removed', $items[0]['moderation_status']);
        $this->assertArrayNotHasKey('reporter_email', $items[0]);
    }

    public function test_remove_item_is_only_for_photo_reports(): void
    {
        $supplier = $this->publicSupplier();
        $this->report(['target_type' => 'supplier', 'target' => $supplier->slug, 'reason' => 'spam'])->assertStatus(202);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/reports/'.ContentReport::sole()->ulid.'/action', ['action' => 'remove_item', 'note' => 'Wrong action', 'shown_reason' => 'What the supplier reads.'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'NOT_A_PORTFOLIO_ITEM');
        $this->assertSame('open', ContentReport::sole()->status->value);
    }

    public function test_suspend_supplier_uses_the_existing_suspend_flow(): void
    {
        $supplier = $this->publicSupplier();
        $this->report(['target_type' => 'supplier', 'target' => $supplier->slug, 'reason' => 'fraud'])->assertStatus(202);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/reports/'.ContentReport::sole()->ulid.'/action', ['action' => 'suspend_supplier', 'note' => 'Fake business', 'shown_reason' => 'What the supplier reads.'])
            ->assertOk()->assertJsonPath('data.resolved_count', 1);

        $supplier->refresh();
        $this->assertSame(SupplierStatus::Suspended, $supplier->status);
        $this->assertSame('Fake business', $supplier->status_reason);
        // The supplier reads its own text, not the note.
        $this->assertSame('What the supplier reads.', ModerationAction::sole()->reason);
        $this->assertNotNull($supplier->suspended_at);
        $this->assertSame(1, AuditLog::where('action', 'supplier.suspended')->count());
        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertNotFound();
    }

    public function test_audit_rows_contain_ids_and_no_reporter_email(): void
    {
        $photo = $this->publicPhoto($this->publicSupplier());
        $this->reportPhoto($photo->ulid, extra: ['reporter_email' => 'secret@example.test'])->assertStatus(202);
        $report = ContentReport::sole();

        $this->actingAs($this->admin)->postJson("/api/v1/admin/reports/{$report->ulid}/action", ['action' => 'remove_item', 'note' => 'Copyright confirmed', 'shown_reason' => 'What the supplier reads.'])->assertOk();

        $log = AuditLog::where('action', 'content_report.actioned')->sole();
        $this->assertSame($report->id, $log->auditable_id);
        $this->assertEquals(['action' => 'remove_item', 'target_type' => 'portfolio_item', 'supplier_id' => $photo->supplier_id, 'portfolio_item_id' => $photo->id, 'resolved_report_ids' => [$report->id]], $log->changes);
        $this->assertSame(1, AuditLog::where('action', 'portfolio.removed')->count());
        foreach (AuditLog::all() as $row) {
            $this->assertStringNotContainsString('secret@example.test', json_encode($row->toArray()));
        }
    }

    public function test_removed_photo_files_leave_the_public_disk_and_no_link_is_returned(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $paths = collect($photo->mediaAsset->variants)->pluck('path');
        $paths->each(fn (string $path) => Storage::disk('public')->put($path, 'webp'));
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $list = "/api/v1/supplier/businesses/{$supplier->ulid}/portfolio";
        $this->assertSame(Storage::disk('public')->url($photo->mediaAsset->variants['card']['path']), $this->actingAs($owner)->getJson($list)->json('data.0.image.card.url'));
        $this->reportPhoto($photo->ulid)->assertStatus(202);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/reports/'.ContentReport::firstOrFail()->ulid.'/action', ['action' => 'remove_item', 'note' => 'No consent', 'shown_reason' => 'What the supplier reads.'])->assertOk();

        $paths->each(function (string $path): void {
            Storage::disk('public')->assertMissing($path);
            Storage::disk('local')->assertExists($path);
        });
        $this->assertSame([], (array) $this->actingAs($owner)->getJson($list)->assertOk()->json('data.0.image'));
        $this->actingAs($this->admin)->getJson('/api/v1/admin/reports?status=actioned')->assertOk()->assertDontSee('card.webp')->assertDontSee('thumb.webp');
    }
}
