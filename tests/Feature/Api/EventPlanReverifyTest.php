<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\EventPlan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/**
 * Second look at the fixes of the event planner audit (WP-6.1, 2026-12-25). Each test passes when the app is safe.
 */
class EventPlanReverifyTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private User $stranger;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->stranger = $this->user('customer', 'stranger@example.test', 'Stranger Person');
    }

    private function asGuest(): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this;
    }

    // ---- M3: contact details in a published version ------------------------------------------------------------------

    /** @return array<string, array{string}> */
    public static function stillHidden(): array
    {
        return [
            'full-width digits' => ["Call \u{FF10}\u{FF19}\u{FF11}\u{FF17}\u{FF15}\u{FF15}\u{FF15}\u{FF10}\u{FF11}\u{FF10}\u{FF10}"],
            'line breaks' => ["Call\n0917\n555\n0100"],
            'commas' => ['Call 0917,555,0100'],
            'dot after every digit' => ['Call 0.9.1.7.5.5.5.0.1.0.0'],
            'glued to a word' => ['Globe09175550100'],
            'starts like a date' => ['Call 0917-12-34-567'],
            'short link' => ['See bit.ly/ana-wedding'],
            'link page' => ['See linktr.ee/anacruz'],
            'spaced link' => ['See fb . com/anacruz'],
        ];
    }

    #[DataProvider('stillHidden')]
    public function test_contact_details_cannot_be_shared_by_link(string $text): void
    {
        $this->publish($this->plan(['description' => $text]))->assertUnprocessable();
    }

    public function test_every_text_a_reader_sees_is_checked(): void
    {
        $plan = $this->plan();
        $contact = 'Call 0917 555 0100';
        $this->publish($plan, ['creator_name' => $contact])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['creator_name']]]);
        foreach (['title', 'theme', 'description'] as $field) {
            $this->patchJson($this->on($plan), [$field => $contact])->assertOk();
            $this->publish($plan)->assertUnprocessable()->assertJsonStructure(['error' => ['details' => [$field]]]);
            $this->patchJson($this->on($plan), [$field => 'Garden wedding'])->assertOk();
        }
        $rows = [
            ['tasks', 'tasks', ['title' => $contact, 'category' => 'Food']], ['tasks', 'tasks', ['title' => 'Food', 'category' => $contact]],
            ['milestones', 'milestones', ['title' => $contact]], ['budget-items', 'budgetItems', ['name' => $contact]],
            ['inspirations', 'inspirations', ['title' => $contact]], ['inspirations', 'inspirations', ['title' => 'Flowers', 'group' => $contact]],
        ];
        foreach ($rows as [$list, $relation, $body]) {
            $this->postJson($this->on($plan, "/{$list}"), $body)->assertCreated();
            $this->publish($plan)->assertUnprocessable()->assertJsonStructure(['error' => ['details' => [Str::snake($relation)]]]);
            $plan->{$relation}()->reorder()->orderByDesc('id')->first()->delete();
        }
        $this->publish($plan)->assertOk();
    }

    /** @return array<string, array{string}> */
    public static function normalTexts(): array
    {
        return [
            'amount' => ['Our budget is 1,500,000.00'], 'time' => ['From 9:00-17:00'], 'names' => ['St. Peter church with Dr. Santos'],
            'paper size' => ['Invitations are 8.5x11'], 'date with dashes' => ['Before 2026-12-25'],
            'date with slashes' => ['Before 12/25/2026'], 'days and year' => ['Moved from June 10-15 2026'], 'years' => ['Season 2026-2027'],
            'price range' => ['Set aside 25000-30000 pesos'], 'guest options' => ['Quotes for 100/150/200 guests'],
            'a schedule' => ['Church 09:00, photos 10:00, lunch 1:30, ends 9:15'], 'date and guests' => ['On 09/15/2026 150 guests, 09/16/2026 100'], 'dates' => ['From 2026-09-12 to 2026-10-15'],
            'brand' => ['Order J.CO donuts'], 'missing space' => ['Book the venue.Site visit next week'],
        ];
    }

    #[DataProvider('normalTexts')]
    public function test_normal_texts_can_be_published(string $text): void
    {
        $this->publish($this->plan(['description' => $text]))->assertOk();
    }

    // ---- D4: businesses of people in the plan ------------------------------------------------------------------------

    public function test_photos_of_the_owners_business_are_left_out_like_the_business_itself(): void
    {
        $own = $this->supplier('Own Studio');
        $own->members()->attach($this->customer->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $photo = $this->photoOf($own);
        $plan = $this->plan();
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $own->slug])->assertCreated();
        $this->postJson($this->on($plan, '/inspirations'), ['photo' => $photo->ulid])->assertCreated();
        $template = $this->published($plan);

        $page = $this->asGuest()->getJson("/api/v1/event-plans/{$template->slug}")->assertOk();
        $page->assertJsonCount(0, 'data.suppliers');
        $this->assertStringNotContainsString('Own Studio', $page->getContent(), 'cover and inspiration');
    }

    public function test_a_members_business_is_left_out_too(): void
    {
        $plan = $this->plan();
        $member = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $theirs = $this->supplier('Quiet Studio');
        $theirs->members()->attach($member->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->actingAs($this->customer)->postJson($this->on($plan, '/suppliers'), ['supplier' => $theirs->slug])->assertCreated();
        $choices = ['creator_name' => 'Bea', 'include_budget' => false, 'include_suppliers' => true, 'include_inspiration' => false];
        $this->postJson($this->on($plan, '/publication/preview'), $choices)->assertOk()->assertJsonCount(0, 'data.suppliers'); // Accepted (audit RV-5): the owner can notice it, and the invite page says so.
    }

    // ---- L1: a stranger learns nothing -------------------------------------------------------------------------------

    public function test_a_real_and_an_unknown_plan_answer_a_stranger_the_same(): void
    {
        $plan = $this->plan();
        $this->published($plan);
        $task = $plan->tasks()->first()->ulid;
        $member = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $row = $plan->members()->where('user_id', $member->id)->sole()->ulid;
        $routes = [
            ['get', ''], ['patch', ''], ['delete', ''], ['get', '/recommendations'], ['get', '/recommendations?category=nope'], ['post', '/suppliers'], ['patch', '/suppliers/x'], ['delete', '/suppliers/x'],
            ['post', '/invites'], ['patch', "/members/{$row}"], ['delete', "/members/{$row}"], ['post', '/leave'], ['get', '/publication'], ['post', '/publication/preview'], ['post', '/publication'], ['delete', '/publication'],
            ['put', '/tasks/order'], ['post', '/tasks'], ['patch', "/tasks/{$task}"], ['delete', "/tasks/{$task}"], ['post', '/budget-items'], ['post', '/milestones'], ['post', '/inspirations'],
        ];
        $answer = function (string $method, string $url, array $body): array {
            $response = $this->json($method, $url, $body);

            return [$response->status(), collect($response->json('error'))->except('requestId')->all(), collect($response->headers->keys())->sort()->values()->all()];
        };
        $this->actingAs($this->stranger);
        foreach ($routes as [$method, $path]) {
            foreach ([[], ['title' => '', 'email' => 'x', 'ids' => 'x', 'status' => 'x']] as $body) {
                $this->travel(3)->seconds();
                $real = $answer($method, $this->on($plan, $path), $body);
                $this->assertSame(404, $real[0], "{$method} {$path}");
                $this->assertSame($answer($method, '/api/v1/me/event-plans/'.Str::ulid().$path, $body), $real, "{$method} {$path}");
            }
        }
        // The hourly limits count only what the caller did successfully, so they say nothing about a plan either.
        for ($i = 0; $i < 25; $i++) {
            $this->travel(3)->seconds();
            $this->postJson($this->on($plan, '/publication'), [])->assertNotFound();
            $this->postJson($this->on($plan, '/invites'), [])->assertNotFound();
        }
    }

    // ---- L2, L3: what a viewer can reach -----------------------------------------------------------------------------

    public function test_a_viewer_finds_no_payment_or_inquiry_on_any_endpoint(): void
    {
        $plan = $this->plan();
        $studio = $this->supplier('Studio');
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $studio->slug])->assertCreated();
        $this->patchJson($this->on($plan, '/suppliers/'.$plan->planSuppliers()->sole()->ulid), ['notes' => 'SECRET-SUPPLIER-NOTE'])->assertOk();
        $this->postJson($this->on($plan, '/milestones'), ['title' => 'SECRET-DEPOSIT', 'kind' => 'payment', 'due_date' => now('Asia/Manila')->addDay()->toDateString()])->assertCreated();
        $this->postJson($this->on($plan, '/budget-items'), ['name' => 'Extra', 'actual_amount' => '7654.32', 'payment_status' => 'partial', 'quote_notes' => 'SECRET-QUOTE'])->assertCreated();
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $this->patchJson($this->on($plan, '/tasks/'.$plan->tasks()->first()->ulid), ['assignee' => $viewer->ulid, 'due_date' => now('Asia/Manila')->addDay()->toDateString()])->assertOk();
        $this->postJson("/api/v1/suppliers/{$studio->slug}/inquiries", ['contact_name' => 'Bea', 'contact_mobile' => '0917 555 0100', 'message' => 'Hello', 'consent' => true, 'event_plan' => $plan->ulid])->assertCreated();
        $this->artisan('event-plans:remind')->assertSuccessful();

        $this->actingAs($viewer);
        $seen = $this->getJson($this->on($plan))->assertOk()->getContent()
            .$this->getJson('/api/v1/me/event-plans')->assertOk()->getContent()
            .$this->getJson($this->on($plan, '/recommendations'))->assertOk()->getContent()
            .json_encode(DB::table('notifications')->where('notifiable_id', $viewer->id)->get());
        $export = $this->getJson('/api/v1/me/export')->assertOk();
        $seen .= $export->getContent();
        $this->assertStringContainsString('event_plan.due_soon', $seen);
        foreach (['SECRET-', '7654.32', 'payment_status', 'actual_amount', 'suppliers.contacted', '"inquiry"', 'budget-items.', 'milestones.'] as $hidden) {
            $this->assertStringNotContainsString($hidden, $seen);
        }
        $this->getJson($this->on($plan, '/publication'))->assertForbidden();
    }

    // ---- What readers and copiers get --------------------------------------------------------------------------------

    public function test_a_reader_and_a_copier_get_nothing_private(): void
    {
        $date = now('Asia/Manila')->addDays(400)->toDateString();
        $plan = $this->plan(['event_date' => $date]);
        $this->planMember($plan, 'editor', 'editor-secret@example.test');
        $gone = $this->supplier('SECRET-GONE-STUDIO');
        $this->actingAs($this->customer)->postJson($this->on($plan, '/suppliers'), ['supplier' => $gone->slug])->assertCreated();
        $this->postJson($this->on($plan, '/tasks'), ['title' => 'By hand', 'category' => 'Food', 'notes' => 'SECRET-TASK', 'due_date' => now('Asia/Manila')->addDays(390)->toDateString()])->assertCreated();
        $this->postJson($this->on($plan, '/milestones'), ['title' => 'SECRET-DEPOSIT', 'kind' => 'payment', 'due_date' => $date])->assertCreated();
        $this->postJson($this->on($plan, '/milestones'), ['title' => 'SECRET-FOLLOW', 'kind' => 'follow_up', 'due_date' => $date])->assertCreated();
        $this->postJson($this->on($plan, '/budget-items'), ['name' => 'Extra', 'actual_amount' => '7654.32', 'payment_status' => 'partial', 'quote_notes' => 'SECRET-QUOTE'])->assertCreated();
        $this->postJson($this->on($plan, '/inspirations'), ['title' => 'Idea', 'notes' => 'SECRET-IDEA'])->assertCreated();
        $template = $this->published($plan);
        $gone->forceFill(['status' => SupplierStatus::Suspended])->save();

        $seen = $this->asGuest()->getJson("/api/v1/event-plans/{$template->slug}")->assertOk()->getContent()
            .$this->get("/event-plans/{$template->slug}")->assertOk()->getContent();
        $copy = $this->copyPlan($template, $this->stranger)->assertCreated();
        $seen .= $copy->getContent().$this->getJson('/api/v1/me/event-plans/'.$copy->json('data.id').'/recommendations')->assertOk()->getContent().$this->getJson('/api/v1/me/export')->assertOk()->getContent();
        foreach (['SECRET', $date, '7654.32', 'Bea Secret', 'bea-secret@', 'editor-secret@', 'Editor Person', $plan->ulid, $this->customer->ulid] as $private) {
            $this->assertStringNotContainsString($private, $seen);
        }
    }

    // ---- M1: erasure --------------------------------------------------------------------------------------------------

    public function test_a_purged_creators_name_in_the_title_leaves_copies_too(): void
    {
        $plan = $this->plan(['title' => 'Bea Secret and Ben wedding']);
        $copy = EventPlan::where('ulid', $this->copyPlan($this->published($plan), $this->stranger)->assertCreated()->json('data.id'))->sole();
        $this->customer->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()])->save();
        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertNull($copy->fresh()->source_creator_name);
        $this->assertSame(0, DB::table('event_plans')->whereNotNull('source_title')->count());
        $this->assertStringNotContainsString('Bea Secret', $this->actingAs($this->stranger)->getJson($this->on($copy))->assertOk()->getContent());
    }

    // ---- M4: rows without end ----------------------------------------------------------------------------------------

    public function test_the_activity_of_one_plan_does_not_grow_without_end(): void
    {
        $plan = $this->plan();
        $task = $this->on($plan, '/tasks/'.$plan->tasks()->first()->ulid);
        for ($i = 0; $i < 300; $i++) {
            $this->travel(2)->seconds(); // the general limit of 60 requests a minute is never met
            $this->patchJson($task, ['completed' => $i % 2 === 0])->assertOk();
        }
        $this->travel(2)->years();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->artisan('model:prune')->assertSuccessful();
        $this->assertLessThan(300, $plan->activities()->count(), 'Only the newest 20 rows are ever shown.');
    }

    // ---- Invite links ------------------------------------------------------------------------------------------------

    public function test_an_expired_invite_link_no_longer_names_the_plan_or_its_owner(): void
    {
        $plan = $this->plan();
        $url = $this->postJson($this->on($plan, '/invites'), ['email' => 'friend@example.test', 'role' => 'viewer'])->assertCreated()->json('invite_url');
        $this->travel(8)->days();
        $body = $this->asGuest()->getJson('/api/v1/event-plan-invites/'.Str::afterLast($url, '/'))->getContent();
        $this->assertStringNotContainsString('Our garden wedding', $body);
        $this->assertStringNotContainsString('Bea Secret', $body);
    }

    public function test_the_invite_page_tells_search_engines_to_stay_away_and_holds_no_plan_data(): void
    {
        $plan = $this->plan();
        $url = $this->postJson($this->on($plan, '/invites'), ['email' => 'friend@example.test', 'role' => 'viewer'])->assertCreated()->json('invite_url');
        $page = $this->asGuest()->get(parse_url($url, PHP_URL_PATH))->assertOk();
        $this->assertStringNotContainsString('Our garden wedding', $page->getContent());
        $this->assertStringNotContainsString('friend@example.test', $page->getContent());
        $this->assertSame('strict-origin-when-cross-origin', $page->headers->get('Referrer-Policy'));
        $this->assertSame('noindex', $page->headers->get('X-Robots-Tag'));
    }
}
