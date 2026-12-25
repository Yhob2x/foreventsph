<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\EventPlan;
use App\Models\EventPlanMember;
use App\Models\EventPlanTemplate;
use App\Models\EventPlanTemplateVersion;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Services\EventPlans\EventPlanService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/**
 * Attacks on the event planner (WP-6.1), from the security audit of 2026-12-25. Each test passes when the app is safe.
 * EventPlanApiTest has the role matrix of every private endpoint; this file covers what goes around it.
 */
class EventPlanSecurityTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private User $attacker;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->attacker = $this->user('customer', 'attacker@example.test', 'Attacker Person');
        $this->admin = $this->user('admin', 'admin@example.test', 'Admin Person');
    }

    private function asGuest(): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this;
    }

    private function decide(EventPlanTemplate $template, string $action, array $body = [], ?User $admin = null): TestResponse
    {
        return $this->actingAs($admin ?? $this->admin)->postJson("/api/v1/admin/event-plans/{$template->ulid}/{$action}", $body + ['reason' => 'Because of a test']);
    }

    private function invite(EventPlan $plan, string $email, string $role = 'viewer'): string
    {
        return Str::afterLast($this->actingAs($this->customer)->postJson($this->on($plan, '/invites'), ['email' => $email, 'role' => $role])->assertCreated()->json('invite_url'), '/');
    }

    private function inquire(EventPlan $plan, string $slug, array $body = []): TestResponse
    {
        return $this->postJson("/api/v1/suppliers/{$slug}/inquiries", $body + ['contact_name' => 'Bea', 'contact_mobile' => '0917 555 0100', 'message' => 'Hello', 'consent' => true, 'event_plan' => $plan->ulid]);
    }

    // ---- A plan is private -----------------------------------------------------------------------------------------

    /** @return array<string, array{string, string, array<string, mixed>}> */
    public static function badRequests(): array
    {
        return [
            'details' => ['patch', '', ['title' => '']],
            'task' => ['post', '/tasks', []],
            'budget item' => ['post', '/budget-items', []],
            'publish' => ['post', '/publication', []],
            'preview' => ['post', '/publication/preview', []],
        ];
    }

    /** @param  array<string, mixed>  $body */
    #[DataProvider('badRequests')]
    public function test_a_stranger_gets_a_404_for_an_invalid_request_too(string $method, string $path, array $body): void
    {
        $plan = $this->plan();
        $this->actingAs($this->attacker)->json($method, $this->on($plan, $path), $body)->assertNotFound();
    }

    public function test_a_stranger_cannot_guess_the_date_of_a_past_event(): void
    {
        $plan = $this->plan();
        $plan->forceFill(['event_date' => '2026-01-15'])->save();
        $guess = fn (string $date): int => $this->actingAs($this->attacker)->patchJson($this->on($plan), ['event_date' => $date])->status();
        $this->assertSame($guess('2026-01-14'), $guess('2026-01-15'), 'A right and a wrong guess must look the same.');
    }

    public function test_rows_of_another_plan_cannot_be_used_in_your_own(): void
    {
        $theirs = $this->plan();
        $studio = $this->supplier('Studio');
        $this->supplier('Other', ['slug' => 'other']);
        $this->postJson($this->on($theirs, '/suppliers'), ['supplier' => $studio->slug])->assertCreated();
        $this->postJson($this->on($theirs, '/inspirations'), ['title' => 'Their idea'])->assertCreated();
        $viewer = $this->planMember($theirs, 'viewer', 'viewer@example.test');
        $row = $theirs->planSuppliers()->sole()->ulid;
        $member = $theirs->members()->sole()->ulid;

        $mine = $this->plan([], $this->attacker);
        foreach (['tasks' => 'tasks', 'budget-items' => 'budgetItems', 'milestones' => 'milestones', 'inspirations' => 'inspirations'] as $list => $relation) {
            $foreign = $theirs->{$relation}()->first()->ulid;
            $this->patchJson($this->on($mine, "/{$list}/{$foreign}"), ['notes' => 'x'])->assertNotFound();
            $this->deleteJson($this->on($mine, "/{$list}/{$foreign}"))->assertNotFound();
            $own = $mine->{$relation}()->pluck('ulid')->all();
            $this->putJson($this->on($mine, "/{$list}/order"), ['ids' => [...array_slice($own, 1), $foreign]])->assertConflict();
        }
        $this->patchJson($this->on($mine, "/suppliers/{$row}"), ['notes' => 'x'])->assertNotFound();
        $this->deleteJson($this->on($mine, "/suppliers/{$row}"))->assertNotFound();
        $this->postJson($this->on($mine, '/suppliers'), ['supplier' => 'other', 'replaces' => $row])->assertNotFound();
        $this->patchJson($this->on($mine, "/members/{$member}"), ['role' => 'editor'])->assertNotFound();
        $this->deleteJson($this->on($mine, "/members/{$member}"))->assertNotFound();

        // An account that is not in the plan and one that does not exist answer the same.
        $task = $mine->tasks()->first()->ulid;
        $real = $this->patchJson($this->on($mine, "/tasks/{$task}"), ['assignee' => $viewer->ulid])->assertUnprocessable()->json('error.details');
        $this->assertSame($real, $this->patchJson($this->on($mine, "/tasks/{$task}"), ['assignee' => (string) Str::ulid()])->assertUnprocessable()->json('error.details'));
        $this->assertSame('viewer', $theirs->members()->sole()->role->value);
        $this->assertSame(1, $theirs->planSuppliers()->count());
    }

    public function test_extra_fields_never_reach_the_database(): void
    {
        $evil = ['id' => 999, 'ulid' => (string) Str::ulid(), 'owner_user_id' => $this->attacker->id, 'source_creator_name' => 'Fake', 'source_version' => 9, 'event_plan_id' => 999,
            'completed_by_user_id' => $this->attacker->id, 'assigned_user_id' => $this->attacker->id, 'sort_order' => 77, 'is_from_copy' => true, 'copies_count' => 500];
        $plan = $this->plan($evil);
        $this->patchJson($this->on($plan), ['title' => 'Changed'] + $evil)->assertOk();
        $this->postJson($this->on($plan, '/tasks'), ['title' => 'Marker', 'category' => 'Food'] + $evil)->assertCreated();

        $fresh = $plan->fresh();
        $this->assertSame([$this->customer->id, null, null, $plan->ulid], [$fresh->owner_user_id, $fresh->source_creator_name, $fresh->source_version, $fresh->ulid]);
        $task = $plan->tasks()->where('title', 'Marker')->sole();
        $this->assertSame([null, null], [$task->assigned_user_id, $task->completed_by_user_id]);
        $this->assertNotSame(77, $task->sort_order);
        // The role of an invite is never `owner`, and nobody promotes themselves.
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $this->actingAs($viewer)->patchJson($this->on($plan, '/members/'.$plan->members()->sole()->ulid), ['role' => 'editor'])->assertForbidden();
    }

    public function test_suspended_and_deleted_accounts_are_locked_out(): void
    {
        $plan = $this->plan();
        $editor = $this->planMember($plan, 'editor', 'editor@example.test');
        $template = $this->published($plan);
        foreach ([UserStatus::Suspended, UserStatus::Deactivated] as $status) {
            $editor->forceFill(['status' => $status])->save();
            $answer = $this->actingAs($editor->fresh())->getJson($this->on($plan));
            $this->assertContains($answer->status(), [401, 403]);
            $answer->assertDontSee($plan->title);
        }
        $this->customer->forceFill(['status' => UserStatus::Suspended])->save();
        $this->asGuest()->getJson("/api/v1/event-plans/{$template->slug}")->assertNotFound();
        $this->get("/event-plans/{$template->slug}")->assertNotFound();
        $this->copyPlan($template, $this->attacker)->assertNotFound();
        $this->assertSame(0, EventPlan::where('owner_user_id', $this->attacker->id)->count());
    }

    public function test_an_invite_link_gives_nothing_to_the_wrong_account_or_after_the_plan_is_gone(): void
    {
        $plan = $this->plan();
        $token = $this->invite($plan, 'friend@example.test', 'editor');
        $this->actingAs($this->attacker)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertForbidden()->assertDontSee('friend@')->assertDontSee($plan->ulid);
        $this->getJson("/api/v1/event-plan-invites/{$token}")->assertOk()->assertDontSee('friend@')->assertDontSee($plan->ulid);
        $this->actingAs($this->admin)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertForbidden();
        $this->assertNull(EventPlanMember::sole()->user_id);

        // The invited person cannot accept twice, nor come back with the used link after being removed.
        $friend = $this->user('customer', 'friend@example.test');
        $this->actingAs($friend)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertOk();
        $this->actingAs($this->customer)->deleteJson($this->on($plan, '/members/'.EventPlanMember::sole()->ulid))->assertOk();
        $this->actingAs($friend)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertGone();

        $late = $this->invite($plan, 'late@example.test');
        $this->deleteJson($this->on($plan))->assertNoContent();
        $this->getJson("/api/v1/event-plan-invites/{$late}")->assertNotFound();
        $this->actingAs($this->user('customer', 'late@example.test'))->postJson("/api/v1/event-plan-invites/{$late}/accept")->assertGone();
    }

    public function test_people_in_a_plan_hear_that_it_is_going_away(): void
    {
        $friend = $this->user('customer', 'friend@example.test');
        $notices = fn (string $type) => $friend->notifications()->get()->where('data.type', $type);
        foreach (['Garden party', 'Beach party'] as $title) {
            $plan = $this->plan(['title' => $title]);
            $token = $this->invite($plan, 'friend@example.test');
            $this->actingAs($friend)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertOk();
        }
        $this->invite($plan, 'never@example.test'); // a pending invite has nobody to tell

        $this->actingAs($this->customer)->deleteJson($this->on(EventPlan::where('title', 'Garden party')->sole()))->assertNoContent();
        $this->assertSame('The owner deleted "Garden party", so you can no longer open it.', $notices('event_plan.deleted')->sole()->data['body']);

        $this->travelTo('2026-12-24 04:00:00');
        $this->actingAs($this->customer)->deleteJson('/api/v1/me', ['confirm' => true])->assertNoContent();
        $body = $notices('event_plan.owner_leaving')->sole()->data['body'];
        $this->assertSame('The owner of "Beach party" is closing their account. The plan is deleted on January 23, 2027. Save what you need before then.', $body);
        $this->actingAs($friend)->getJson($this->on($plan))->assertOk();
    }

    public function test_a_viewer_does_not_learn_about_inquiries_from_the_activity_list(): void
    {
        $plan = $this->plan();
        $studio = $this->supplier('Studio');
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $this->actingAs($this->customer);
        $this->inquire($plan, $studio->slug)->assertCreated();
        $actions = array_column($this->actingAs($viewer)->getJson($this->on($plan))->assertOk()->json('data.activities'), 'action');
        $this->assertNotContains('suppliers.contacted', $actions);
    }

    public function test_a_viewer_does_not_see_that_a_payment_was_made(): void
    {
        $plan = $this->plan();
        $this->postJson($this->on($plan, '/milestones'), ['title' => 'Pay the caterer', 'kind' => 'payment'])->assertCreated();
        $payment = $plan->milestones()->where('title', 'Pay the caterer')->sole();
        $this->patchJson($this->on($plan, "/milestones/{$payment->ulid}"), ['completed' => true])->assertOk();
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $seen = collect($this->actingAs($viewer)->getJson($this->on($plan))->assertOk()->json('data.milestones'))->firstWhere('id', $payment->ulid);
        $this->assertNull($seen['completed_at'] ?? null);
    }

    public function test_order_and_leave_ask_who_is_calling_too(): void
    {
        $plan = $this->plan();
        $ids = $plan->tasks()->pluck('ulid')->reverse()->values()->all();
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $this->actingAs($viewer)->putJson($this->on($plan, '/tasks/order'), ['ids' => $ids])->assertForbidden();
        foreach ([$this->attacker, $this->admin] as $user) {
            $this->actingAs($user)->putJson($this->on($plan, '/tasks/order'), ['ids' => $ids])->assertNotFound();
            $this->postJson($this->on($plan, '/leave'))->assertNotFound();
        }
        $this->assertSame(array_reverse($ids), $plan->tasks()->pluck('ulid')->all());
    }

    public function test_an_inquiry_from_a_plan_needs_an_editor_and_tells_the_supplier_nothing_about_it(): void
    {
        $plan = $this->plan(['title' => 'SECRET-PLAN-TITLE']);
        $studio = $this->supplier('Studio');
        $owner = $this->member($studio, 'studio@example.test');
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        foreach ([$viewer, $this->attacker, $this->admin] as $user) {
            $this->actingAs($user);
            $this->inquire($plan, $studio->slug)->assertUnprocessable();
        }
        $this->asGuest();
        $this->inquire($plan, $studio->slug)->assertUnprocessable();
        $this->assertSame(0, SupplierInquiry::count());

        $this->actingAs($this->customer);
        $this->inquire($plan, $studio->slug)->assertCreated()->assertDontSee($plan->ulid);
        $list = $this->actingAs($owner)->getJson("/api/v1/supplier/businesses/{$studio->ulid}/inquiries")->assertOk()->assertJsonCount(1, 'data');
        $this->assertStringNotContainsString('event_plan', $list->getContent());
        $this->assertStringNotContainsString($plan->ulid, $list->getContent());
        $this->assertStringNotContainsString('SECRET-PLAN-TITLE', $list->getContent().json_encode(DB::table('notifications')->get()));
    }

    // ---- Publishing and moderation ---------------------------------------------------------------------------------

    public function test_the_address_of_a_published_plan_does_not_keep_an_old_title(): void
    {
        $plan = $this->plan(['title' => 'Ana Cruz and Ben Reyes']);
        $template = $this->published($plan, ['visibility' => 'public']);
        $this->decide($template, 'reject', ['version' => 1, 'reason' => 'Remove the names of people'])->assertOk();
        $this->actingAs($this->customer)->patchJson($this->on($plan), ['title' => 'Garden wedding'])->assertOk();
        $this->published($plan, ['visibility' => 'public']);
        $this->decide($template, 'approve', ['version' => 2])->assertOk();
        $this->assertStringNotContainsString('ana-cruz', $this->asGuest()->getJson('/api/v1/event-plans')->assertOk()->assertJsonCount(1, 'data')->json('data.0.slug'));
    }

    /** @return array<string, array{string}> */
    public static function hiddenContacts(): array
    {
        return [
            'no-break spaces' => ["Call 0917\u{00A0}555\u{00A0}0100"],
            'en dashes' => ["Call 0917\u{2013}555\u{2013}0100"],
            'slashes' => ['Call 0917/555/0100'],
            'profile link' => ['Message me on facebook.com/ana.cruz.official'],
        ];
    }

    #[DataProvider('hiddenContacts')]
    public function test_contact_details_in_another_spelling_are_refused(string $text): void
    {
        $plan = $this->plan(['description' => $text]);
        $this->publish($plan)->assertUnprocessable();
    }

    public function test_nothing_goes_public_without_an_admin_and_edits_wait_too(): void
    {
        $plan = $this->plan(['description' => 'First text']);
        $template = $this->published($plan, ['visibility' => 'public']);
        $url = "/api/v1/event-plans/{$template->slug}";
        $this->asGuest()->getJson($url)->assertNotFound();
        $this->get("/event-plans/{$template->slug}")->assertNotFound();
        $this->copyPlan($template, $this->attacker)->assertNotFound();
        $this->postJson('/api/v1/reports', ['target_type' => 'event_plan', 'target' => $template->slug, 'reason' => 'spam'])->assertNotFound();
        $this->decide($template, 'approve', ['version' => 1])->assertOk();

        // Edited, and submitted again: readers and copies keep the approved text.
        $this->actingAs($this->customer)->patchJson($this->on($plan), ['title' => 'Swapped title', 'description' => 'Swapped text'])->assertOk();
        $this->publish($plan, ['visibility' => 'public'])->assertOk();
        $this->asGuest()->getJson($url)->assertOk()->assertJsonPath('data.description', 'First text')->assertDontSee('Swapped');
        $this->getJson('/api/v1/event-plans')->assertDontSee('Swapped');
        $this->copyPlan($template, $this->attacker)->assertCreated()->assertJsonPath('data.description', 'First text')->assertJsonPath('data.source.title', 'Our garden wedding');
        $this->decide($template, 'approve', ['version' => 1])->assertConflict();
    }

    public function test_a_plan_taken_down_cannot_be_put_back_by_its_owner(): void
    {
        $plan = $this->plan();
        $template = $this->published($plan);
        $url = "/api/v1/event-plans/{$template->slug}";
        $this->decide($template, 'hide')->assertOk();

        $this->publish($plan)->assertConflict();
        $this->deleteJson($this->on($plan, '/publication'))->assertOk();
        $this->publish($plan)->assertConflict();
        $this->publish($plan, ['visibility' => 'public'])->assertOk();
        $this->asGuest()->getJson($url)->assertNotFound();
        $this->copyPlan($template, $this->attacker)->assertNotFound();

        // Suspension ends the waiting review, so there is nothing left to approve.
        $this->decide($template, 'suspend-publishing')->assertOk();
        $this->decide($template, 'approve', ['version' => 2])->assertConflict();
        foreach (['public', 'unlisted'] as $visibility) {
            $this->publish($plan, ['visibility' => $visibility])->assertForbidden();
        }
        $second = $this->plan(['title' => 'Another plan']);
        $this->publish($second)->assertForbidden();
        $this->asGuest()->getJson($url)->assertNotFound();
    }

    public function test_an_unlisted_plan_is_never_listed_and_tells_search_engines_to_stay_away(): void
    {
        $template = $this->published($this->plan());
        $this->assertMatchesRegularExpression('/-[a-z0-9]{12}$/', $template->slug);
        $this->asGuest()->getJson('/api/v1/event-plans?q=garden')->assertOk()->assertJsonCount(0, 'data');
        $this->get("/event-plans/{$template->slug}")->assertOk()->assertHeader('X-Robots-Tag', 'noindex');
        // Neither the plan's address nor its codes open anything.
        $this->getJson("/api/v1/event-plans/{$template->ulid}")->assertNotFound();
        $this->getJson("/api/v1/event-plans/{$template->id}")->assertNotFound();
    }

    public function test_search_treats_wildcards_and_quotes_as_text(): void
    {
        $template = $this->published($this->plan(), ['visibility' => 'public']);
        $this->decide($template, 'approve', ['version' => 1])->assertOk();
        $this->asGuest()->getJson('/api/v1/event-plans?q=garden')->assertOk()->assertJsonCount(1, 'data');
        foreach (['%', '_', '!', "' OR 1=1 --", '") OR 1=1 --'] as $q) {
            $this->getJson('/api/v1/event-plans?'.http_build_query(['q' => $q]))->assertOk()->assertJsonCount(0, 'data');
        }
        $this->getJson('/api/v1/event-plans?sort='.urlencode('id;DROP TABLE users'))->assertUnprocessable();
        $this->getJson('/api/v1/event-plans?q[]=a&location[]=b')->assertUnprocessable();
    }

    public function test_the_page_of_a_published_plan_escapes_what_people_typed(): void
    {
        $evil = '"><script>alert(1)</script>';
        $template = $this->published($this->plan(['title' => $evil]), ['creator_name' => $evil]);
        $html = $this->asGuest()->get("/event-plans/{$template->slug}")->assertOk()->getContent();
        $this->assertStringNotContainsString('<script>alert(1)', $html);
        $this->assertStringContainsString('&lt;script&gt;alert(1)', $html);
        $this->assertStringNotContainsString($this->customer->name, $html);
        $this->assertStringNotContainsString($this->customer->email, $html);
    }

    // ---- "Use this plan", views and copies -------------------------------------------------------------------------

    public function test_a_copy_does_not_name_a_supplier_that_is_no_longer_public(): void
    {
        $plan = $this->plan();
        $gone = $this->supplier('Vanished Studio');
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $gone->slug])->assertCreated();
        $template = $this->published($plan);
        $gone->forceFill(['status' => 'suspended'])->save();

        $copy = $this->copyPlan($template, $this->attacker)->assertCreated()->assertDontSee('Vanished Studio')->json('data');
        $row = "/api/v1/me/event-plans/{$copy['id']}/suppliers/{$copy['suppliers'][0]['id']}";
        $changed = $this->patchJson($row, ['notes' => 'Who is this?'])->assertOk();
        $this->assertNotContains('Vanished Studio', array_column($changed->json('data.activities'), 'subject'), 'The activity list names it.');
    }

    public function test_the_account_export_does_not_name_a_copied_supplier_that_is_no_longer_public(): void
    {
        $plan = $this->plan();
        $gone = $this->supplier('Vanished Studio');
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $gone->slug])->assertCreated();
        $template = $this->published($plan);
        $gone->forceFill(['status' => 'suspended'])->save();
        $this->copyPlan($template, $this->attacker)->assertCreated();
        $this->assertNotContains('Vanished Studio', array_column($this->getJson('/api/v1/me/export')->assertOk()->json('data.event_plans.0.suppliers'), 'name'));
    }

    public function test_one_person_counts_as_one_copy_however_often_they_try(): void
    {
        $template = $this->published($this->plan());
        $key = (string) Str::uuid();
        $first = $this->copyPlan($template, $this->attacker, ['request_key' => $key])->assertCreated()->json('data.id');
        $this->copyPlan($template, $this->attacker, ['request_key' => $key])->assertOk()->assertJsonPath('data.id', $first);
        $this->copyPlan($template, $this->attacker)->assertCreated();
        $this->copyPlan($template, $this->customer)->assertCreated();
        $this->assertSame(1, $template->fresh()->copies_count);

        // The key belongs to its account: another person's key opens nothing of theirs.
        $other = $this->user('customer', 'other@example.test');
        $this->assertNotSame($first, $this->copyPlan($template, $other, ['request_key' => $key])->assertCreated()->json('data.id'));
        $this->assertSame(2, $template->fresh()->copies_count);
    }

    public function test_a_deleted_copy_counts_once_until_the_purge_forgets_it(): void
    {
        $template = $this->published($this->plan());
        $copy = $this->copyPlan($template, $this->attacker)->assertCreated()->json('data.id');
        $this->deleteJson("/api/v1/me/event-plans/{$copy}")->assertNoContent();
        $this->copyPlan($template, $this->attacker)->assertCreated();
        $this->assertSame(1, $template->fresh()->copies_count);
        EventPlan::query()->where('owner_user_id', $this->attacker->id)->get()->each->delete();
        $this->travel(31)->days();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->copyPlan($template, $this->attacker)->assertCreated();
        // Accepted limit (security audit L5): nothing about the deleted copy is kept, so it counts again.
        $this->assertSame(2, $template->fresh()->copies_count);
    }

    public function test_a_guest_cannot_add_views_by_changing_the_browser(): void
    {
        $template = $this->published($this->plan());
        $this->asGuest();
        foreach (['Mozilla/5.0 A', 'Mozilla/5.0 B', 'Mozilla/5.0 C'] as $agent) {
            $this->withHeader('User-Agent', $agent)->postJson("/api/v1/event-plans/{$template->slug}/views")->assertNoContent();
        }
        $this->assertSame(1, $template->fresh()->views_count);
    }

    public function test_plans_cannot_be_made_and_deleted_without_end(): void
    {
        $made = 0;
        for ($i = 0; $i < EventPlanService::MAX_PLANS + 5; $i++) {
            $this->travel(3)->seconds(); // stays under the general limit of 60 requests a minute
            $response = $this->actingAs($this->customer)->postJson('/api/v1/me/event-plans', ['request_key' => (string) Str::uuid(), 'title' => 'Loop', 'event_type' => 'wedding']);
            if ($response->status() !== 201) {
                break;
            }
            $made++;
            $this->deleteJson('/api/v1/me/event-plans/'.$response->json('data.id'))->assertNoContent();
        }
        $this->assertLessThanOrEqual(EventPlanService::MAX_PLANS, $made, DB::table('event_plan_tasks')->count().' task rows of deleted plans are kept for 30 days.');
    }

    public function test_copies_invites_and_publishing_have_an_hourly_limit(): void
    {
        $template = $this->published($this->plan());
        for ($i = 0; $i < 10; $i++) {
            $this->copyPlan($template, $this->attacker)->assertCreated();
        }
        $this->copyPlan($template, $this->attacker)->assertTooManyRequests();
        $plan = EventPlan::where('owner_user_id', $this->customer->id)->first();
        for ($i = 0; $i < 9; $i++) {
            $this->publish($plan)->assertOk();
        }
        $this->publish($plan)->assertTooManyRequests();
        for ($i = 0; $i < 20; $i++) {
            $this->invite($plan, 'same@example.test');
        }
        $this->actingAs($this->customer)->postJson($this->on($plan, '/invites'), ['email' => 'same@example.test', 'role' => 'viewer'])->assertTooManyRequests();
    }

    // ---- Admins ----------------------------------------------------------------------------------------------------

    /** @return array<string, array{string, string, string}> */
    public static function adminEndpoints(): array
    {
        return [ // method, path, permission it needs
            'queue' => ['get', '/event-plans', 'reports.manage'],
            'one plan' => ['get', '/event-plans/{template}', 'reports.manage'],
            'approve' => ['post', '/event-plans/{template}/approve', 'reports.manage'],
            'reject' => ['post', '/event-plans/{template}/reject', 'reports.manage'],
            'hide' => ['post', '/event-plans/{template}/hide', 'reports.manage'],
            'restore' => ['post', '/event-plans/{template}/restore', 'reports.manage'],
            'suspend' => ['post', '/event-plans/{template}/suspend-publishing', 'reports.manage'],
            'allow' => ['post', '/event-plans/{template}/allow-publishing', 'reports.manage'],
            'numbers' => ['get', '/event-plan-analytics', 'analytics.platform'],
            'export' => ['get', '/event-plan-analytics.csv', 'data.export'],
            'weights' => ['get', '/event-plan-weights', 'settings.manage'],
            'change weights' => ['put', '/event-plan-weights', 'settings.manage'],
        ];
    }

    #[DataProvider('adminEndpoints')]
    public function test_an_admin_without_the_permission_is_refused(string $method, string $path, string $permission): void
    {
        $template = $this->published($this->plan(), ['visibility' => 'public']);
        Role::findByName('super_admin', 'web')->revokePermissionTo($permission);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $url = '/api/v1/admin'.strtr($path, ['{template}' => $template->ulid]);
        $body = ['reason' => 'Because of a test', 'version' => 1];
        $audits = AuditLog::count();
        foreach ([$this->user('super_admin', 'super@example.test'), $this->customer, $this->attacker] as $user) {
            $this->actingAs($user)->json($method, $url, $body)->assertForbidden();
        }
        $this->asGuest()->json($method, $url, $body)->assertUnauthorized();
        $this->assertSame($audits, AuditLog::count());
        $this->assertSame('pending', EventPlanTemplateVersion::sole()->status->value);
        $this->assertNull($template->fresh()->hidden_at);
    }

    public function test_every_admin_decision_needs_a_reason_and_leaves_a_full_audit_row(): void
    {
        $template = $this->published($this->plan(), ['visibility' => 'public']);
        $steps = [ // action, version, audit action, status before and after
            ['approve', 1, 'approved', 'private', 'public'],
            ['hide', null, 'hidden', 'public', 'hidden'],
            ['restore', null, 'restored', 'hidden', 'public'],
            ['suspend-publishing', null, 'publishing_suspended', 'allowed', 'suspended'],
            ['allow-publishing', null, 'publishing_allowed', 'suspended', 'allowed'],
        ];
        foreach ($steps as [$action, $version, $logged, $before, $after]) {
            $this->decide($template, $action, ['reason' => '    '] + array_filter(['version' => $version]))->assertUnprocessable();
            $this->decide($template, $action, ['reason' => "Reason for {$action}"] + array_filter(['version' => $version]))->assertOk();
            $log = AuditLog::where('action', "event_plan.{$logged}")->sole();
            $this->assertSame([$this->admin->id, "Reason for {$action}"], [$log->actor_user_id, $log->reason]);
            $this->assertEquals(['before' => $before, 'after' => $after], $log->changes['status']);
        }
    }

    public function test_the_private_plan_stays_closed_to_the_admin_who_reviews_its_snapshot(): void
    {
        $plan = $this->plan();
        $plan->tasks()->update(['notes' => 'SECRET-TASK-NOTE']);
        $plan->budgetItems()->update(['actual_amount' => '7777.77', 'quote_notes' => 'SECRET-QUOTE']);
        $this->planMember($plan, 'editor', 'secret-member@example.test');
        $template = $this->published($plan, ['visibility' => 'public']);
        $super = $this->user('super_admin', 'super@example.test');
        $seen = $this->actingAs($super)->getJson("/api/v1/admin/event-plans/{$template->ulid}")->assertOk()->getContent().$this->getJson('/api/v1/admin/event-plans')->assertOk()->getContent();
        foreach (['SECRET', '7777.77', 'secret-member', 'Editor Person', $plan->ulid, $plan->event_date->toDateString(), $this->customer->email] as $private) {
            $this->assertStringNotContainsString($private, $seen);
        }
        $this->getJson($this->on($plan))->assertNotFound();
        $this->getJson("/api/v1/admin/event-plans/{$plan->ulid}")->assertNotFound();
    }

    // ---- Browser protection ----------------------------------------------------------------------------------------

    public function test_changes_from_the_browser_need_the_csrf_token(): void
    {
        $plan = $this->plan();
        $template = $this->published($plan);
        $this->app['env'] = 'csrf-check'; // Laravel skips the token while the environment is "testing".
        foreach ([$this->on($plan, '/tasks'), $this->on($plan, '/publication'), "/api/v1/event-plans/{$template->slug}/copy", "/api/v1/event-plans/{$template->slug}/views", '/api/v1/event-plan-invites/'.str_repeat('a', 48).'/accept'] as $url) {
            $this->assertSame(419, $this->actingAs($this->customer)->postJson($url, [])->status(), $url);
        }
    }

    public function test_the_pages_of_a_private_plan_carry_no_data_and_need_a_session(): void
    {
        $plan = $this->plan(['title' => 'SECRET-PLAN-TITLE']);
        $this->actingAs($this->attacker)->get("/account/plans/{$plan->ulid}")->assertOk()->assertDontSee('SECRET-PLAN-TITLE');
        $this->asGuest()->get("/account/plans/{$plan->ulid}")->assertRedirect('/sign-in?'.http_build_query(['redirect' => "/account/plans/{$plan->ulid}"]));
    }

    // ---- Erasure ---------------------------------------------------------------------------------------------------

    public function test_the_creator_name_leaves_copies_even_when_the_original_was_purged_first(): void
    {
        $plan = $this->plan();
        $template = $this->published($plan, ['creator_name' => 'Bea Secret']);
        $copy = EventPlan::where('ulid', $this->copyPlan($template, $this->attacker)->assertCreated()->json('data.id'))->sole();
        $this->actingAs($this->customer)->deleteJson($this->on($plan))->assertNoContent();
        $this->travel(31)->days();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->customer->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()])->save();
        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertNull($copy->fresh()->source_creator_name);
    }

    public function test_an_anonymized_inquiry_no_longer_points_to_the_customer_through_the_plan(): void
    {
        $plan = $this->plan();
        $studio = $this->supplier('Studio');
        $this->inquire($plan, $studio->slug)->assertCreated();
        $this->travel(13)->months();
        $this->artisan('retention:purge')->assertSuccessful();
        $inquiry = SupplierInquiry::sole();
        $this->assertNotNull($inquiry->anonymized_at);
        $this->assertNull($inquiry->event_plan_id);
    }

    public function test_a_purged_member_leaves_no_name_or_email_behind(): void
    {
        $plan = $this->plan();
        $friend = $this->user('customer', 'friend@example.test', 'Friendly Person');
        $token = $this->invite($plan, 'friend@example.test', 'editor');
        $this->actingAs($friend)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertOk();
        $this->postJson($this->on($plan, '/tasks'), ['title' => 'Food tasting', 'category' => 'Food'])->assertCreated();
        $friend->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()])->save();
        $this->travel(31)->days();
        $this->artisan('event-plans:remind')->assertSuccessful();
        $this->artisan('account:purge-deleted')->assertSuccessful();

        $view = $this->actingAs($this->customer)->getJson($this->on($plan))->assertOk()->getContent();
        $rows = json_encode(['members' => DB::table('event_plan_members')->get(), 'activity' => DB::table('event_plan_activities')->get(), 'audit' => DB::table('audit_logs')->get()]);
        foreach (['Friendly Person', 'friend@example.test'] as $personal) {
            $this->assertStringNotContainsString($personal, $view);
            $this->assertStringNotContainsString($personal, (string) $rows);
        }
        $this->assertStringNotContainsString('Friendly Person', (string) json_encode(DB::table('notifications')->get()), 'notifications of the owner');
    }
}
