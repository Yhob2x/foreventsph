<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\AuditLog;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Suppliers\SupplierRecognition;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Levels and badges (recognition audit R-1): earned from recorded data only, members only, never from the plan. */
class SupplierRecognitionApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->owner = User::factory()->create();
        $this->owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->create();
        $this->supplier->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    }

    private function url(): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.'/recognition';
    }

    private function set(array $columns): void
    {
        $this->supplier->forceFill($columns)->saveQuietly();
    }

    private function works(int $count): void
    {
        for ($i = 0; $i < $count; $i++) {
            PortfolioItem::forceCreate([
                'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'item_type' => 'video_link',
                'external_video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'visibility' => 'visible',
                'moderation_status' => 'approved', 'rights_attested_at' => now(),
            ]);
        }
    }

    public function test_an_admin_sees_everything_that_becomes_public_and_who_is_behind_it(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $logo = MediaAsset::forceCreate([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $this->supplier->id, 'collection' => 'logo', 'disk' => 'local', 'path' => 'x/original.jpg', 'visibility' => 'public',
            'mime_type' => 'image/jpeg', 'size_bytes' => 10, 'checksum_sha256' => str_repeat('a', 64), 'processing_status' => 'ready',
            'variants' => ['card' => ['disk' => 'public', 'path' => 'x/card.webp', 'width' => 10, 'height' => 10, 'mime_type' => 'image/webp']],
        ]);
        $this->set(['logo_media_asset_id' => $logo->id, 'address_line' => '12 Rizal St']);
        $this->works(1);

        $data = $this->actingAs($admin)->getJson('/api/v1/admin/suppliers/'.$this->supplier->ulid)->assertOk()
            ->assertJsonPath('data.address_line', '12 Rizal St')->assertJsonPath('data.cover_url', null)->assertJsonPath('data.service_areas', [])
            ->assertJsonPath('data.portfolio.0.video_url', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
            ->assertJsonPath('data.members.0', ['id' => $this->owner->ulid, 'name' => $this->owner->name, 'email' => $this->owner->email, 'role' => 'owner', 'account_status' => 'active'])
            ->json('data');
        $this->assertStringEndsWith('x/card.webp', $data['logo_url']);

        // Search in every status, drafts too.
        $this->set(['status' => SupplierStatus::Draft]);
        $this->getJson('/api/v1/admin/suppliers?q='.urlencode($this->supplier->name))->assertOk()->assertJsonPath('data.*.id', [$this->supplier->ulid]);
    }

    public function test_a_draft_is_a_newcomer_with_no_badges_and_is_told_to_publish(): void
    {
        $this->set(['status' => SupplierStatus::Draft, 'completeness_score' => 80, 'last_activity_at' => null]);

        $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.level', ['number' => 1, 'name' => 'Newcomer'])
            ->assertJsonPath('data.next.name', 'Emerging')
            ->assertJsonPath('data.next.requirements.0', ['key' => 'published', 'label' => 'Profile published', 'met' => false, 'action' => 'publish'])
            ->assertJsonPath('data.next.met', 1)
            ->assertJsonPath('data.badges', [])
            ->assertJsonPath('data.levels', ['Newcomer', 'Emerging', 'Established', 'Professional', 'Elite']);
    }

    public function test_badges_to_earn_list_the_rest_with_their_rule_but_never_new_or_removed_ones(): void
    {
        $this->set(['status' => SupplierStatus::Published, 'published_at' => now()->subDays(200), 'completeness_score' => 100,
            'verification_status' => VerificationStatus::Pending, 'last_activity_at' => now(), 'revoked_badges' => ['active']]);

        $response = $this->actingAs($this->owner)->getJson($this->url())->assertOk();
        $this->assertSame(['complete_profile'], array_column($response->json('data.badges'), 'key'));
        // Active is earned but removed by an admin, New cannot be worked toward: neither is offered as a goal.
        $this->assertSame(['verified', 'one_year'], array_column($response->json('data.to_earn'), 'key'));
        $this->assertSame(SupplierRecognition::BADGES['verified']['description'], $response->json('data.to_earn.0.description'));
    }

    public function test_levels_follow_the_thresholds_and_stop_at_the_first_unmet_one(): void
    {
        $this->set(['status' => SupplierStatus::Published, 'published_at' => now()->subDays(100), 'completeness_score' => 100,
            'verification_status' => VerificationStatus::Verified, 'last_activity_at' => now()]);
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.level.name', 'Established')
            ->assertJsonPath('data.next.name', 'Professional');

        // Professional also needs 180 days, 12 public works and an 80% response rate once the sample is met.
        $this->set(['published_at' => now()->subDays(200), 'response_rate' => null]);
        $this->works(12);
        $next = $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.level.name', 'Established')->json('data.next.requirements');
        $this->assertFalse(collect($next)->firstWhere('key', 'response_rate')['met'], 'No rate below the minimum sample counts as not met.');

        $this->set(['response_rate' => 0.85]);
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.level.name', 'Professional')
            ->assertJsonPath('data.next.name', 'Elite');

        $this->set(['published_at' => now()->subDays(400), 'response_rate' => 0.95]);
        $this->works(12);
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()
            ->assertJsonPath('data.level', ['number' => 5, 'name' => 'Elite'])
            ->assertJsonPath('data.next', null);
    }

    public function test_hidden_or_removed_work_does_not_count_toward_a_level(): void
    {
        $this->set(['status' => SupplierStatus::Published, 'published_at' => now()->subDays(200), 'completeness_score' => 100,
            'verification_status' => VerificationStatus::Verified, 'response_rate' => 0.9, 'last_activity_at' => now()]);
        $this->works(11);
        PortfolioItem::query()->first()->forceFill(['visibility' => 'hidden'])->save();
        $this->works(1);

        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.level.name', 'Established');
    }

    public function test_badges_are_factual_and_verified_comes_first(): void
    {
        $this->set(['status' => SupplierStatus::Published, 'published_at' => now()->subDays(10), 'completeness_score' => 100,
            'verification_status' => VerificationStatus::Verified, 'last_activity_at' => now()->subDays(5)]);
        $keys = array_column($this->actingAs($this->owner)->getJson($this->url())->assertOk()->json('data.badges'), 'key');
        $this->assertSame(['verified', 'complete_profile', 'active', 'newcomer'], $keys);

        // A year on, inactive for 31 days, pending verification: only the time-based badge would remain, and it needs activity too.
        $this->set(['published_at' => now()->subYears(2), 'completeness_score' => 90, 'verification_status' => VerificationStatus::Pending,
            'last_activity_at' => now()->subDays(31)]);
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.badges', []);

        $this->set(['last_activity_at' => now()]);
        $keys = array_column($this->actingAs($this->owner)->getJson($this->url())->assertOk()->json('data.badges'), 'key');
        $this->assertSame(['active', 'one_year'], $keys);
    }

    public function test_an_unpublished_supplier_keeps_no_time_based_badge(): void
    {
        $this->set(['status' => SupplierStatus::Unpublished, 'published_at' => now()->subDays(5), 'last_activity_at' => null]);

        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.badges', []);
    }

    public function test_only_members_see_recognition(): void
    {
        $this->getJson($this->url())->assertUnauthorized();
        $stranger = User::factory()->create();
        $stranger->assignRole('supplier');
        $this->actingAs($stranger)->getJson($this->url())->assertNotFound();
    }

    public function test_an_admin_removes_and_restores_a_badge_with_a_reason_in_the_audit_log(): void
    {
        $this->set(['status' => SupplierStatus::Published, 'published_at' => now()->subDays(5), 'completeness_score' => 100, 'last_activity_at' => now()]);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $url = '/api/v1/admin/suppliers/'.$this->supplier->ulid.'/badges/complete_profile';

        $this->actingAs($admin)->putJson($url, ['revoked' => true, 'reason' => 'no'])->assertUnprocessable();
        $this->actingAs($admin)->putJson($url, ['revoked' => true, 'reason' => 'Photos are stock images.'])->assertOk()
            ->assertJsonPath('data.revoked', true);

        $this->assertSame(['active', 'newcomer'], array_column(app(SupplierRecognition::class)->badges($this->supplier->fresh()), 'key'));
        $this->actingAs($this->owner)->getJson($this->url())->assertOk()->assertJsonPath('data.badges.0.key', 'active');
        $state = collect($this->actingAs($admin)->getJson('/api/v1/admin/suppliers/'.$this->supplier->ulid)->assertOk()->json('data.badges'))->firstWhere('key', 'complete_profile');
        $this->assertSame(['earned' => true, 'revoked' => true, 'revocable' => true], array_intersect_key($state, array_flip(['earned', 'revoked', 'revocable'])));

        $log = AuditLog::where('action', 'supplier.badge_revoked')->sole();
        $this->assertSame($admin->id, $log->actor_user_id);
        $this->assertSame('Photos are stock images.', $log->reason);

        $this->actingAs($admin)->putJson($url, ['revoked' => false, 'reason' => 'Supplier replaced the photos.'])->assertOk();
        $this->assertNull($this->supplier->fresh()->revoked_badges);
        $this->assertSame(1, AuditLog::where('action', 'supplier.badge_restored')->count());
    }

    public function test_verified_cannot_be_removed_here_and_suppliers_cannot_remove_badges(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $base = '/api/v1/admin/suppliers/'.$this->supplier->ulid.'/badges/';

        $this->actingAs($admin)->putJson($base.'verified', ['revoked' => true, 'reason' => 'Use the verification review.'])->assertNotFound();
        $this->actingAs($this->owner)->putJson($base.'active', ['revoked' => true, 'reason' => 'Trying to hide it.'])->assertForbidden();
    }
}
