<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\ModerationAction;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Moderation\PortfolioModerationService;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Auth\GoogleIdToken;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Mockery\MockInterface;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Reasons for decisions against a business or account, and one review request for each (O-05, BR-316, BR-317). */
class ModerationReviewApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private const ASK = ['message' => 'Please look again, we fixed this.'];

    private User $admin;

    private User $owner;

    private User $editor;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        [$this->admin, $this->owner, $this->editor] = User::factory()->count(3)->create()->all();
        $this->admin->forceFill(['name' => 'Ada Admin'])->save();
        $this->admin->assignRole('admin');
        $this->owner->assignRole('supplier');
        $this->editor->assignRole('supplier');
        $this->supplier = $this->publicSupplier(attributes: ['name' => 'Bloom Studio', 'facebook_url' => 'https://www.facebook.com/bloom.studio']);
        $this->supplier->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->supplier->members()->attach($this->editor->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);
    }

    private function url(string $path = ''): string
    {
        return '/api/v1/supplier/businesses/'.$this->supplier->ulid.$path;
    }

    private function admin(string $action, string $reason = 'Photos are from another business.'): TestResponse
    {
        return $this->actingAs($this->admin)->postJson("/api/v1/admin/suppliers/{$this->supplier->ulid}/{$action}", ['reason' => $reason]);
    }

    private function ask(User $user, ModerationAction $action): TestResponse
    {
        return $this->actingAs($user)->postJson($this->url("/decisions/{$action->ulid}/review"), self::ASK);
    }

    private function queue(): TestResponse
    {
        return $this->actingAs($this->admin)->getJson('/api/v1/admin/review-requests')->assertOk();
    }

    public function test_a_suspended_owner_reads_the_reason_asks_once_and_is_reinstated(): void
    {
        $this->admin('suspend')->assertOk();
        $this->actingAs($this->editor)->getJson($this->url())->assertOk()->assertJsonCount(1, 'data.decisions')
            ->assertJsonPath('data.decisions.0.type', 'business_suspended')
            ->assertJsonPath('data.decisions.0.reason', 'Photos are from another business.')
            ->assertJsonPath('data.decisions.0.can_ask_review', true)->assertDontSee('Ada Admin');

        $action = ModerationAction::sole();
        $this->ask($this->editor, $action)->assertForbidden();
        $this->ask(User::factory()->create()->assignRole('supplier'), $action)->assertNotFound();
        $this->actingAs($this->owner)->postJson($this->url("/decisions/{$action->ulid}/review"), ['message' => 'short'])->assertUnprocessable();
        $this->ask($this->owner, $action)->assertOk()->assertJsonPath('data.decisions.0.review.message', self::ASK['message'])
            ->assertJsonPath('data.decisions.0.can_ask_review', false);
        $this->ask($this->owner, $action)->assertConflict()->assertJsonPath('error.code', 'REVIEW_NOT_AVAILABLE');
        $this->assertSame(1, AuditLog::where('action', 'moderation.review_requested')->count());

        $this->queue()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.supplier.name', 'Bloom Studio')->assertJsonPath('data.0.decided_by', 'Ada Admin');
        // Reinstating closes the request. The business is still offline, so it gets the new reason and a new request.
        $this->admin('reinstate', 'You are right, an admin will publish it.')->assertOk();
        $this->queue()->assertJsonPath('meta.total', 0);
        $this->actingAs($this->owner)->getJson($this->url())->assertJsonCount(1, 'data.decisions')
            ->assertJsonPath('data.decisions.0.type', 'business_unpublished')->assertJsonPath('data.decisions.0.can_ask_review', true);
        $this->ask($this->owner, $action)->assertConflict()->assertJsonPath('error.code', 'REVIEW_NOT_AVAILABLE');
    }

    public function test_an_admin_reinstates_and_publishes_in_one_step(): void
    {
        $url = "/api/v1/admin/suppliers/{$this->supplier->ulid}/reinstate";
        $send = fn (array $seen = []) => $this->actingAs($this->admin)->postJson($url, ['reason' => 'The photos are their own.', 'publish' => true, 'seen' => [...$this->supplier->fresh()->only(['name', 'facebook_url']), ...$seen]]);
        $send()->assertUnprocessable(); // not suspended
        $this->admin('suspend')->assertOk();
        $this->ask($this->owner, ModerationAction::sole())->assertOk();
        $send(['name' => 'Another name'])->assertUnprocessable();
        $this->supplier->forceFill(['facebook_url' => null])->save();
        $send()->assertUnprocessable(); // what a published business needs still counts
        $this->assertSame(SupplierStatus::Suspended, $this->supplier->fresh()->status);

        $this->supplier->forceFill(['facebook_url' => 'https://www.facebook.com/bloom.studio'])->save();
        $send()->assertOk()->assertJsonPath('data.status', 'published');
        $this->assertNull($this->supplier->fresh()->suspended_at);
        $this->queue()->assertJsonPath('meta.total', 0);
        $this->actingAs($this->owner)->getJson($this->url())->assertJsonCount(0, 'data.decisions');
        $this->assertStringContainsString('listed on foreventsPh again', $this->owner->notifications()->get()->firstWhere('data.type', 'supplier.reinstated')->data['body']);
        $this->getJson("/api/v1/suppliers/{$this->supplier->slug}")->assertOk();
    }

    public function test_an_admin_keeps_a_decision_with_an_answer_the_owner_can_read(): void
    {
        $this->admin('unpublish')->assertOk();
        $action = ModerationAction::sole();
        $refuse = fn () => $this->actingAs($this->admin)->postJson("/api/v1/admin/review-requests/{$action->ulid}/refuse", ['answer' => 'The photos are still online.']);
        $refuse()->assertConflict();
        $this->ask($this->owner, $action)->assertOk();
        $this->actingAs($this->owner)->postJson("/api/v1/admin/review-requests/{$action->ulid}/refuse", ['answer' => 'I accept myself.'])->assertForbidden();
        $this->actingAs($this->owner)->getJson('/api/v1/admin/review-requests')->assertForbidden();
        $refuse()->assertNoContent();
        $refuse()->assertConflict()->assertJsonPath('error.code', 'REVIEW_NOT_WAITING');

        $this->queue()->assertJsonPath('meta.total', 0);
        $this->actingAs($this->owner)->getJson($this->url())->assertJsonPath('data.decisions.0.review.answer', 'The photos are still online.')
            ->assertJsonPath('data.decisions.0.can_ask_review', false)->assertDontSee('Ada Admin');
        $this->assertSame('The photos are still online.', AuditLog::where('action', 'moderation.review_refused')->sole()->reason);
        $notice = $this->owner->notifications()->get()->firstWhere('data.type', 'moderation.review_refused');
        $this->assertStringStartsWith('/supplier?business=', $notice->data['link']);
        $this->assertStringNotContainsString('still online', $notice->data['body']);
    }

    public function test_a_rejection_shows_the_reason_and_ends_when_the_owner_submits_again(): void
    {
        $this->supplier->forceFill(['status' => SupplierStatus::PendingReview])->save();
        $this->admin('reject', 'Add photos of your own work.')->assertOk();
        $this->actingAs($this->owner)->getJson($this->url())->assertJsonPath('data.decisions.0.reason', 'Add photos of your own work.')
            ->assertJsonPath('data.decisions.0.can_ask_review', false);
        $this->ask($this->owner, ModerationAction::sole())->assertConflict();
        $this->profileImages($this->supplier);
        app(SupplierVerificationService::class)->submitForPublication($this->supplier->fresh(), $this->owner);
        $this->actingAs($this->owner)->getJson($this->url())->assertJsonPath('data.status', 'pending_review')->assertJsonPath('data.decisions', []);
    }

    public function test_badges_rankings_and_photos_tell_the_supplier_and_end_when_restored(): void
    {
        $photo = $this->publicPhoto($this->supplier);
        $badge = fn (bool $revoked) => $this->actingAs($this->admin)->putJson("/api/v1/admin/suppliers/{$this->supplier->ulid}/badges/active", ['revoked' => $revoked, 'reason' => 'Stock images only.']);
        $badge(true)->assertOk();
        $badge(true)->assertConflict();
        $exclude = fn () => $this->actingAs($this->admin)->postJson('/api/v1/admin/rankings/exclusions', ['slug' => $this->supplier->slug, 'reason' => 'Paid appreciations.']);
        $exclude()->assertOk();
        $exclude()->assertConflict();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/portfolio/{$photo->ulid}/remove", ['reason' => 'Copied photo.'])->assertOk();

        $decisions = $this->actingAs($this->owner)->getJson($this->url())->assertOk()->json('data.decisions');
        $this->assertSame([
            ['photo_removed', 'Garden wedding', 'Copied photo.'], ['rankings_excluded', null, 'Paid appreciations.'], ['badge_removed', 'Active', 'Stock images only.'],
        ], array_map(fn (array $item) => [$item['type'], $item['about'], $item['reason']], $decisions));
        $this->assertEqualsCanonicalizing(['supplier.badge_revoked', 'ranking.supplier_excluded', 'portfolio.removed'], $this->owner->notifications()->get()->pluck('data.type')->all());
        $this->assertStringNotContainsString('Paid appreciations', $this->owner->notifications()->get()->toJson());

        $badge(false)->assertOk();
        $this->actingAs($this->admin)->deleteJson("/api/v1/admin/rankings/exclusions/{$this->supplier->ulid}", ['reason' => 'Checked again.'])->assertOk();
        $this->actingAs($this->owner)->getJson($this->url())->assertJsonCount(1, 'data.decisions');
        // A photo its owner deletes needs no answer any more.
        $this->ask($this->owner, ModerationAction::where('type', 'photo_removed')->sole())->assertOk();
        $this->queue()->assertJsonPath('meta.total', 1);
        // The request names the photo and the business wherever an admin looks.
        $this->assertSame($photo->ulid, $this->queue()->json('data.0.photo_id'));
        $this->assertContains('Bloom Studio', $this->actingAs($this->admin)->getJson('/api/v1/admin/audit-logs?action=moderation.review')->assertOk()->json('data.*.subject'));
        $photo->delete();
        $this->queue()->assertJsonPath('meta.total', 0);
        $this->actingAs($this->owner)->getJson($this->url())->assertJsonCount(0, 'data.decisions');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/review-requests/'.ModerationAction::where('type', 'photo_removed')->sole()->ulid.'/refuse', ['answer' => 'It stays removed.'])->assertConflict();
    }

    public function test_a_photo_without_a_text_is_told_apart_and_a_deleted_one_is_not_explained(): void
    {
        $photo = $this->publicPhoto($this->supplier);
        $photo->forceFill(['caption' => null, 'alt_text' => null, 'created_at' => '2026-12-01 02:30:00'])->save();
        $gone = $this->publicPhoto($this->supplier);
        $gone->delete();
        $service = app(PortfolioModerationService::class);
        $service->remove($photo, $this->admin, 'Reported by Juan.', 'Another photographer owns it.');
        $service->remove($gone, $this->admin, 'Copied photo.');

        $this->actingAs($this->owner)->getJson($this->url())->assertJsonCount(1, 'data.decisions')->assertDontSee('Juan')
            ->assertJsonPath('data.decisions.0.photo_id', $photo->ulid)->assertJsonPath('data.decisions.0.about', 'uploaded 1 Dec 2026, 10:30 AM');
        $bodies = $this->owner->notifications()->get()->pluck('data.body');
        $this->assertCount(1, $bodies->filter(fn (string $body) => str_contains($body, 'on your dashboard')));
        $this->assertCount(2, $bodies);
    }

    public function test_an_owner_who_left_exports_only_their_own_message(): void
    {
        $this->admin('suspend')->assertOk();
        $this->ask($this->owner, ModerationAction::sole())->assertOk();
        $export = fn () => $this->actingAs($this->owner->fresh())->getJson('/api/v1/me/export')->assertOk();
        $export()->assertJsonPath('data.decisions.0.supplier', 'Bloom Studio')->assertJsonPath('data.decisions.0.reason', 'Photos are from another business.');
        $this->supplier->members()->detach($this->owner->id);
        $this->assertSame(['supplier', 'type', 'review'], array_keys($export()->assertJsonPath('data.decisions.0.review.message', self::ASK['message'])->json('data.decisions.0')));
    }

    public function test_a_suspended_person_reads_why_at_sign_in_and_asks_for_a_review_without_a_session(): void
    {
        $customer = User::factory()->create(['email' => 'ana@example.test', 'google_id' => 'g-ana']);
        $customer->assignRole('customer');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/users/{$customer->ulid}/suspend", ['reason' => 'Sent fake inquiries.'])->assertOk();
        $this->app['auth']->forgetGuards();

        $signIn = function (string $sub = 'g-ana'): TestResponse {
            $this->mock(GoogleIdToken::class, fn (MockInterface $mock) => $mock->shouldReceive('verify')->andReturn(['sub' => $sub, 'email' => 'ana@example.test', 'name' => 'Ana']));

            return $this->postJson('/api/v1/auth/google', ['credential' => 'x', 'account_type' => 'customer'])->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');
        };
        $signIn('g-someone-else')->assertDontSee('fake inquiries');
        $url = $signIn()->assertJsonPath('error.details.decision.reason', 'Sent fake inquiries.')->json('error.details.review_url');
        $this->assertGuest();

        $this->postJson(strtok($url, '?'), self::ASK)->assertForbidden();
        $this->postJson($url, self::ASK)->assertOk()->assertJsonPath('data.review.message', self::ASK['message']);
        $this->postJson($url, self::ASK)->assertConflict();
        $this->flushSession();
        $this->queue()->assertJsonPath('data.0.user.name', $customer->name)->assertDontSee('ana@example.test');
        $this->getJson('/api/v1/admin/users?q='.$customer->ulid)->assertJsonPath('meta.total', 1);

        $action = ModerationAction::sole();
        $this->postJson("/api/v1/admin/review-requests/{$action->ulid}/refuse", ['answer' => 'Five suppliers reported this.'])->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $signIn()->assertJsonPath('error.details.decision.review.answer', 'Five suppliers reported this.');

        $this->flushSession();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/users/{$customer->ulid}/reinstate", ['reason' => 'Checked again.'])->assertOk();
        $this->assertNotNull($action->fresh()->lifted_at);
        $this->assertSame('account.reinstated', $customer->notifications()->sole()->data['type']);
        $this->actingAs($customer->fresh())->getJson('/api/v1/me/export')->assertOk()
            ->assertJsonPath('data.decisions.0.reason', 'Sent fake inquiries.')->assertJsonPath('data.decisions.0.review.message', self::ASK['message']);

        $customer->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()->subDays(31)])->save();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertDatabaseCount('moderation_actions', 0);
    }
}
