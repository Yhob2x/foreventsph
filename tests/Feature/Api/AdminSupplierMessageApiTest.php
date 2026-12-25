<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\AuditLog;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\SupplierMessage;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Admin email to suppliers (WP-2.7a). */
class AdminSupplierMessageApiTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('admin');
    }

    private function supplier(array $attributes = [], ?User $member = null): Supplier
    {
        $supplier = Supplier::factory()->create($attributes);
        $supplier->members()->attach(($member ?? User::factory()->create())->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return $supplier;
    }

    private function recipientCount(array $query): int
    {
        return $this->actingAs($this->admin)->getJson('/api/v1/admin/supplier-messages/count?'.http_build_query($query))
            ->assertOk()->json('data.recipients');
    }

    public function test_guest_401_and_non_admin_403(): void
    {
        $this->getJson('/api/v1/admin/supplier-messages/suppliers?q=ab')->assertUnauthorized();
        $this->getJson('/api/v1/admin/supplier-messages/count?audience=all')->assertUnauthorized();
        $this->postJson('/api/v1/admin/supplier-messages', [])->assertUnauthorized();

        $user = User::factory()->create();
        $this->actingAs($user)->getJson('/api/v1/admin/supplier-messages/suppliers?q=ab')->assertForbidden();
        $this->actingAs($user)->getJson('/api/v1/admin/supplier-messages/count?audience=all')->assertForbidden();
        $this->actingAs($user)->postJson('/api/v1/admin/supplier-messages', [])->assertForbidden();
    }

    public function test_count_per_audience(): void
    {
        $this->supplier();
        $this->supplier(['verification_status' => VerificationStatus::Pending, 'status' => SupplierStatus::PendingReview]);
        $this->supplier(['verification_status' => VerificationStatus::NeedsInfo, 'status' => SupplierStatus::PendingReview]);
        $this->supplier(['verification_status' => VerificationStatus::Verified, 'status' => SupplierStatus::Published]);

        $this->assertSame(4, $this->recipientCount(['audience' => 'all']));
        $this->assertSame(2, $this->recipientCount(['audience' => 'verification_pending']));
        $this->assertSame(1, $this->recipientCount(['audience' => 'verified']));
        $this->assertSame(1, $this->recipientCount(['audience' => 'draft']));
    }

    public function test_category_and_area_narrow_the_audience(): void
    {
        Notification::fake();
        $this->seed(SupplierCategorySeeder::class);
        $photo = SupplierCategory::where('slug', 'photography')->firstOrFail();
        $province = $this->location('Negros Occidental', 'negros-occidental', LocationType::Province);
        $kabankalan = $this->location('City of Kabankalan', 'kabankalan-city', LocationType::City, $province);
        $bacolod = $this->location('City of Bacolod', 'bacolod-city', LocationType::City, $province);

        $inKabankalan = User::factory()->create();
        $a = $this->supplier([], $inKabankalan);
        $a->categories()->attach($photo->id, ['is_primary' => true, 'sort_order' => 0]);
        $a->serviceAreas()->attach($kabankalan->id);
        $b = $this->supplier();
        $b->categories()->attach($photo->id, ['is_primary' => true, 'sort_order' => 0]);
        $b->serviceAreas()->attach($bacolod->id);
        $this->supplier()->serviceAreas()->attach($kabankalan->id);

        $this->assertSame(2, $this->recipientCount(['audience' => 'all', 'category' => 'photography']));
        $this->assertSame(2, $this->recipientCount(['audience' => 'all', 'location' => 'kabankalan-city']));
        $this->assertSame(1, $this->recipientCount(['audience' => 'all', 'category' => 'photography', 'location' => 'kabankalan-city']));
        $this->assertSame(3, $this->recipientCount(['audience' => 'all', 'location' => 'negros-occidental']));
        $this->assertSame(0, $this->recipientCount(['audience' => 'verified', 'location' => 'kabankalan-city']));

        $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', [
            'audience' => 'all', 'category' => 'photography', 'location' => 'kabankalan-city', 'subject' => 'Hi', 'body' => 'Hello',
        ])->assertStatus(202)->assertJsonPath('data.recipients', 1);
        Notification::assertSentTo($inKabankalan, SupplierMessage::class);
        $this->assertEquals(['audience' => 'all', 'category' => 'photography', 'location' => 'kabankalan-city', 'subject' => 'Hi', 'recipients' => 1],
            AuditLog::where('action', 'suppliers.messaged')->sole()->changes);

        $this->actingAs($this->admin)->getJson('/api/v1/admin/supplier-messages/count?audience=all&category=nope')->assertUnprocessable();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/supplier-messages/count?audience=all&location=nope')->assertUnprocessable();
    }

    private function location(string $name, string $slug, LocationType $type, ?Location $parent = null): Location
    {
        $location = new Location;
        $location->forceFill(['name' => $name, 'slug' => $slug, 'type' => $type, 'is_active' => true,
            'psgc_code' => (string) random_int(1000000000, 9999999999), 'parent_id' => $parent?->id])->save();

        return $location;
    }

    public function test_send_queues_one_notification_per_user(): void
    {
        Notification::fake();
        $owner = User::factory()->create();
        $this->supplier(['verification_status' => VerificationStatus::Verified], $owner);
        $this->supplier(['verification_status' => VerificationStatus::Verified], $owner);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', [
            'audience' => 'verified', 'subject' => 'Hi', 'body' => 'Hello there',
        ])->assertStatus(202)->assertJsonPath('data.recipients', 1);

        Notification::assertSentToTimes($owner, SupplierMessage::class, 1);
    }

    public function test_an_admin_can_send_ten_messages_an_hour_and_a_refused_one_does_not_count(): void
    {
        Notification::fake();
        $this->supplier(['verification_status' => VerificationStatus::Verified], User::factory()->create());
        $send = fn (string $subject) => $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', ['audience' => 'verified', 'subject' => $subject, 'body' => 'Hello there']);
        $send('')->assertUnprocessable();
        foreach (range(1, 10) as $i) {
            $send("Notice {$i}")->assertStatus(202);
        }
        $send('Notice 11')->assertStatus(429);
    }

    public function test_one_supplier_audience_reaches_only_that_supplier(): void
    {
        Notification::fake();
        $target = User::factory()->create();
        $supplier = $this->supplier([], $target);
        $other = User::factory()->create();
        $this->supplier([], $other);

        $this->assertSame(1, $this->recipientCount(['audience' => 'supplier', 'supplier' => $supplier->ulid]));
        $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', [
            'audience' => 'supplier', 'supplier' => $supplier->ulid, 'subject' => 'Hi', 'body' => 'Hello',
        ])->assertStatus(202);

        Notification::assertSentTo($target, SupplierMessage::class);
        Notification::assertNotSentTo($other, SupplierMessage::class);
        $this->assertSame($supplier->id, AuditLog::where('action', 'suppliers.messaged')->sole()->auditable_id);
    }

    public function test_inactive_users_and_deleted_suppliers_excluded(): void
    {
        $this->supplier([], User::factory()->create(['status' => 'suspended']));
        $this->supplier()->delete();

        $this->assertSame(0, $this->recipientCount(['audience' => 'all']));
    }

    public function test_supplier_audience_requires_valid_supplier(): void
    {
        Notification::fake();
        $deleted = $this->supplier();
        $deleted->delete();

        foreach ([[], ['supplier' => '01jzzzzzzzzzzzzzzzzzzzzzzz'], ['supplier' => $deleted->ulid]] as $extra) {
            $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', [
                'audience' => 'supplier', 'subject' => 'Hi', 'body' => 'Hello', ...$extra,
            ])->assertUnprocessable()->assertJsonValidationErrors('supplier', 'error.details');
        }

        Notification::assertNothingSent();
    }

    public function test_zero_recipients_is_422_and_not_audited(): void
    {
        Notification::fake();

        $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', [
            'audience' => 'verified', 'subject' => 'Hi', 'body' => 'Hello',
        ])->assertUnprocessable()->assertJsonValidationErrors('audience', 'error.details');

        Notification::assertNothingSent();
        $this->assertSame(0, AuditLog::where('action', 'suppliers.messaged')->count());
    }

    public function test_send_is_audited_without_addresses(): void
    {
        Notification::fake();
        $this->supplier(['verification_status' => VerificationStatus::Verified]);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', [
            'audience' => 'verified', 'subject' => 'Hi', 'body' => 'Hello',
        ])->assertStatus(202);

        $log = AuditLog::where('action', 'suppliers.messaged')->sole();
        $this->assertSame($this->admin->id, $log->actor_user_id);
        $this->assertEquals(['audience' => 'verified', 'subject' => 'Hi', 'recipients' => 1], $log->changes);
    }

    public function test_validation_limits(): void
    {
        $this->supplier();
        $send = fn (array $data) => $this->actingAs($this->admin)->postJson('/api/v1/admin/supplier-messages', ['audience' => 'all', 'subject' => 'Hi', 'body' => 'Hello', ...$data]);

        $send(['subject' => str_repeat('a', 151)])->assertUnprocessable()->assertJsonValidationErrors('subject', 'error.details');
        $send(['body' => str_repeat('a', 5001)])->assertUnprocessable()->assertJsonValidationErrors('body', 'error.details');
        $send(['subject' => ''])->assertUnprocessable()->assertJsonValidationErrors('subject', 'error.details');
        $send(['audience' => 'everyone'])->assertUnprocessable()->assertJsonValidationErrors('audience', 'error.details');
        $this->actingAs($this->admin)->getJson('/api/v1/admin/supplier-messages/count?audience=everyone')->assertUnprocessable();
    }

    public function test_search_returns_max_10_by_name(): void
    {
        foreach (range(1, 12) as $i) {
            $this->supplier(['name' => sprintf('Lens Studio %02d', $i), 'slug' => "lens-studio-{$i}"]);
        }
        $this->supplier(['name' => 'Bloom Florals', 'slug' => 'bloom-florals']);

        $data = $this->actingAs($this->admin)->getJson('/api/v1/admin/supplier-messages/suppliers?q=lens')->assertOk()->json('data');

        $this->assertCount(10, $data);
        $this->assertSame('Lens Studio 01', $data[0]['name']);
        $this->assertSame(['id', 'slug', 'name'], array_keys($data[0]));
        $this->actingAs($this->admin)->getJson('/api/v1/admin/supplier-messages/suppliers?q=l')->assertUnprocessable();
    }

    public function test_mail_renders_body_as_text(): void
    {
        $html = (string) (new SupplierMessage('Subject', "<b>x</b>\n\nSecond paragraph"))->toMail(User::factory()->make())->render();

        $this->assertStringContainsString('&lt;b&gt;x&lt;/b&gt;', $html);
        $this->assertStringNotContainsString('<b>x</b>', $html);
        $this->assertStringContainsString('Second paragraph', $html);
        $this->assertStringContainsString('foreventsPh', $html);
    }

    public function test_mail_body_is_not_markdown(): void
    {
        $mail = (new SupplierMessage('Subject', "[click](https://evil.test)\n# heading\n![img](https://evil.test/p.png)\nline1\nline2"))->toMail(User::factory()->make());
        $html = (string) $mail->render();

        $this->assertStringNotContainsString('href="https://evil.test"', $html);
        $this->assertStringNotContainsString('<h1', $html);
        $this->assertStringNotContainsString('<img src="https://evil.test', $html);
        $this->assertStringContainsString('[click](https://evil.test)', $html);
        $this->assertMatchesRegularExpression('/line1<br\s*\/?>\s*line2/', $html);
    }
}
