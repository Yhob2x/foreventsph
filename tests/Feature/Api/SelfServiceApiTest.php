<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\PlatformSetting;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPackage;
use App\Models\SupplierSubscription;
use App\Models\SupplierUnavailableDate;
use App\Models\User;
use App\Services\Billing\FeaturedPlacementService;
use App\Services\Billing\SubscriptionService;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Discovery\SearchQuery;
use App\Support\SystemStatus;
use Database\Seeders\CategoryAttributeSeeder;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** WP-9.20: suppliers do more by themselves, search and paid places stay honest, and admins see only what needs a person. */
class SelfServiceApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private Supplier $studio;

    private User $owner;

    private User $admin;

    private User $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2027-01-20 04:00:00', 'UTC'));
        Storage::fake('local');
        Storage::fake('public');
        $this->setUpMatching();
        $this->studio = $this->supplier('Luna Studio');
        $this->owner = $this->member($this->studio, 'luna@example.test');
        $this->admin = $this->user('admin', 'ana@example.test');
        $this->root = $this->user('super_admin', 'root@example.test');
    }

    private function base(?Supplier $supplier = null): string
    {
        return '/api/v1/supplier/businesses/'.($supplier ?? $this->studio)->ulid;
    }

    private function as(User $user): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this->actingAs($user->fresh());
    }

    /** @return array{0: Supplier, 1: User} a draft with everything a submission needs */
    private function draft(string $name): array
    {
        $supplier = $this->supplier($name, ['status' => 'draft', 'published_at' => null, 'verification_status' => 'not_submitted', 'facebook_url' => 'https://www.facebook.com/'.Str::slug($name, '.')]);
        foreach (['a', 'b', 'c'] as $i) {
            $this->publicPhoto($supplier)->mediaAsset->forceFill(['checksum_sha256' => hash('sha256', $name.$i)])->save();
        }

        return [$supplier, $this->member($supplier, Str::slug($name).'@example.test')];
    }

    private function automatic(bool $on = true): void
    {
        $this->as($this->root)->putJson('/api/v1/admin/publication-settings', ['automatic' => $on])->assertOk()->assertJsonPath('data.publication.automatic', $on);
    }

    // Publication

    public function test_a_submission_waits_for_an_admin_unless_automatic_publishing_is_on(): void
    {
        [$first, $firstOwner] = $this->draft('First Studio');
        $this->as($firstOwner)->postJson($this->base($first).'/submit-for-review')->assertOk()->assertJsonPath('data.status', 'pending_review');

        $this->as($this->admin)->putJson('/api/v1/admin/publication-settings', ['automatic' => true])->assertForbidden();
        $this->automatic();
        [$second, $secondOwner] = $this->draft('Second Studio');
        $this->as($secondOwner)->postJson($this->base($second).'/submit-for-review')->assertOk()->assertJsonPath('data.status', 'published');
        $this->getJson('/api/v1/suppliers/'.$second->slug)->assertOk();
        $this->assertSame('not_submitted', $second->fresh()->verification_status->value, 'Going online is not a verification.');
        $log = AuditLog::query()->where('action', 'supplier.published')->where('auditable_id', $second->id)->sole();
        $this->assertSame([null, 'system'], [$log->actor_user_id, $log->actor_role]);
        $this->assertSame(1, AuditLog::query()->where('action', 'platform_setting.publication_updated')->count());
        $this->as($this->admin)->getJson('/api/v1/admin/system-status')->assertOk()->assertJsonPath('data.publication.published_by_system_7_days', 1);
    }

    public function test_a_lookalike_and_a_refused_business_always_get_a_person(): void
    {
        $this->automatic();
        [$copy, $copyOwner] = $this->draft('Copy Studio');
        // The same photo file as another business.
        $this->publicPhoto($this->studio)->mediaAsset->forceFill(['checksum_sha256' => hash('sha256', 'Copy Studioa')])->save();
        $this->as($copyOwner)->postJson($this->base($copy).'/submit-for-review')->assertOk()->assertJsonPath('data.status', 'pending_review');
        $this->assertSame(['it looks like another business'], AuditLog::query()->where('action', 'supplier.publication.submitted')->where('auditable_id', $copy->id)->sole()->changes['held_for']);
        $hints = app(SupplierVerificationService::class)->sharedContacts($copy->fresh());
        $this->assertCount(1, $hints);

        [$refused, $refusedOwner] = $this->draft('Refused Studio');
        $refused->forceFill(['status' => 'rejected'])->save();
        $this->as($refusedOwner)->postJson($this->base($refused).'/submit-for-review')->assertOk()->assertJsonPath('data.status', 'pending_review');
    }

    public function test_an_admin_publishes_only_what_the_page_showed_and_never_without_photos(): void
    {
        [$draft, $draftOwner] = $this->draft('Waiting Studio');
        $this->as($draftOwner)->postJson($this->base($draft).'/submit-for-review')->assertOk();
        $url = "/api/v1/admin/suppliers/{$draft->ulid}/publish";
        $seen = ['name' => $draft->name, 'facebook_url' => $draft->facebook_url];
        $draft->fresh()->forceFill(['name' => 'Another Name'])->save();
        $this->as($this->admin)->postJson($url, ['seen' => $seen])->assertUnprocessable()->assertJsonValidationErrors('status', 'error.details');

        $draft->portfolioItems()->first()->delete();
        $this->postJson($url, ['seen' => ['name' => 'Another Name'] + $seen])->assertUnprocessable()->assertJsonValidationErrors('supplier', 'error.details');
        $this->assertSame('pending_review', $draft->fresh()->status->value);
    }

    // Pause

    public function test_the_owner_pauses_and_resumes_the_profile(): void
    {
        $since = $this->studio->fresh()->published_at;
        $this->as($this->owner)->putJson($this->base().'/paused', ['paused' => false])->assertUnprocessable();
        $this->putJson($this->base().'/paused', ['paused' => true])->assertOk()->assertJsonPath('data.status', 'unpublished')->assertJsonPath('data.paused', true);
        $this->getJson('/api/v1/suppliers/'.$this->studio->slug)->assertNotFound();
        $this->as($this->admin)->postJson("/api/v1/admin/suppliers/{$this->studio->ulid}/publish")->assertUnprocessable();
        $this->as($this->owner)->putJson($this->base().'/paused', ['paused' => false])->assertOk()->assertJsonPath('data.status', 'published');
        $this->assertTrue($since->equalTo($this->studio->fresh()->published_at), 'A pause must not make a business look new.');
        $this->assertSame(1, AuditLog::query()->where('action', 'supplier.paused')->count());

        $editor = $this->user('supplier', 'editor@example.test');
        $this->studio->members()->attach($editor->id, ['role' => 'editor', 'accepted_at' => now()]);
        $this->as($editor)->putJson($this->base().'/paused', ['paused' => true])->assertForbidden();
    }

    public function test_a_pause_never_undoes_an_admins_decision(): void
    {
        $this->as($this->admin)->postJson("/api/v1/admin/suppliers/{$this->studio->ulid}/unpublish", ['reason' => 'Photos of somebody else'])->assertOk();
        $this->as($this->owner)->putJson($this->base().'/paused', ['paused' => false])->assertUnprocessable();

        $other = $this->supplier('Paused Studio');
        $owner = $this->member($other, 'paused@example.test');
        $this->as($owner)->putJson($this->base($other).'/paused', ['paused' => true])->assertOk();
        $this->as($this->admin)->postJson("/api/v1/admin/suppliers/{$other->ulid}/unpublish", ['reason' => 'Photos of somebody else'])->assertOk();
        $this->as($owner)->putJson($this->base($other).'/paused', ['paused' => false])->assertUnprocessable();
        $other->forceFill(['status' => 'suspended'])->save();
        $this->putJson($this->base($other).'/paused', ['paused' => true])->assertConflict();
    }

    // Unavailable dates

    public function test_a_supplier_marks_dates_and_customers_do_not_get_it_for_them(): void
    {
        $date = now()->addMonths(2)->toDateString();
        $url = $this->base().'/unavailable-dates';
        $this->as($this->owner)->putJson($url, ['from' => $date, 'unavailable' => true])->assertOk()->assertJsonPath('data', [$date]);
        $this->putJson($url, ['from' => $date, 'unavailable' => true])->assertOk()->assertJsonPath('data', [$date]);
        $this->putJson($url, ['from' => '2027-01-19', 'unavailable' => true])->assertUnprocessable();
        $this->putJson($url, ['from' => '2027-02-10', 'to' => '2027-02-12', 'unavailable' => true])->assertOk()->assertJsonCount(4, 'data');
        $this->putJson($url, ['from' => '2027-02-11', 'to' => '2027-02-12', 'unavailable' => false])->assertOk()->assertJsonPath('data', ['2027-02-10', $date]);
        $this->assertSame(3, AuditLog::query()->whereIn('action', ['supplier.dates_blocked', 'supplier.dates_freed'])->count());

        $free = $this->supplier('Free Studio');
        $this->assertSame(['Free Studio'], $this->getJson("/api/v1/suppliers?date={$date}")->assertOk()->json('data.*.name'));
        $this->getJson('/api/v1/suppliers')->assertJsonCount(2, 'data');
        $this->publicPhoto($this->studio);
        $this->publicPhoto($free);
        $this->getJson("/api/v1/portfolio?date={$date}")->assertOk()->assertJsonCount(1, 'data');
        $answer = $this->getJson("/api/v1/suppliers/{$this->studio->slug}/availability?date={$date}")->assertOk();
        $answer->assertExactJson(['data' => ['unavailable' => true]]); // never the other dates
        $this->getJson("/api/v1/suppliers/{$free->slug}/availability?date={$date}")->assertExactJson(['data' => ['unavailable' => false]]);

        $request = $this->submit(['event_date' => $date]);
        $this->assertSame(['Free Studio'], $this->recipients($request));
        $this->assertDatabaseHas('lead_matches', ['event_request_id' => $request->id, 'supplier_id' => $this->studio->id, 'exclusion_reason' => 'unavailable']);
    }

    public function test_past_dates_are_removed(): void
    {
        foreach (['2026-11-01', '2027-01-15'] as $day) {
            $this->studio->unavailableDates()->create(['date' => $day]);
        }
        $this->artisan('model:prune', ['--model' => [SupplierUnavailableDate::class]])->assertSuccessful();
        $this->assertSame(['2027-01-15'], $this->studio->unavailableDates()->get()->map(fn ($day) => $day->date->toDateString())->all());
    }

    // Portfolio and profile

    public function test_the_same_photo_is_added_once(): void
    {
        $source = UploadedFile::fake()->image('work.jpg', 900, 700);
        $bytes = (string) file_get_contents($source->getRealPath());
        $photo = fn () => UploadedFile::fake()->createWithContent('work.jpg', $bytes);
        $body = fn () => ['image' => $photo(), 'rights_attested' => true];
        $this->as($this->owner)->post($this->base().'/portfolio', $body(), ['Accept' => 'application/json'])->assertCreated();
        $this->post($this->base().'/portfolio', $body(), ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('image', 'error.details');
        $this->assertSame(1, $this->studio->portfolioItems()->count());
    }

    public function test_an_album_a_package_shows_cannot_be_deleted(): void
    {
        $this->as($this->owner);
        $album = $this->postJson($this->base().'/albums', ['title' => 'Santos wedding'])->assertCreated()->json('data.id');
        $package = new SupplierPackage;
        $package->forceFill(['supplier_id' => $this->studio->id, 'name' => 'Whole wedding', 'price_type' => 'on_request', 'is_active' => true, 'portfolio_album_id' => DB::table('portfolio_albums')->where('ulid', $album)->value('id')])->save();
        $this->deleteJson($this->base()."/albums/{$album}")->assertUnprocessable()->assertSee('Whole wedding');
        $package->delete();
        $this->deleteJson($this->base()."/albums/{$album}")->assertSuccessful();
    }

    public function test_more_than_a_hundred_albums_can_be_put_in_order(): void
    {
        $ids = [];
        foreach (range(1, 101) as $i) {
            DB::table('portfolio_albums')->insert(['ulid' => $ids[] = strtolower((string) Str::ulid()), 'supplier_id' => $this->studio->id, 'title' => "Event {$i}", 'visibility' => 'visible', 'sort_order' => $i, 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->as($this->owner)->patchJson($this->base().'/albums/reorder', ['albums' => array_reverse($ids)])->assertSuccessful();
    }

    public function test_saving_areas_and_event_types_keeps_the_ones_an_admin_closed(): void
    {
        $this->studio->eventTypes()->sync(DB::table('event_types')->whereIn('slug', ['wedding', 'birthday'])->pluck('id'));
        $this->studio->allServiceAreas()->sync([$this->town->id, $this->otherTown->id]);
        DB::table('event_types')->where('slug', 'birthday')->update(['is_active' => false]);
        $this->otherTown->forceFill(['is_active' => false])->save();

        $this->as($this->owner)->putJson($this->base().'/event-types', ['event_types' => ['wedding']])->assertOk();
        $this->putJson($this->base().'/service-areas', ['service_areas' => ['kabankalan-city']])->assertOk();
        $this->assertSame(2, $this->studio->eventTypes()->count());
        $this->assertSame(2, $this->studio->allServiceAreas()->count());
    }

    public function test_a_new_owner_starts_without_the_former_owners_consent(): void
    {
        $this->studio->forceFill(['promo_consent_at' => now(), 'promo_consent_by_user_id' => $this->owner->id])->save();
        $next = $this->user('supplier', 'next@example.test');
        $this->studio->members()->attach($next->id, ['role' => 'editor', 'accepted_at' => now()]);
        $this->as($this->owner)->postJson($this->base().'/team/transfer', ['user' => $next->ulid, 'confirm_name' => $this->studio->name])->assertSuccessful();
        $this->assertNull($this->studio->fresh()->promo_consent_at);
        $this->assertSame(1, AuditLog::query()->where('action', 'supplier.promo_consent_withdrawn')->count());
    }

    // Reminders

    public function test_a_stuck_owner_is_reminded_once_per_step(): void
    {
        [$draft, $draftOwner] = $this->draft('Slow Studio');
        $notices = fn () => $draftOwner->fresh()->notifications()->where('data->type', 'supplier.reminder_go_live')->count();
        $this->artisan('suppliers:remind-next-step')->assertSuccessful();
        $this->assertSame(0, $notices());
        $this->travel(4)->days();
        $this->artisan('suppliers:remind-next-step')->assertSuccessful();
        $this->artisan('suppliers:remind-next-step')->assertSuccessful();
        $this->assertSame(1, $notices());

        // A new step: sent, then refused.
        $this->travel(1)->hours();
        $draft->forceFill(['status' => 'rejected', 'submitted_at' => now(), 'last_activity_at' => now()])->save();
        $this->travel(4)->days();
        $this->artisan('suppliers:remind-next-step')->assertSuccessful();
        $this->assertSame(2, $notices());
        $this->assertSame(0, $this->owner->fresh()->notifications()->where('data->type', 'supplier.reminder_go_live')->count());
    }

    // Search and paid places

    public function test_price_order_does_not_mix_prices_per_person_with_whole_prices(): void
    {
        $this->studio->categories()->detach(); // not part of this list
        $whole = $this->supplier('Whole Price', ['min_package_price' => '20000.00']);
        $perHead = $this->supplier('Per Person', ['min_package_price' => '500.00']);
        $perHead->packages()->update(['price_unit' => 'per_head']);
        $this->supplier('No Price');
        $names = fn (string $query) => $this->getJson("/api/v1/suppliers?category=photography&{$query}")->assertOk()->json('data.*.name');

        $this->assertSame(['Whole Price', 'Per Person', 'No Price'], $names('sort=price_low'));
        $this->assertSame(['Per Person', 'Whole Price', 'No Price'], $names('sort=price_low&guests=30'));   // 15,000
        $this->assertSame(['Whole Price', 'Per Person', 'No Price'], $names('sort=price_low&guests=100')); // 50,000
        $this->assertSame(['Per Person', 'Whole Price', 'No Price'], $names('sort=price_high&guests=100'));
        $this->assertNotNull($whole);
    }

    public function test_equal_suppliers_lead_on_a_similar_number_of_days(): void
    {
        Supplier::query()->whereKey($this->studio->id)->forceDelete();
        foreach (range(1, 6) as $i) {
            $this->supplier("Equal {$i}");
        }
        $first = [];
        $orders = [];
        foreach (range(0, 119) as $day) {
            $this->travelTo(Carbon::parse('2027-02-01 04:00:00', 'UTC')->addDays($day));
            $names = Supplier::query()->where('name', 'like', 'Equal%')->tap(fn ($query) => SearchQuery::orderByFairness($query))->pluck('name')->all();
            $first[] = $names[0];
            $orders[implode(',', $names)] = true;
        }
        $counts = array_count_values($first);
        $this->assertCount(6, $counts);
        $this->assertLessThanOrEqual(3 * min($counts), max($counts), json_encode($counts));
        $this->assertGreaterThan(30, count($orders), 'The same neighbours in the same order every day is not a turn.');
    }

    public function test_an_empty_result_offers_to_leave_out_a_category_detail(): void
    {
        $this->seed(CategoryAttributeSeeder::class);
        $attribute = DB::table('category_attributes')->where('supplier_category_id', SupplierCategory::where('slug', 'photography')->value('id'))
            ->where('is_active', true)->where('is_filterable', true)->where('scope', 'supplier')->whereIn('id', DB::table('category_attribute_options')->select('category_attribute_id'))->first();
        $this->assertNotNull($attribute);
        $option = DB::table('category_attribute_options')->where('category_attribute_id', $attribute->id)->value('key');
        $query = "category=photography&attr={$attribute->key}:{$option}";
        $this->getJson("/api/v1/suppliers?{$query}")->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/search/alternatives?{$query}")->assertOk()->assertJsonPath('data.relaxed', 'filters')->assertJsonPath('data.total', 1);
    }

    public function test_a_paid_place_obeys_the_customers_filters(): void
    {
        $placement = new FeaturedPlacement;
        $placement->forceFill(['supplier_id' => $this->studio->id, 'label' => 'Featured', 'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(5), 'created_by_user_id' => $this->admin->id])->save();
        app(SubscriptionService::class)->grant($this->studio, SubscriptionPlan::where('code', 'pro')->sole(), $this->root, 60, 'Test plan');
        $this->assertCount(1, app(FeaturedPlacementService::class)->live(null, null));
        $this->getJson('/api/v1/featured')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/featured?verified=0')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/featured?verified=1')->assertOk()->assertJsonCount(1, 'data');
        $date = now()->addDays(3)->toDateString();
        $this->studio->unavailableDates()->create(['date' => $date]);
        $this->getJson("/api/v1/featured?date={$date}")->assertOk()->assertJsonCount(0, 'data');
    }

    // Background work

    public function test_the_overview_shows_stopped_and_failed_background_work(): void
    {
        $this->as($this->customer)->getJson('/api/v1/admin/system-status')->assertForbidden();
        $status = fn () => $this->as($this->admin)->getJson('/api/v1/admin/system-status')->assertOk();
        $status()->assertJsonPath('data.scheduler', 'never')->assertJsonPath('data.failed_jobs', 0)->assertJsonPath('data.failed_tasks', []);
        SystemStatus::schedulerRan();
        SystemStatus::taskFailed('subscriptions:advance');
        $status()->assertJsonPath('data.scheduler', 'ok')->assertJsonPath('data.failed_tasks', ['subscriptions:advance']);
        SystemStatus::taskFinished('subscriptions:advance');
        $this->travel(11)->minutes();
        $status()->assertJsonPath('data.scheduler', 'late')->assertJsonPath('data.failed_tasks', []);

        config(['queue.default' => 'database']);
        DB::table('failed_jobs')->insert(['uuid' => $id = (string) Str::uuid(), 'connection' => 'database', 'queue' => 'default', 'payload' => json_encode(['uuid' => $id, 'displayName' => 'Test', 'job' => 'x', 'data' => []]), 'exception' => 'SECRET-TRACE', 'failed_at' => now()]);
        $this->assertStringNotContainsString('SECRET-TRACE', $status()->assertJsonPath('data.failed_jobs', 1)->getContent());
        $this->postJson('/api/v1/admin/system-status/retry-jobs')->assertForbidden();
        $this->as($this->root)->postJson('/api/v1/admin/system-status/retry-jobs')->assertOk()->assertJsonPath('data.failed_jobs', 0);
        $this->assertSame(1, DB::table('jobs')->count());
        $this->assertSame(1, AuditLog::query()->where('action', 'system.jobs_retried')->count());
    }

    public function test_every_scheduled_command_reports_its_failure(): void
    {
        $events = collect(app(Schedule::class)->events());
        $this->assertTrue($events->contains(fn ($event) => $event->description === 'scheduler-heartbeat'));
        $task = $events->first(fn ($event) => str_contains((string) $event->command, 'rankings:flag-spikes'));
        $task->finish($this->app, 1);
        $this->assertSame(['rankings:flag-spikes'], array_keys(SystemStatus::failedTasks()));
        $task->finish($this->app, 0);
        $this->assertSame([], SystemStatus::failedTasks());
    }

    public function test_one_broken_subscription_does_not_hold_up_the_others(): void
    {
        $plan = SubscriptionPlan::where('code', 'pro')->sole();
        $broken = app(SubscriptionService::class)->grant($this->studio, $plan, $this->root, 5, 'Test plan');
        $good = $this->supplier('Good Studio');
        $goodPlan = app(SubscriptionService::class)->grant($good, $plan, $this->root, 5, 'Test plan');
        $this->assertLessThan($goodPlan->id, $broken->id);
        $this->travel(30)->days();
        SupplierSubscription::updating(function ($subscription) use ($broken): void {
            throw_if($subscription->id === $broken->id, new \RuntimeException('Broken row'));
        });
        $this->artisan('subscriptions:advance')->assertFailed();
        $this->assertSame('expired', $goodPlan->fresh()->status->value);
        $this->assertNotSame('expired', $broken->fresh()->status->value);
    }

    public function test_the_automatic_setting_is_off_on_a_new_site(): void
    {
        $this->assertFalse((bool) PlatformSetting::valueOf(SupplierVerificationService::AUTO_PUBLISH_KEY, false));
        $this->assertNotNull(Location::query()->first());
    }
}
