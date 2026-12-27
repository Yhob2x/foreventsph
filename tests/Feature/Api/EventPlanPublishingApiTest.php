<?php

namespace Tests\Feature\Api;

use App\Enums\EventPlanSupplierStatus;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\ContentReport;
use App\Models\EventPlan;
use App\Models\EventPlanTemplate;
use App\Models\EventPlanTemplateVersion;
use App\Models\User;
use App\Services\EventPlans\EventPlanService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** Published event plans (WP-6.1): what is shared, "Use this plan", discovery, moderation, numbers and erasure. */
class EventPlanPublishingApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private User $copier;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->copier = $this->user('customer', 'copier@example.test', 'Copier Person');
        $this->admin = $this->user('admin', 'admin@example.test', 'Admin Person');
    }

    /** A plan with something private in every place that has room for it. */
    private function fullPlan(): EventPlan
    {
        $plan = $this->plan(['description' => 'A simple garden wedding.', 'theme' => 'Garden']);
        $studio = $this->supplier('Open Studio');
        $gone = $this->supplier('Gone Studio');
        $refused = $this->supplier('Refused Studio');
        foreach ([$studio, $gone, $refused] as $supplier) {
            $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $supplier->slug])->assertCreated();
        }
        $plan->planSuppliers()->where('supplier_id', $refused->id)->update(['status' => EventPlanSupplierStatus::Rejected->value]);
        $plan->planSuppliers()->update(['notes' => 'PRIVATE-SUPPLIER-NOTE']);
        $plan->planSuppliers()->where('supplier_id', $studio->id)->update(['status' => EventPlanSupplierStatus::Quoted->value]);
        $plan->tasks()->update(['notes' => 'PRIVATE-TASK-NOTE', 'assigned_user_id' => $this->customer->id]);
        $plan->milestones()->update(['notes' => 'PRIVATE-DATE-NOTE']);
        $plan->milestones()->make()->forceFill(['kind' => 'payment', 'title' => 'PRIVATE-PAYMENT to Open Studio', 'due_date' => now()->addDays(50)])->save();
        $plan->milestones()->make()->forceFill(['kind' => 'follow_up', 'title' => 'PRIVATE-FOLLOW-UP', 'due_date' => now()->addDays(50)])->save();
        $plan->budgetItems()->update(['planned_amount' => '1000.50', 'actual_amount' => '8888.88', 'payment_status' => 'paid', 'quote_notes' => 'PRIVATE-QUOTE']);
        $photo = $this->photoOf($studio);
        $this->postJson($this->on($plan, '/inspirations'), ['photo' => $photo->ulid, 'group' => 'Flowers', 'notes' => 'PRIVATE-IDEA-NOTE'])->assertCreated();
        $this->planMember($plan, 'editor', 'private-member@example.test');
        $this->postJson("/api/v1/suppliers/{$studio->slug}/inquiries", ['contact_name' => 'PRIVATE-NAME', 'contact_mobile' => '0917 555 0100', 'message' => 'PRIVATE-MESSAGE', 'consent' => true, 'event_plan' => $plan->ulid])->assertCreated();

        return $plan->fresh();
    }

    public function test_a_published_plan_shows_only_what_may_be_shared(): void
    {
        $plan = $this->fullPlan();
        $preview = $this->postJson($this->on($plan, '/publication/preview'), ['creator_name' => 'Bea', 'include_budget' => true, 'include_suppliers' => true, 'include_inspiration' => true])->assertOk();
        $this->assertSame(0, EventPlanTemplate::count());
        $template = $this->published($plan);

        $this->app['auth']->forgetGuards();
        $public = $this->getJson("/api/v1/event-plans/{$template->slug}")->assertOk()
            ->assertJsonPath('data.creator_name', 'Bea')->assertJsonPath('data.is_listed', false)->assertJsonPath('data.budget_total', '250000.00')
            ->assertJsonPath('data.budget_items.0.planned_amount', '1000.50')->assertJsonCount(2, 'data.suppliers')->assertJsonPath('data.inspirations.0.photo.supplier.name', 'Open Studio');
        foreach (['tasks', 'milestones', 'budget_items', 'suppliers', 'inspirations', 'cover'] as $part) {
            // Not assertSame: MySQL sorts the keys of stored JSON.
            $this->assertEquals($preview->json("data.{$part}"), $public->json("data.{$part}"), "The preview must equal the page: {$part}");
        }
        $stored = (string) json_encode(EventPlanTemplateVersion::sole()->snapshot);
        foreach (['PRIVATE', '8888.88', '"paid"', 'quoted', $plan->event_date->toDateString(), $this->customer->name, $this->customer->email, $this->customer->ulid, $plan->ulid, 'private-member', 'Refused Studio', '0917'] as $private) {
            $this->assertStringNotContainsString($private, $public->getContent());
            $this->assertStringNotContainsString($private, $stored);
        }
    }

    public function test_the_owner_chooses_what_is_included(): void
    {
        $template = $this->published($this->fullPlan(), ['include_budget' => false, 'include_suppliers' => false, 'include_inspiration' => false]);
        $this->getJson("/api/v1/event-plans/{$template->slug}")->assertOk()->assertJsonPath('data.budget_total', null)->assertJsonPath('data.budget_items', [])
            ->assertJsonPath('data.suppliers', [])->assertJsonPath('data.inspirations', [])->assertJsonPath('data.cover', null);
    }

    public function test_publishing_needs_consent_and_refuses_contact_details(): void
    {
        $plan = $this->plan();
        $this->publish($plan, ['consent' => false])->assertUnprocessable();
        $this->publish($plan, ['visibility' => 'private'])->assertUnprocessable();
        $this->publish($plan, ['creator_name' => 'Bea 0917 555 0100'])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['creator_name']]]);
        $this->postJson($this->on($plan, '/tasks'), ['title' => 'Call tita@example.test', 'category' => 'Food'])->assertCreated();
        $this->publish($plan)->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['tasks']]]);
        $this->assertSame(0, EventPlanTemplate::count());
    }

    public function test_a_copy_is_new_complete_and_private(): void
    {
        $plan = $this->fullPlan();
        $template = $this->published($plan);
        $gone = $plan->planSuppliers()->whereHas('supplier', fn ($q) => $q->where('name', 'Gone Studio'))->sole()->supplier;
        $gone->forceFill(['status' => 'suspended'])->save();
        $date = now('Asia/Manila')->addDays(200);

        $response = $this->copyPlan($template, $this->copier, ['title' => 'Our own day', 'event_date' => $date->toDateString(), 'location' => 'himamaylan', 'guest_count' => 50, 'budget_total' => '90000'])->assertCreated();
        $copy = EventPlan::query()->where('ulid', $response->json('data.id'))->sole();

        $response->assertJsonPath('data.role', 'owner')->assertJsonPath('data.title', 'Our own day')->assertJsonPath('data.budget_total', '90000.00')->assertJsonPath('data.location.slug', 'himamaylan')
            ->assertJsonPath('data.source', ['title' => 'Our garden wedding', 'creator_name' => 'Bea', 'slug' => $template->slug])
            ->assertJsonCount($plan->tasks()->count(), 'data.tasks')->assertJsonPath('data.budget.actual', '0.00')->assertJsonCount(1, 'data.people');
        foreach (['PRIVATE', '8888.88', '"paid"', 'private-member', $this->customer->email, $this->customer->name] as $private) {
            $this->assertStringNotContainsString($private, $response->getContent());
        }
        $this->assertSame([EventPlanSupplierStatus::Suggested, EventPlanSupplierStatus::Unavailable], $copy->planSuppliers()->get()->pluck('status')->all());
        $this->assertSame(0, $copy->inquiries()->count());
        $this->assertSame(0, $copy->milestones()->where('is_confirmed', true)->count());
        $this->assertSame(0, $copy->tasks()->where(fn ($q) => $q->whereNotNull('completed_at')->orWhereNotNull('assigned_user_id')->orWhereNotNull('notes'))->count());
        $dated = $copy->tasks()->where('days_before', '<', 200)->first();
        $this->assertSame($date->copy()->subDays($dated->days_before)->toDateString(), $dated->due_date->toDateString());
        $this->assertSame(now('Asia/Manila')->addDays(7)->toDateString(), $copy->tasks()->where('days_before', '>', 200)->first()->due_date->toDateString());

        // The creator learns nothing about who copied it, and cannot open the copy.
        $this->actingAs($this->customer)->getJson($this->on($copy))->assertNotFound();
        $this->assertStringNotContainsString('Copier', $this->getJson($this->on($plan, '/publication'))->assertOk()->assertJsonPath('data.copies', 1)->getContent());
    }

    public function test_nothing_that_happens_to_the_original_reaches_a_copy(): void
    {
        $plan = $this->plan();
        $template = $this->published($plan);
        $copy = EventPlan::query()->where('ulid', $this->copyPlan($template, $this->copier)->assertCreated()->json('data.id'))->sole();
        $before = $copy->tasks()->pluck('title')->all();

        $this->actingAs($this->customer)->patchJson($this->on($plan, '/tasks/'.$plan->tasks()->first()->ulid), ['title' => 'Changed'])->assertOk();
        // Editing does not change the published version either.
        $this->assertStringNotContainsString('"Changed"', $this->getJson("/api/v1/event-plans/{$template->slug}")->assertOk()->getContent());
        $this->deleteJson($this->on($plan, '/publication'))->assertOk()->assertJsonPath('data.state', 'private')->assertJsonPath('data.slug', null);
        $this->getJson("/api/v1/event-plans/{$template->slug}")->assertNotFound();
        $this->copyPlan($template, $this->user('customer', 'late@example.test'))->assertNotFound();
        $this->actingAs($this->copier)->getJson($this->on($copy))->assertOk()->assertJsonPath('data.source.slug', null)->assertJsonPath('data.source.creator_name', 'Bea');

        $this->actingAs($this->customer)->deleteJson($this->on($plan))->assertNoContent();
        $this->travel(31)->days();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertSame(0, EventPlan::withTrashed()->whereKey($plan->id)->count());
        $this->assertSame(0, EventPlanTemplate::count());
        $this->assertSame($before, $copy->tasks()->pluck('title')->all());
        $this->assertSame('Our garden wedding', $copy->fresh()->source_title);
        $this->actingAs($this->copier)->patchJson($this->on($copy), ['title' => 'Still mine'])->assertOk();
    }

    public function test_the_same_copy_request_makes_one_plan_and_counts_one_person(): void
    {
        $template = $this->published($this->plan());
        $key = ['request_key' => (string) Str::uuid()];
        $id = $this->copyPlan($template, $this->copier, $key)->assertCreated()->json('data.id');
        $this->copyPlan($template, $this->copier, $key)->assertOk()->assertJsonPath('data.id', $id);
        $this->assertSame(1, $this->copier->eventPlans()->count());
        $this->copyPlan($template, $this->copier)->assertCreated(); // on purpose, a second plan
        $this->copyPlan($template, $this->customer)->assertCreated(); // the creator's own
        $this->assertSame(1, $template->fresh()->copies_count);

        $other = $this->published($this->plan());
        $this->copyPlan($other, $this->copier, $key)->assertConflict()->assertJsonPath('error.code', 'REQUEST_KEY_USED');
        $this->copyPlan($template, $this->copier, ['request_key' => 'nope'])->assertUnprocessable();
        $this->copyPlan($template, $this->member($this->supplier('Studio'), 'studio@example.test'))->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->postJson("/api/v1/event-plans/{$template->slug}/copy", $key)->assertUnauthorized();
    }

    public function test_a_copy_that_fails_half_way_leaves_nothing(): void
    {
        $template = $this->published($this->fullPlan());
        $audits = AuditLog::count();
        $this->mock(EventPlanService::class, function ($mock): void {
            $mock->makePartial()->shouldReceive('log')->andThrow(new RuntimeException('disk full')); // the last step, after every row was written
        });
        $this->copyPlan($template, $this->copier)->assertServerError();
        $this->assertSame(0, EventPlan::withTrashed()->where('owner_user_id', $this->copier->id)->count());
        $this->assertSame(0, DB::table('event_plan_tasks')->whereNotIn('event_plan_id', EventPlan::query()->select('id'))->count());
        $this->assertSame(0, $template->fresh()->copies_count);
        $this->assertSame($audits, AuditLog::count());
    }

    public function test_a_public_plan_is_listed_at_once_and_admins_see_the_newest_first(): void
    {
        $plan = $this->plan();
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.state', 'public')->assertJsonPath('data.review', null)->assertJsonPath('data.live_version', 1);
        $template = EventPlanTemplate::sole();
        $this->getJson('/api/v1/event-plans')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Our garden wedding');
        $this->assertSame('public', AuditLog::query()->where('action', 'event_plan.published')->sole()->changes['visibility']);
        $this->getJson($this->on($plan))->assertJsonPath('data.activities.0.action', 'publication.public');

        $other = $this->published($this->plan(['title' => 'Beach party']), ['visibility' => 'public']);
        $listed = fn () => $this->actingAs($this->admin)->getJson('/api/v1/admin/event-plans?status=published')->assertOk()->assertJsonPath('counts.pending', 0)->json('data.*.id');
        $this->assertSame([$other->ulid, $template->ulid], $listed());
        $this->travel(1)->minutes();
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.live_version', 2);
        $this->travel(1)->minutes();
        $other->touch(); // a view or a copy does the same, and must not hide a new version from admins
        $this->assertSame([$template->ulid, $other->ulid], $listed());
    }

    public function test_a_plan_that_was_taken_down_waits_for_an_admin(): void
    {
        $plan = $this->plan();
        $template = $this->published($plan, ['visibility' => 'public']);
        $decide = fn (string $action, array $body = []) => $this->actingAs($this->admin)->postJson("/api/v1/admin/event-plans/{$template->ulid}/{$action}", $body + ['reason' => 'Checked it all']);
        $decide('hide')->assertOk();
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.state', 'hidden')->assertJsonPath('data.review.status', 'pending');
        $this->actingAs($this->admin)->getJson('/api/v1/admin/event-plans')->assertOk()->assertJsonPath('counts.pending', 1)->assertJsonPath('data.0.state', 'hidden');

        // A refusal keeps it hidden, and the owner reads why.
        $decide('reject', ['version' => 2, 'reason' => 'Please remove the ad.'])->assertOk()->assertJsonPath('data.state', 'hidden');
        $this->actingAs($this->customer)->getJson($this->on($plan, '/publication'))->assertJsonPath('data.review.reason', 'Please remove the ad.');
        $this->getJson('/api/v1/event-plans')->assertOk()->assertJsonCount(0, 'data');

        $this->patchJson($this->on($plan), ['title' => 'New title'])->assertOk();
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.review.version', 3);
        $decide('approve')->assertUnprocessable();
        $decide('approve', ['version' => 2])->assertConflict();
        $decide('approve', ['version' => 3])->assertOk()->assertJsonPath('data.state', 'public');
        $decide('approve', ['version' => 3])->assertConflict();
        $this->getJson('/api/v1/event-plans')->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'New title');
        $this->assertSame(1, $this->customer->notifications()->where('data', 'like', '%event_plan.approved%')->count());

        $log = AuditLog::query()->where('action', 'event_plan.approved')->sole();
        $this->assertEquals([$this->admin->id, 'Checked it all', ['before' => 'hidden', 'after' => 'public']], [$log->actor_user_id, $log->reason, $log->changes['status']]);
        $this->actingAs($this->admin)->getJson("/api/v1/admin/event-plans/{$template->ulid}")->assertOk()->assertJsonCount(3, 'data.versions')->assertJsonPath('data.history.0.action', 'event_plan.approved');

        // Approved again, so the next version needs nobody.
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.live_version', 4);
    }

    public function test_a_hidden_plan_is_gone_for_everyone_until_an_admin_brings_it_back(): void
    {
        $plan = $this->plan();
        $template = $this->published($plan);
        $decide = fn (string $action) => $this->actingAs($this->admin)->postJson("/api/v1/admin/event-plans/{$template->ulid}/{$action}", ['reason' => 'Copied photos']);
        $decide('hide')->assertOk()->assertJsonPath('data.state', 'hidden');
        $this->getJson("/api/v1/event-plans/{$template->slug}")->assertNotFound();
        $this->copyPlan($template, $this->copier)->assertNotFound();
        $this->publish($plan)->assertConflict()->assertJsonPath('error.code', 'PLAN_HIDDEN');
        $this->actingAs($this->customer)->deleteJson($this->on($plan, '/publication'))->assertOk()->assertJsonPath('data.state', 'hidden')->assertJsonPath('data.hidden_reason', 'Copied photos');
        $this->publish($plan)->assertConflict();
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.review.status', 'pending');
        $this->getJson("/api/v1/event-plans/{$template->slug}")->assertNotFound();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/event-plans/{$template->ulid}/approve", ['reason' => 'Fixed now', 'version' => 2])->assertOk()->assertJsonPath('data.state', 'public');
        $decide('hide')->assertOk();
        $decide('restore')->assertOk()->assertJsonPath('data.state', 'public');
        $this->getJson("/api/v1/event-plans/{$template->slug}")->assertOk();
        $this->actingAs($this->copier)->postJson("/api/v1/admin/event-plans/{$template->ulid}/hide", ['reason' => 'I do not like it'])->assertForbidden();
    }

    public function test_a_suspended_creator_cannot_publish(): void
    {
        $plan = $this->plan();
        $this->publish($plan, ['visibility' => 'public'])->assertOk();
        $template = EventPlanTemplate::sole();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/event-plans/{$template->ulid}/suspend-publishing", ['reason' => 'Spam plans'])->assertOk()->assertJsonPath('data.creator.publishing_suspended', true);
        $this->postJson("/api/v1/admin/event-plans/{$template->ulid}/approve", ['reason' => 'Too late now', 'version' => 1])->assertConflict();
        $this->publish($plan)->assertForbidden()->assertJsonPath('error.code', 'PUBLISHING_SUSPENDED');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/event-plans/{$template->ulid}/allow-publishing", ['reason' => 'Talked it over'])->assertOk();
        $this->publish($plan)->assertOk();
    }

    public function test_a_report_reaches_the_admin_who_can_take_the_plan_down(): void
    {
        $template = $this->published($this->plan());
        $this->actingAs($this->copier)->postJson('/api/v1/reports', ['target_type' => 'event_plan', 'target' => $template->slug, 'reason' => 'other', 'details' => 'My photo'])->assertSuccessful();
        $this->postJson('/api/v1/reports', ['target_type' => 'event_plan', 'target' => 'no-such-plan', 'reason' => 'other', 'details' => 'x'])->assertNotFound();
        $report = ContentReport::sole();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/reports')->assertOk()->assertJsonPath('data.0.target.event_plan.title', 'Our garden wedding')->assertJsonPath('data.0.target.supplier', null)->assertJsonPath('data.0.open_reports_on_target', 1);
        $this->getJson('/api/v1/admin/reports?q=garden')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/admin/reports?q=beach')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson('/api/v1/admin/event-plans?status=reported')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.open_reports', 1);
        $act = fn (string $action) => $this->postJson("/api/v1/admin/reports/{$report->ulid}/action", ['action' => $action, 'note' => 'The reporter is right', 'shown_reason' => 'It uses a photo without permission']);
        $act('suspend_supplier')->assertUnprocessable();
        $act('hide_plan')->assertOk()->assertJsonPath('data.resolved_count', 1);
        $this->assertNotNull($template->fresh()->hidden_at);
        $notice = (string) json_encode($this->customer->notifications()->get()->pluck('data'));
        $this->assertStringContainsString('without permission', $notice);
        $this->assertStringNotContainsString('reporter', $notice);
        $this->actingAs($this->copier)->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('data.content_reports.0.event_plan', 'Our garden wedding');
    }

    public function test_discovery_filters_sorts_and_gives_every_creator_room(): void
    {
        $list = function (User $owner, string $title, array $data = []) {
            $template = $this->published($this->plan(['title' => $title] + $data, $owner), [], $owner);
            $template->forceFill(['visibility' => 'public', 'published_at' => now()->addSeconds($template->id)])->save();

            return $template;
        };
        $busy = $this->user('customer', 'busy@example.test');
        $list($this->customer, 'Quiet one', ['theme' => 'Beach 100%', 'location' => 'himamaylan', 'guest_count' => 30, 'budget_total' => '50000']);
        foreach (range(1, 4) as $n) {
            $list($busy, "Busy {$n}");
        }
        $this->published($this->plan(['title' => 'Only by link'], $this->copier), [], $this->copier);

        $titles = fn (string $query = ''): array => array_column($this->getJson('/api/v1/event-plans'.$query)->assertOk()->json('data'), 'title');
        $this->assertSame(['Busy 4', 'Busy 3', 'Quiet one', 'Busy 2', 'Busy 1'], $titles());
        EventPlanTemplate::query()->where('title', 'Busy 1')->update(['copies_count' => 9]);
        $this->assertSame('Busy 1', $titles('?sort=most_copied')[0]);
        $this->assertSame(['Quiet one'], $titles('?max_budget=60000'));
        $this->assertSame(['Quiet one'], $titles('?max_guests=40'));
        $this->assertSame(['Quiet one'], $titles('?location=himamaylan'));
        $this->assertCount(5, $titles('?location=negros-occidental&event_type=wedding'));
        $this->assertSame([], $titles('?event_type=debut'));
        $this->assertSame(['Quiet one'], $titles('?q=100%25'));
        $this->assertSame([], $titles('?q=%25_'));
        $this->assertSame([], $titles('?location=nowhere'));
        $this->getJson('/api/v1/event-plans?sort=paid')->assertUnprocessable();

        // A creator whose account is not active disappears from every public place.
        $busy->forceFill(['status' => UserStatus::Suspended])->save();
        $this->assertSame(['Quiet one'], $titles());
    }

    public function test_a_view_counts_once_a_day_and_never_for_the_creator_or_a_crawler(): void
    {
        $template = $this->published($this->plan());
        $url = "/api/v1/event-plans/{$template->slug}/views";
        $view = fn (?User $user, string $agent = 'Mozilla/5.0') => ($user ? $this->actingAs($user) : $this)->withHeader('User-Agent', $agent)->postJson($url)->assertNoContent();
        $view($this->customer);
        $view($this->admin);
        $view($this->copier, 'Googlebot/2.1');
        $this->assertSame(0, $template->fresh()->views_count);
        $view($this->copier);
        $view($this->copier);
        $this->assertSame(1, $template->fresh()->views_count);
        $this->assertDatabaseHas('event_plan_template_daily_views', ['event_plan_template_id' => $template->id, 'views' => 1]);
        $this->assertStringNotContainsString('"'.$this->copier->id.'"', (string) json_encode(DB::table('event_plan_template_views')->pluck('visitor_hash')));
    }

    public function test_the_numbers_come_from_records_and_the_export_names_nobody(): void
    {
        $template = $this->published($this->fullPlan());
        $this->actingAs($this->copier)->withHeader('User-Agent', 'Mozilla/5.0')->postJson("/api/v1/event-plans/{$template->slug}/views")->assertNoContent();
        $this->copyPlan($template, $this->copier)->assertCreated();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/event-plan-analytics')->assertOk()->assertJson(['data' => [
            'plans_created' => 2, 'plans_copied' => 1, 'plans_published' => 1, 'plan_views' => 1, 'copies_of_published' => 1, 'active_planners' => 2,
            'suppliers_added' => 3, 'inquiries' => 1, 'copy_rate' => 1, 'activation_rate' => 0.5, 'inquiry_rate' => 0.5,
        ]]);
        $this->getJson('/api/v1/admin/event-plan-analytics?location=himamaylan&category=photography')->assertOk()->assertJsonPath('data.plans_created', 0)->assertJsonPath('data.activation_rate', null);
        $this->getJson('/api/v1/admin/event-plan-analytics?publication=unlisted&event_type=wedding')->assertOk()->assertJsonPath('data.plans_created', 1);
        $this->getJson('/api/v1/admin/event-plan-analytics?from=2020-01-01&to=2020-02-01')->assertOk()->assertJsonPath('data.plans_created', 0);

        $csv = $this->get('/api/v1/admin/event-plan-analytics.csv')->assertOk()->streamedContent();
        $this->assertCount(3, array_filter(explode("\n", $csv)));
        foreach (['garden wedding', 'Bea', 'My copy', 'PRIVATE', '8888', EventPlan::first()->ulid, '@'] as $private) {
            $this->assertStringNotContainsString($private, $csv);
        }
        $this->assertDatabaseHas('audit_logs', ['action' => 'event_plan.analytics_exported']);
    }

    public function test_deleting_the_account_removes_the_plans_and_the_name_from_copies(): void
    {
        $plan = $this->fullPlan();
        $template = $this->published($plan);
        $copy = EventPlan::query()->where('ulid', $this->copyPlan($template, $this->copier)->assertCreated()->json('data.id'))->sole();
        $export = $this->actingAs($this->customer)->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('data.event_plans.0.title', 'Our garden wedding')->assertJsonPath('data.event_plans.0.published_as', 'unlisted');
        $this->assertStringContainsString('PRIVATE-QUOTE', $export->getContent());
        $this->assertStringNotContainsString('private-member@example.test', $export->getContent());

        $this->customer->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()])->save();
        $this->getJson("/api/v1/event-plans/{$template->slug}")->assertNotFound();
        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame([$copy->id], EventPlan::withTrashed()->pluck('id')->all());
        $this->assertNull($copy->fresh()->source_creator_name);
        $this->assertSame(0, DB::table('event_plan_template_versions')->count());
        $this->assertSame(0, DB::table('event_plan_members')->count());
    }

    public function test_only_the_previewed_version_can_be_published(): void
    {
        $plan = $this->plan();
        $choices = ['creator_name' => 'Bea', 'include_budget' => false, 'include_suppliers' => true, 'include_inspiration' => true];
        $key = $this->actingAs($this->customer)->postJson($this->on($plan, '/publication/preview'), $choices)->assertOk()->json('data.preview_key');

        $this->publish($plan, ['include_budget' => true, 'preview_key' => $key])->assertConflict()->assertJsonPath('error.code', 'PLAN_CHANGED');
        $this->postJson($this->on($plan, '/tasks'), ['title' => 'Added by a helper', 'category' => 'Food'])->assertCreated();
        $this->publish($plan, $choices + ['preview_key' => $key])->assertConflict();
        $this->assertDatabaseCount('event_plan_templates', 0);
        $this->publish($plan, $choices)->assertOk();
    }

    public function test_own_businesses_are_left_out_of_a_published_plan(): void
    {
        $plan = $this->plan();
        $own = $this->supplier('Own Studio');
        $own->members()->attach($this->customer, ['role' => 'owner']);
        $other = $this->supplier('Other Studio');
        foreach ([$own, $other] as $supplier) {
            $this->actingAs($this->customer)->postJson($this->on($plan, '/suppliers'), ['supplier' => $supplier->slug])->assertCreated();
        }

        $this->assertSame([$other->id], array_column($this->published($plan)->liveVersion->snapshot['suppliers'], 'supplier_id'));
    }

    public function test_the_same_version_sent_twice_waits_once(): void
    {
        $plan = $this->plan();
        $template = $this->published($plan);
        $this->actingAs($this->admin)->postJson("/api/v1/admin/event-plans/{$template->ulid}/hide", ['reason' => 'Copied photos'])->assertOk();
        $this->publish($plan, ['visibility' => 'public'])->assertOk();
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.review.status', 'pending');
        $this->assertDatabaseCount('event_plan_template_versions', 2);
        $this->patchJson($this->on($plan), ['title' => 'Another name'])->assertOk();
        $this->publish($plan, ['visibility' => 'public'])->assertOk()->assertJsonPath('data.review.version', 3);
    }
}
