<?php

namespace Tests\Feature\Api;

use App\Enums\InquiryStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SupplierInquiryApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    private ConsentText $consent;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);

        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->create();
        $this->supplier->members()->attach($this->owner->id, [
            'role' => SupplierMemberRole::Owner->value,
            'accepted_at' => now(),
        ]);

        $this->consent = ConsentText::create([
            'consent_key' => 'direct_inquiry',
            'version' => '1.0',
            'body' => 'I agree to share my details with this supplier.',
            'body_sha256' => hash('sha256', 'I agree to share my details with this supplier.'),
            'effective_at' => now(),
        ]);
    }

    private function createInquiry(bool $verified = true): SupplierInquiry
    {
        $inquiry = new SupplierInquiry;
        $inquiry->forceFill([
            'supplier_id' => $this->supplier->id,
            'contact_name' => 'Test Customer',
            'contact_email' => 'customer@example.test',
            'message' => 'Please send your available packages.',
            'status' => InquiryStatus::New,
            'consent_text_id' => $this->consent->id,
            'consent_given_at' => now(),
            'contact_verified_at' => $verified ? now() : null,
            'ip_hash' => str_repeat('a', 64),
        ])->save();

        return $inquiry;
    }

    private function url(string $suffix = ''): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.'/inquiries'.$suffix;
    }

    public function test_a_filtered_inquiry_can_be_read_and_moved_to_the_inbox(): void
    {
        $spam = $this->createInquiry();
        $spam->forceFill(['is_spam_flagged' => true])->save();
        $viewer = User::factory()->create();
        $viewer->assignRole('supplier');

        $this->actingAs($viewer)->postJson($this->url("/{$spam->ulid}/inbox"))->assertStatus(404);
        $this->actingAs($this->owner)->getJson($this->url('?filtered=1'))->assertOk()->assertJsonPath('data.*.id', [$spam->ulid])
            ->assertJsonMissingPath('data.0.spam_score');
        $this->patchJson($this->url("/{$spam->ulid}"), ['status' => 'viewed'])->assertNotFound(); // not before it is in the inbox
        $this->postJson($this->url("/{$spam->ulid}/inbox"))->assertOk()->assertJsonPath('data.status', 'new');
        $this->postJson($this->url("/{$spam->ulid}/inbox"))->assertNotFound();
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.*.id', [$spam->ulid])->assertJsonPath('meta.filtered', 0);
        $this->assertSame(1, AuditLog::where('action', 'supplier_inquiry.moved_to_inbox')->count());
    }

    public function test_supplier_inbox_lists_unverified_non_spam_inquiries_and_omits_internal_fields(): void
    {
        $verified = $this->createInquiry();
        $unverified = $this->createInquiry(verified: false);
        $spam = $this->createInquiry();
        $spam->forceFill(['is_spam_flagged' => true])->save();

        $response = $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.contact.email', 'customer@example.test');

        $json = json_encode($response->json());
        $this->assertStringContainsString($verified->ulid, $json);
        $this->assertStringContainsString($unverified->ulid, $json);
        $this->assertStringNotContainsString($spam->ulid, $json);
        $response->assertJsonPath('meta.filtered', 1);
        $this->assertStringNotContainsString('ip_hash', $json);
        $this->assertStringNotContainsString(str_repeat('a', 64), $json);
    }

    public function test_non_members_cannot_read_another_suppliers_inquiries(): void
    {
        $this->createInquiry();
        $stranger = User::factory()->create();
        $stranger->assignRole('supplier');

        $this->actingAs($stranger)->getJson($this->url())->assertNotFound();
    }

    public function test_inquiry_status_moves_forward_and_each_change_is_audited(): void
    {
        $inquiry = $this->createInquiry();

        $this->actingAs($this->owner)->patchJson($this->url('/'.$inquiry->ulid), [
            'status' => 'viewed',
        ])->assertOk()->assertJsonPath('data.status', 'viewed');

        $this->actingAs($this->owner)->patchJson($this->url('/'.$inquiry->ulid), [
            'status' => 'responded',
        ])->assertOk()->assertJsonPath('data.status', 'responded');

        $this->actingAs($this->owner)->patchJson($this->url('/'.$inquiry->ulid), [
            'status' => 'closed',
            'outcome' => 'booked',
        ])->assertOk()->assertJsonPath('data.status', 'closed')
            ->assertJsonPath('data.outcome', 'booked');

        $this->assertDatabaseCount('audit_logs', 3);
        $this->assertSame(3, AuditLog::where('action', 'supplier_inquiry.status_changed')->count());
    }

    public function test_a_suspended_business_cannot_change_an_inquiry_status(): void
    {
        $inquiry = $this->createInquiry();
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended, 'suspended_at' => now()])->save();

        $this->actingAs($this->owner)->patchJson($this->url('/'.$inquiry->ulid), ['status' => 'viewed'])
            ->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->assertSame(InquiryStatus::New, $inquiry->fresh()->status);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_invalid_status_transition_and_outcome_before_closing_are_rejected(): void
    {
        $inquiry = $this->createInquiry();

        $this->actingAs($this->owner)->patchJson($this->url('/'.$inquiry->ulid), [
            'status' => 'responded',
        ])->assertUnprocessable()->assertJsonPath('error.details.status.0', 'This inquiry cannot move from its current status to the requested status.');

        $this->actingAs($this->owner)->patchJson($this->url('/'.$inquiry->ulid), [
            'status' => 'viewed',
            'outcome' => 'booked',
        ])->assertUnprocessable()->assertJsonPath('error.details.outcome.0', 'An outcome can only be recorded when closing an inquiry.');
    }

    public function test_marking_viewed_again_changes_nothing(): void
    {
        $inquiry = $this->createInquiry();
        $url = $this->url('/'.$inquiry->ulid);

        $this->actingAs($this->owner)->patchJson($url, ['status' => 'viewed'])->assertOk()->assertJsonPath('data.status', 'viewed');
        $this->patchJson($url, ['status' => 'responded'])->assertOk();
        $this->patchJson($url, ['status' => 'viewed'])->assertOk()->assertJsonPath('data.status', 'responded');

        $this->assertSame(2, AuditLog::where('action', 'supplier_inquiry.status_changed')->count());
    }

    public function test_an_open_inquiry_closes_in_one_step_with_an_outcome(): void
    {
        $viewed = $this->createInquiry();
        $this->actingAs($this->owner)->patchJson($this->url('/'.$viewed->ulid), ['status' => 'viewed'])->assertOk();

        // Not replied: the response rate stays honest.
        $this->patchJson($this->url('/'.$viewed->ulid), ['status' => 'closed', 'outcome' => 'not_booked'])
            ->assertOk()->assertJsonPath('data.status', 'closed')->assertJsonPath('data.outcome', 'not_booked');
        $this->assertNull($viewed->fresh()->responded_at);

        // From "new" too, without passing through "viewed" first.
        $new = $this->createInquiry();
        $this->patchJson($this->url('/'.$new->ulid), ['status' => 'closed', 'outcome' => 'booked'])
            ->assertOk()->assertJsonPath('data.status', 'closed');
        $this->assertNotNull($new->fresh()->viewed_at);
        $this->assertNull($new->fresh()->responded_at);

        $this->patchJson($this->url('/'.$new->ulid), ['status' => 'closed'])->assertUnprocessable();
    }

    public function test_supplier_can_read_an_unverified_inquiry_by_identifier(): void
    {
        $inquiry = $this->createInquiry(verified: false);

        $this->actingAs($this->owner)->getJson($this->url('/'.$inquiry->ulid))
            ->assertOk()->assertJsonPath('data.id', $inquiry->ulid);
    }
}
