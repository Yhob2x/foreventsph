<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierVerification;
use App\Models\User;
use App\Services\Suppliers\SupplierProfileService;
use App\Support\Suppliers\FacebookMessengerUrl;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

class SupplierVerificationApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        Storage::fake('local');

        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->create();
        $this->supplier->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
    }

    private function supplierUrl(string $suffix = ''): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.$suffix;
    }

    private function adminUrl(string $suffix = ''): string
    {
        return '/api/v1/admin'.$suffix;
    }

    private function verification(array $overrides = []): SupplierVerification
    {
        $record = new SupplierVerification;
        $record->forceFill([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $this->supplier->id,
            'status' => VerificationStatus::Pending,
            'submitted_by_user_id' => $this->owner->id,
            'submitted_at' => now(),
            ...$overrides,
        ])->save();

        return $record;
    }

    public function test_supplier_can_submit_private_business_evidence_file_and_https_link(): void
    {
        $response = $this->actingAs($this->owner)->post($this->supplierUrl('/verification'), [
            'supplier_note' => 'This is our active event business.',
            'evidence' => [
                ['type' => 'business_document', 'file' => UploadedFile::fake()->create('permit.pdf', 300, 'application/pdf'), 'note' => 'Business permit'],
                ['type' => 'business_page', 'url' => 'https://example.com/business-page', 'note' => 'Official business page'],
            ],
        ])->assertCreated()->assertJsonPath('data.status', 'pending');

        $record = SupplierVerification::where('ulid', $response->json('data.id'))->firstOrFail();
        $this->assertCount(2, $record->evidence);
        $this->assertMatchesRegularExpression('/^[0-9A-HJKMNP-TV-Z]{26}$/i', $response->json('data.evidence.0.id'));
        $asset = $record->evidence()->firstOrFail()->mediaAsset;
        $this->assertSame('verification_evidence', $asset->collection->value);
        $this->assertSame('private', $asset->visibility->value);
        Storage::disk('local')->assertExists($asset->path);
        $this->assertDatabaseHas('supplier_verifications', ['id' => $record->id, 'status' => 'pending']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.verification.submitted']);
    }

    public function test_verification_submission_rejects_http_links_invalid_types_and_missing_evidence(): void
    {
        $this->actingAs($this->owner)->postJson($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'business_page', 'url' => 'http://example.com']],
        ])->assertUnprocessable();

        $this->postJson($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'passport', 'url' => 'https://example.com/id']],
        ])->assertUnprocessable();

        $details = $this->post($this->supplierUrl('/verification'), ['evidence' => [
            ['type' => 'business_document', 'file' => UploadedFile::fake()->create('permit.pdf', 10241, 'application/pdf')],
            ['type' => 'business_document', 'file' => UploadedFile::fake()->create('permit.docx', 10, 'application/msword')],
            // PHP itself refused it (upload_max_filesize).
            ['type' => 'business_document', 'file' => new UploadedFile(__FILE__, 'big.pdf', 'application/pdf', UPLOAD_ERR_INI_SIZE, true)],
        ]], ['Accept' => 'application/json'])->assertUnprocessable()->json('error.details');
        $this->assertSame(['The file in proof 1 is larger than 10 MB. Choose a smaller file.'], $details['evidence.0.file']);
        $this->assertSame(['The file in proof 2 must be a PDF, JPG, PNG or WebP.'], $details['evidence.1.file']);
        $this->assertSame(['The file in proof 3 could not be uploaded. Choose a file of 10 MB or smaller, or try again.'], $details['evidence.2.file']);

        $this->postJson($this->supplierUrl('/verification'), ['evidence' => []])->assertUnprocessable();
        $this->assertDatabaseCount('supplier_verifications', 0);
        $this->assertDatabaseCount('media_assets', 0);
    }

    public function test_only_supplier_owner_can_submit_verification(): void
    {
        $staff = User::factory()->create();
        $staff->assignRole('supplier');
        $this->supplier->members()->attach($staff->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => now()]);

        $this->actingAs($staff)->post($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'business_page', 'url' => 'https://example.com']],
        ])->assertNotFound();

        $this->assertDatabaseCount('supplier_verifications', 0);
        $this->assertDatabaseCount('content_reports', 0); // not public yet: an admin reads it before publication
    }

    public function test_a_published_business_that_changes_its_name_or_page_lands_in_the_reports_queue(): void
    {
        $this->supplier->forceFill(['name' => 'Bloom Studio', 'facebook_url' => 'https://www.facebook.com/bloom.studio', 'status' => SupplierStatus::Published])->save();
        $save = fn (array $data) => $this->actingAs($this->owner)->patchJson($this->supplierUrl(), $data)->assertOk();

        $save(['tagline' => 'New tagline', 'name' => 'BLOOM  studio', 'facebook_url' => 'https://m.facebook.com/bloom.studio/']);
        $this->assertDatabaseCount('content_reports', 0);

        $save(['name' => 'Famous Events', 'facebook_url' => 'https://www.facebook.com/impostor.page']);
        $save(['name' => 'Famous Events PH']); // the first report still tells what it was published as
        $report = $this->actingAs($this->admin)->getJson($this->adminUrl('/reports'))->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.reason', 'impersonation')->assertJsonPath('data.0.target.supplier.name', 'Famous Events PH')->json('data.0');
        $this->assertStringContainsString('BLOOM  studio', $report['details']);
        $this->assertStringContainsString('https://m.facebook.com/bloom.studio/', $report['details']);
        $this->assertStringNotContainsString($this->owner->name, $report['details']);

        // Once decided, the next change is a new report. The business itself stays online and unverified.
        $this->postJson($this->adminUrl("/reports/{$report['id']}/dismiss"), ['note' => 'Same owner, new brand'])->assertOk();
        $save(['name' => 'Third Name']);
        $this->assertDatabaseCount('content_reports', 2);
        $this->assertSame(SupplierStatus::Published, $this->supplier->fresh()->status);
        $this->assertDatabaseCount('supplier_verifications', 0);
    }

    public function test_admins_see_other_businesses_with_the_same_or_a_similar_name(): void
    {
        $this->supplier->forceFill(['name' => 'Sulyap Studio', 'facebook_url' => null, 'public_phone' => null])->save();
        foreach (['SULYAP-studio', 'Sulyap Studio Official', 'Sulyap Studlo', 'Sulyáp Studio', 'Bloom Studio', 'Studio'] as $name) {
            Supplier::factory()->create(['name' => $name, 'facebook_url' => null, 'public_phone' => null]);
        }

        $shared = $this->actingAs($this->admin)->getJson($this->adminUrl('/suppliers/'.$this->supplier->ulid))->assertOk()->json('data.shared_contacts');
        $this->assertEqualsCanonicalizing(['SULYAP-studio', 'Sulyap Studio Official', 'Sulyap Studlo', 'Sulyáp Studio'], array_column($shared, 'name'));
        $this->assertSame(['name'], $shared[0]['same']);
    }

    public function test_editors_see_the_verification_status_but_not_the_owners_evidence_or_note(): void
    {
        $editor = User::factory()->create();
        $editor->assignRole('supplier');
        $this->supplier->members()->attach($editor->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);
        $this->actingAs($this->owner)->postJson($this->supplierUrl('/verification'), [
            'supplier_note' => 'Owner-only note.',
            'evidence' => [['type' => 'business_page', 'url' => 'https://example.com/business-page']],
        ])->assertCreated();

        $this->actingAs($editor)->getJson($this->supplierUrl('/verification'))->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.latest.status', 'pending')
            ->assertJsonPath('data.latest.evidence', [])
            ->assertJsonPath('data.latest.supplier_note', null);
        $this->actingAs($this->owner)->getJson($this->supplierUrl('/verification'))->assertOk()
            ->assertJsonCount(1, 'data.latest.evidence')
            ->assertJsonPath('data.latest.supplier_note', 'Owner-only note.');
    }

    public function test_a_non_owner_gets_404_before_validation_on_submit(): void
    {
        $editor = User::factory()->create();
        $editor->assignRole('supplier');
        $this->supplier->members()->attach($editor->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);

        $this->actingAs($editor)->postJson($this->supplierUrl('/verification'), ['evidence' => []])->assertNotFound();
    }

    public function test_publishing_again_keeps_the_first_publication_date(): void
    {
        $location = new Location;
        $location->forceFill(['name' => 'Kabankalan City', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9900000001'])->save();
        $this->supplier->categories()->attach(SupplierCategory::where('is_active', true)->firstOrFail()->id, ['is_primary' => true, 'sort_order' => 0]);
        $this->supplier->serviceAreas()->attach($location->id);
        $this->supplier->forceFill([
            'facebook_url' => 'https://www.facebook.com/test.event.page',
            'status' => SupplierStatus::Unpublished, 'published_at' => '2026-01-05 00:00:00',
        ])->save();

        $this->actingAs($this->admin)->postJson($this->adminUrl('/suppliers/'.$this->supplier->ulid.'/publish'))
            ->assertOk()->assertJsonPath('data.status', 'published');
        $this->assertSame('2026-01-05', $this->supplier->fresh()->published_at->toDateString());
    }

    public function test_admin_can_review_approve_and_revoke_verification_with_audit_trail(): void
    {
        $record = $this->verification();
        $this->actingAs($this->admin)->getJson($this->adminUrl('/verifications'))
            ->assertOk()->assertJsonPath('data.0.id', $record->ulid);
        $this->getJson($this->adminUrl('/verifications/'.$record->ulid))
            ->assertOk()->assertJsonPath('data.status', 'pending');

        $this->postJson($this->adminUrl('/verifications/'.$record->ulid.'/approve'), ['reason' => 'Evidence demonstrates active business operations.'])
            ->assertOk()->assertJsonPath('data.status', 'verified');

        $this->assertSame(VerificationStatus::Verified, $this->supplier->fresh()->verification_status);
        $this->assertNotNull($this->supplier->fresh()->verified_at);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.verification.verified']);

        $this->postJson($this->adminUrl('/verifications/'.$record->ulid.'/revoke'), ['reason' => 'The submitted evidence was later found to be invalid.'])
            ->assertOk()->assertJsonPath('data.status', 'revoked');
        $this->assertSame(VerificationStatus::Revoked, $this->supplier->fresh()->verification_status);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.verification.revoked']);
    }

    public function test_a_new_name_or_facebook_page_sends_a_verified_business_back_to_review(): void
    {
        $verify = function (): void {
            $this->supplier->verifications()->update(['status' => VerificationStatus::Verified]);
            $this->supplier->forceFill(['verification_status' => VerificationStatus::Verified, 'verified_at' => now()])->save();
        };
        $save = fn (User $user, array $data) => $this->actingAs($user)->patchJson($this->supplierUrl(), $data)->assertOk();
        $this->supplier->forceFill(['name' => 'Bloom Studio', 'facebook_url' => 'https://www.facebook.com/bloom.studio'])->save();
        $this->verification();
        $verify();

        // The same business: other fields, letter case, spaces, or another address of the same Page.
        $save($this->owner, ['tagline' => 'Flowers for every event', 'public_phone' => '0917 123 4567', 'name' => 'BLOOM  studio', 'facebook_url' => 'https://m.facebook.com/Bloom.Studio/'])
            ->assertJsonPath('data.verification_status', 'verified');
        $this->assertSame(1, $this->supplier->verifications()->count());
        $save($this->owner, ['name' => 'Bloom Studio', 'facebook_url' => 'https://www.facebook.com/bloom.studio']);

        $this->owner->forceFill(['name' => 'Olivia Owner'])->save();
        $save($this->owner, ['name' => 'Famous Events'])->assertJsonPath('data.verification_status', 'pending');

        $this->assertNull($this->supplier->fresh()->verified_at);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.verification.recheck', 'actor_user_id' => $this->owner->id]);
        $notice = $this->owner->notifications()->sole()->data;
        $this->assertSame('verification.pending', $notice['type']);
        $this->assertStringContainsString('Olivia Owner changed the name', $notice['body']);

        // The admin sees the old and the new identity. A second change keeps the last verified one and adds no second record.
        $save($this->owner, ['name' => 'More Famous Events']);
        $this->assertSame(2, $this->supplier->verifications()->count());
        $id = $this->actingAs($this->admin)->getJson($this->adminUrl('/verifications?status=pending'))->assertOk()->assertJsonCount(1, 'data')->json('data.0.id');
        $record = $this->getJson($this->adminUrl('/verifications/'.$id))->assertOk()
            ->assertJsonPath('data.supplier.name', 'More Famous Events')
            ->assertJsonPath('data.supplier.facebook_url', 'https://www.facebook.com/bloom.studio')->json('data');
        $this->assertStringContainsString('Bloom Studio', $record['supplier_note']);
        $this->postJson($this->adminUrl('/verifications/'.$id.'/approve'))->assertOk()->assertJsonPath('data.status', 'verified');

        $save($this->owner, ['facebook_url' => 'https://www.facebook.com/another.page'])->assertJsonPath('data.verification_status', 'pending');
        $this->assertSame(3, $this->supplier->verifications()->count());
    }

    public function test_admins_see_other_businesses_with_the_same_page_or_phone(): void
    {
        $this->supplier->forceFill(['facebook_url' => 'https://www.facebook.com/bloom.studio', 'public_phone' => '+639171234567'])->save();
        $make = fn (string $name, ?string $page, ?string $phone, array $more = []) => Supplier::factory()->create(['name' => $name, 'facebook_url' => $page, 'public_phone' => $phone, ...$more]);
        $brand = $make('A second brand', 'https://m.facebook.com/BloomStudio/about', '+639171234567');
        $brand->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        // Another owner, or the same person as an editor only, is not "same owner".
        $make('B copycat', 'https://facebook.com/bloom.studio', null, ['status' => SupplierStatus::Suspended])
            ->members()->attach(User::factory()->create()->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $make('C same phone', null, '+639171234567')
            ->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);
        $make('D longer page name', 'https://www.facebook.com/bloom.studio.bacolod', '+639180000000');
        $make('E nothing filled in', null, null);
        $make('F deleted', 'https://www.facebook.com/bloom.studio', null)->delete();
        $record = $this->verification();

        $expected = [['A second brand', ['Facebook link', 'phone'], true], ['B copycat', ['Facebook link'], false], ['C same phone', ['phone'], false]];
        foreach (['/verifications/'.$record->ulid, '/suppliers/'.$this->supplier->ulid] as $path) {
            $shared = $this->actingAs($this->admin)->getJson($this->adminUrl($path))->assertOk()->json('data.shared_contacts');
            $this->assertSame($expected, array_map(fn (array $item) => [$item['name'], $item['same'], $item['same_owner']], $shared), $path);
        }
        $this->supplier->forceFill(['facebook_url' => null, 'public_phone' => null])->save();
        $this->getJson($this->adminUrl('/suppliers/'.$this->supplier->ulid))->assertJsonPath('data.shared_contacts', []);
    }

    public function test_the_same_page_number_is_found_in_every_kind_of_link(): void
    {
        $this->supplier->forceFill(['facebook_url' => 'https://www.facebook.com/people/Bloom/100012345678/', 'public_phone' => null])->save();
        Supplier::factory()->create(['name' => 'A copycat', 'facebook_url' => 'https://www.facebook.com/profile.php?id=100012345678', 'public_phone' => null]);
        Supplier::factory()->create(['name' => 'B longer number', 'facebook_url' => 'https://www.facebook.com/profile.php?id=1000123456789', 'public_phone' => null]);

        $shared = $this->actingAs($this->admin)->getJson($this->adminUrl('/suppliers/'.$this->supplier->ulid))->assertOk()->json('data.shared_contacts');
        $this->assertSame([['A copycat', ['Facebook link']]], array_map(fn (array $item) => [$item['name'], $item['same']], $shared));
    }

    public function test_an_admin_cannot_approve_a_name_or_page_they_did_not_see(): void
    {
        $this->supplier->forceFill(['name' => 'Bloom Studio', 'facebook_url' => 'https://www.facebook.com/bloom.studio'])->save();
        $earlier = $this->verification(['status' => VerificationStatus::NeedsInfo]);
        $record = $this->verification();
        $seen = $this->actingAs($this->admin)->getJson($this->adminUrl('/verifications/'.$record->ulid))->assertOk()
            ->assertJsonPath('data.previous_id', $earlier->ulid)->assertJsonPath('data.is_latest', true)->json('data.supplier');
        $this->getJson($this->adminUrl('/verifications/'.$earlier->ulid))->assertJsonPath('data.previous_id', null)->assertJsonPath('data.is_latest', false);
        $approve = fn (string $name, ?string $page) => $this->actingAs($this->admin)
            ->postJson($this->adminUrl('/verifications/'.$record->ulid.'/approve'), ['seen' => ['name' => $name, 'facebook_url' => $page]]);

        $this->actingAs($this->owner)->patchJson($this->supplierUrl(), ['name' => 'Famous Events'])->assertOk();
        $approve($seen['name'], $seen['facebook_url'])->assertUnprocessable();
        $approve('Famous Events', 'https://www.facebook.com/other.page')->assertUnprocessable();
        $this->assertSame(VerificationStatus::Pending, $record->fresh()->status);
        $approve('Famous Events', $seen['facebook_url'])->assertOk()->assertJsonPath('data.status', 'verified');
    }

    public function test_a_page_link_that_resolves_to_another_page_is_refused(): void
    {
        $this->supplier->forceFill(['facebook_url' => 'https://www.facebook.com/bloom.studio', 'verification_status' => VerificationStatus::Verified])->save();
        foreach (['/../evil.page', '/%2e%2e/evil.page', '/.%2E/evil.page', '/posts/../../evil.page', '/..'] as $path) {
            $this->actingAs($this->owner)->patchJson($this->supplierUrl(), ['facebook_url' => 'https://www.facebook.com/bloom.studio'.$path])
                ->assertUnprocessable()->assertJsonValidationErrors('facebook_url', 'error.details');
            $this->assertNull(FacebookMessengerUrl::fromFacebookUrl('https://www.facebook.com/bloom.studio'.$path), $path);
        }
        $this->assertNull(FacebookMessengerUrl::fromFacebookUrl('https://www.facebook.com/bloom.studio/\\..\\..\\evil.page'));
        $this->assertSame('https://m.me/bloom.studio', FacebookMessengerUrl::fromFacebookUrl('https://www.facebook.com/bloom.studio/about'));
    }

    public function test_an_edit_that_started_before_the_approval_still_starts_a_new_check(): void
    {
        $stale = Supplier::query()->findOrFail($this->supplier->id);
        $this->supplier->forceFill(['verification_status' => VerificationStatus::Verified, 'verified_at' => now()])->save();

        app(SupplierProfileService::class)->update($stale, $this->owner, ['name' => 'Famous Events']);
        $this->assertSame(VerificationStatus::Pending, $this->supplier->fresh()->verification_status);
    }

    public function test_a_business_that_is_not_verified_can_change_its_name_without_a_new_review(): void
    {
        $this->actingAs($this->owner)->patchJson($this->supplierUrl(), ['name' => 'Another Name'])
            ->assertOk()->assertJsonPath('data.verification_status', 'not_submitted');
        $this->assertDatabaseCount('supplier_verifications', 0);
    }

    public function test_request_info_and_rejection_require_reasons_and_supplier_can_resubmit(): void
    {
        $record = $this->verification();
        $this->actingAs($this->admin)->postJson($this->adminUrl('/verifications/'.$record->ulid.'/request-info'), [])
            ->assertUnprocessable();
        $this->postJson($this->adminUrl('/verifications/'.$record->ulid.'/request-info'), ['reason' => 'Please provide a clearer business record.'])
            ->assertOk()->assertJsonPath('data.status', 'needs_info');

        $this->assertSame(VerificationStatus::NeedsInfo, $this->supplier->fresh()->verification_status);
        $this->actingAs($this->owner)->post($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'business_page', 'url' => 'https://example.com/business']],
        ])->assertCreated();
        $this->assertSame(2, SupplierVerification::where('supplier_id', $this->supplier->id)->count());
    }

    public function test_only_latest_verification_submission_can_be_decided(): void
    {
        $older = $this->verification(['status' => VerificationStatus::NeedsInfo]);
        $this->supplier->forceFill(['verification_status' => VerificationStatus::NeedsInfo])->save();

        $response = $this->actingAs($this->owner)->post($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'business_page', 'url' => 'https://example.com/new-business-page']],
        ])->assertCreated();
        $latest = SupplierVerification::where('ulid', $response->json('data.id'))->firstOrFail();

        $this->actingAs($this->admin)->getJson($this->adminUrl('/verifications?status=needs_info'))
            ->assertOk()->assertJsonCount(0, 'data');
        $this->postJson($this->adminUrl('/verifications/'.$older->ulid.'/approve'))
            ->assertUnprocessable();
        $this->assertSame(VerificationStatus::Pending, $latest->fresh()->status);
        $this->assertSame(VerificationStatus::Pending, $this->supplier->fresh()->verification_status);
    }

    public function test_admin_can_download_evidence_only_through_protected_endpoint(): void
    {
        $file = UploadedFile::fake()->create('record.pdf', 100, 'application/pdf');
        $response = $this->actingAs($this->owner)->post($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'business_document', 'file' => $file]],
        ])->assertCreated();
        $recordId = $response->json('data.id');
        $record = SupplierVerification::where('ulid', $recordId)->firstOrFail();
        $evidence = $record->evidence()->firstOrFail();

        $this->actingAs($this->owner)->get($this->adminUrl('/verifications/'.$record->ulid.'/evidence/'.$evidence->ulid.'/download'))
            ->assertForbidden();
        $this->actingAs($this->admin)->get($this->adminUrl('/verifications/'.$record->ulid.'/evidence/'.$evidence->ulid.'/download'))
            ->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.verification.evidence_downloaded']);
    }

    public function test_admin_can_remove_an_evidence_item_with_a_reason(): void
    {
        $response = $this->actingAs($this->owner)->post($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'business_document', 'file' => UploadedFile::fake()->create('record.pdf', 100, 'application/pdf')]],
        ])->assertCreated();

        $record = SupplierVerification::where('ulid', $response->json('data.id'))->firstOrFail();
        $item = $record->evidence()->with('mediaAsset')->firstOrFail();
        $asset = $item->mediaAsset;
        Storage::disk('local')->assertExists($asset->path);

        $this->actingAs($this->admin)->deleteJson($this->adminUrl('/verifications/'.$record->ulid.'/evidence/'.$item->ulid), [
            'reason' => 'This file is unrelated and must be removed.',
        ])->assertNoContent();

        $this->assertDatabaseMissing('supplier_verification_evidence', ['id' => $item->id]);
        $this->assertDatabaseMissing('media_assets', ['id' => $asset->id]);
        Storage::disk('local')->assertMissing($asset->path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.verification.evidence_removed']);
    }

    public function test_verification_evidence_is_purged_after_retention_period_unless_disputed(): void
    {
        $response = $this->actingAs($this->owner)->post($this->supplierUrl('/verification'), [
            'evidence' => [['type' => 'business_document', 'file' => UploadedFile::fake()->create('record.pdf', 100, 'application/pdf')]],
        ])->assertCreated();

        $record = SupplierVerification::where('ulid', $response->json('data.id'))->firstOrFail();
        $asset = $record->evidence()->firstOrFail()->mediaAsset;
        $record->forceFill(['status' => VerificationStatus::Verified, 'evidence_purge_after' => today()->subDay()])->save();
        $record->refresh();
        Storage::disk('local')->assertExists($asset->path);

        $this->artisan('verification:evidence-purge')->assertSuccessful();

        $this->assertDatabaseMissing('supplier_verification_evidence', ['supplier_verification_id' => $record->id]);
        $this->assertDatabaseMissing('media_assets', ['id' => $asset->id]);
        Storage::disk('local')->assertMissing($asset->path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.verification.evidence_purged']);
    }

    public function test_publication_is_independent_of_verification_and_admin_must_approve(): void
    {
        $category = SupplierCategory::where('is_active', true)->firstOrFail();
        $location = new Location;
        $location->forceFill([
            'name' => 'Kabankalan City', 'slug' => 'kabankalan-city', 'type' => LocationType::City,
            'is_active' => true, 'psgc_code' => '9900000001',
        ])->save();
        $this->supplier->categories()->attach($category->id, ['is_primary' => true, 'sort_order' => 0]);
        $this->supplier->serviceAreas()->attach($location->id);

        // Owner decision 2026-12-20: no Facebook link, no publication (Messenger is the inquiry channel).
        $this->actingAs($this->owner)->postJson($this->supplierUrl('/submit-for-review'))
            ->assertUnprocessable()->assertJsonValidationErrors('facebook_url', 'error.details');
        $this->supplier->forceFill(['facebook_url' => 'https://www.facebook.com/test.event.page'])->save();

        // Owner decision 2026-12-30: a profile picture and a cover photo. One still processing does not count.
        $this->actingAs($this->owner)->postJson($this->supplierUrl('/submit-for-review'))
            ->assertUnprocessable()->assertJsonValidationErrors('photos', 'error.details');
        $processing = $this->profileImages($this->supplier)->cover()->sole();
        $processing->forceFill(['processing_status' => 'processing'])->save();
        $this->actingAs($this->owner)->postJson($this->supplierUrl('/submit-for-review'))
            ->assertUnprocessable()->assertJsonValidationErrors('photos', 'error.details');
        $this->assertSame(SupplierStatus::Draft, $this->supplier->fresh()->status);
        $processing->forceFill(['processing_status' => 'ready'])->save();

        $this->actingAs($this->owner)->postJson($this->supplierUrl('/submit-for-review'))
            ->assertOk()->assertJsonPath('data.status', 'pending_review');

        $this->assertSame(VerificationStatus::NotSubmitted, $this->supplier->fresh()->verification_status);
        $this->actingAs($this->admin)->postJson($this->adminUrl('/suppliers/'.$this->supplier->ulid.'/publish'))
            ->assertOk()->assertJsonPath('data.status', 'published');
        $this->assertSame(SupplierStatus::Published, $this->supplier->fresh()->status);
        $this->assertSame(VerificationStatus::NotSubmitted, $this->supplier->fresh()->verification_status);
    }

    public function test_publication_review_shows_the_longest_wait_first_and_searches_by_name(): void
    {
        $make = fn (string $name, string $status, int $daysAgo) => Supplier::factory()->create(['name' => $name, 'status' => $status, 'submitted_at' => now()->subDays($daysAgo)]);
        $make('Newest Lens', 'pending_review', 1);
        $make('Oldest Lens', 'pending_review', 9);
        $make('Middle Florals', 'pending_review', 5);
        $make('Old Unpublished', 'unpublished', 9);
        $make('New Unpublished', 'unpublished', 1);
        $names = fn (string $query) => array_column($this->actingAs($this->admin)->getJson($this->adminUrl('/suppliers?'.$query))->assertOk()->json('data'), 'name');

        $this->assertSame(['Oldest Lens', 'Middle Florals', 'Newest Lens'], $names('status=pending_review'));
        $this->assertSame(['New Unpublished', 'Old Unpublished'], $names('status=unpublished'));
        $this->assertSame(['Oldest Lens', 'Newest Lens'], $names('status=pending_review&q=lens'));
        $this->assertSame([], $names('status=pending_review&q=%25'));
    }

    public function test_verification_review_shows_the_longest_wait_first_and_searches_by_name(): void
    {
        $make = function (string $name, VerificationStatus $status, int $daysAgo): void {
            $supplier = Supplier::factory()->create(['name' => $name]);
            $this->verification(['supplier_id' => $supplier->id, 'status' => $status, 'submitted_at' => now()->subDays($daysAgo)]);
        };
        $make('Newest Lens', VerificationStatus::Pending, 1);
        $make('Oldest Lens', VerificationStatus::Pending, 9);
        $make('Middle Florals', VerificationStatus::Pending, 5);
        $make('Old Verified', VerificationStatus::Verified, 9);
        $make('New Verified', VerificationStatus::Verified, 1);
        $names = fn (string $query) => array_column(array_column($this->actingAs($this->admin)->getJson($this->adminUrl('/verifications?'.$query))->assertOk()->json('data'), 'supplier'), 'name');

        $this->assertSame(['Oldest Lens', 'Middle Florals', 'Newest Lens'], $names('status=pending'));
        $this->assertSame(['New Verified', 'Old Verified'], $names('status=verified'));
        $this->assertSame(['Oldest Lens', 'Newest Lens'], $names('status=pending&q=lens'));
        $this->assertSame([], $names('status=pending&q=%25'));
    }

    public function test_publication_review_names_what_keeps_a_published_business_invisible(): void
    {
        $this->supplier->forceFill(['status' => SupplierStatus::Published, 'facebook_url' => 'https://www.facebook.com/test.event.page'])->save();
        $category = SupplierCategory::where('is_active', true)->firstOrFail();
        $this->supplier->categories()->attach($category->id, ['is_primary' => true, 'sort_order' => 0]);
        $url = $this->adminUrl('/suppliers/'.$this->supplier->ulid);

        $this->actingAs($this->admin)->getJson($url)->assertOk()->assertJsonPath('data.missing_for_visibility', ['an active service area']);
        $location = Location::create(['name' => 'Kabankalan City', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9900000001']);
        $this->supplier->serviceAreas()->attach($location->id);
        $this->getJson($url)->assertJsonPath('data.missing_for_visibility', []);

        $category->update(['is_active' => false]);
        $this->supplier->forceFill(['facebook_url' => null])->save();
        $this->getJson($this->adminUrl('/suppliers?status=published'))->assertJsonPath('data.0.missing_for_visibility', ['an active category', 'a Facebook link']);
        // Only "published" promises visibility.
        $this->supplier->forceFill(['status' => SupplierStatus::Unpublished])->save();
        $this->getJson($url)->assertJsonPath('data.missing_for_visibility', []);
    }

    public function test_admin_permissions_are_enforced_and_audit_log_viewer_is_restricted(): void
    {
        $this->actingAs($this->owner)->getJson($this->adminUrl('/verifications'))->assertForbidden();
        $this->actingAs($this->owner)->getJson($this->adminUrl('/audit-logs'))->assertForbidden();
        $this->actingAs($this->admin)->getJson($this->adminUrl('/audit-logs'))->assertOk();
    }
}
