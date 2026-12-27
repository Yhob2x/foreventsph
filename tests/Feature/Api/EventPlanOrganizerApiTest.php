<?php

namespace Tests\Feature\Api;

use App\Models\EventPlan;
use App\Services\EventPlans\EventPlanService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** The event organizer on top of the planner (WP-6.3 onwards): priority, payments and the event day. */
class EventPlanOrganizerApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    /** @param  array<string, mixed>  $body */
    private function add(EventPlan $plan, string $list, array $body): string
    {
        $this->postJson($this->on($plan, "/{$list}"), $body)->assertCreated();

        return $plan->{EventPlanService::LISTS[$list]['relation']}()->reorder()->latest('id')->value('ulid');
    }

    public function test_tasks_have_a_priority(): void
    {
        $plan = $this->plan();
        $this->getJson($this->on($plan))->assertJsonPath('data.tasks.0.priority', 'normal');
        $task = $plan->tasks()->first()->ulid;
        $this->patchJson($this->on($plan, "/tasks/{$task}"), ['priority' => 'high'])->assertOk()->assertJsonPath('data.tasks.0.priority', 'high');
        $this->patchJson($this->on($plan, "/tasks/{$task}"), ['priority' => 'urgent'])->assertUnprocessable();
    }

    public function test_recorded_payments_count_exactly_and_decide_the_payment_status(): void
    {
        $plan = $this->plan(['budget_total' => '1000.00', 'checklist' => 'empty']);
        $cake = $this->add($plan, 'budget-items', ['name' => 'Cake', 'planned_amount' => '300.00', 'quoted_amount' => '320.50']);
        $first = $this->add($plan, 'payments', ['description' => 'Deposit', 'amount' => '100.25', 'paid_on' => '2026-12-01', 'budget_item' => $cake]);
        $this->getJson($this->on($plan))->assertOk()
            ->assertJsonPath('data.budget.items.0.payment_status', 'partial')->assertJsonPath('data.budget.items.0.paid_amount', '100.25')
            ->assertJsonPath('data.budget.items.0.difference', '199.75')->assertJsonPath('data.budget.actual', '100.25')->assertJsonPath('data.budget.to_pay', '220.25')
            ->assertJsonPath('data.budget.quoted', '320.50')->assertJsonPath('data.budget.payments.0.budget_item', $cake);

        // The actual cost is now known: what is left to pay follows from it.
        $this->patchJson($this->on($plan, "/budget-items/{$cake}"), ['actual_amount' => '320.50'])->assertOk()
            ->assertJsonPath('data.budget.to_pay', '220.25')->assertJsonPath('data.budget.items.0.difference', '-20.50')->assertJsonPath('data.budget.items.0.is_over', true)->assertJsonPath('data.budget.used_percent', 32);
        $this->add($plan, 'payments', ['description' => 'Rest', 'amount' => '220.25', 'paid_on' => '2026-12-02', 'budget_item' => $cake]);
        $this->add($plan, 'payments', ['description' => 'Parking', 'amount' => '50.00', 'paid_on' => '2026-12-03']);
        $this->getJson($this->on($plan))->assertJsonPath('data.budget.items.0.payment_status', 'paid')
            ->assertJsonPath('data.budget.paid_total', '370.50')->assertJsonPath('data.budget.actual', '370.50')->assertJsonPath('data.budget.remaining', '629.50')->assertJsonPath('data.budget.payments.0.description', 'Parking');

        // Payments stay when their budget item goes.
        $this->deleteJson($this->on($plan, "/budget-items/{$cake}"))->assertOk()->assertJsonPath('data.budget.paid_total', '370.50')->assertJsonPath('data.budget.actual', '370.50')->assertJsonPath('data.budget.payments.2.budget_item', null);
        $this->deleteJson($this->on($plan, "/payments/{$first}"))->assertOk()->assertJsonPath('data.budget.paid_total', '270.25');

        foreach ([['amount' => '0'], ['amount' => '-5'], ['amount' => '1.005'], ['paid_on' => 'yesterday'], ['description' => '']] as $wrong) {
            $this->postJson($this->on($plan, '/payments'), $wrong + ['description' => 'X', 'amount' => '1', 'paid_on' => '2026-12-01'])->assertUnprocessable();
        }
    }

    public function test_a_payment_cannot_point_at_a_budget_item_of_another_plan(): void
    {
        $other = $this->plan([], $this->user('customer', 'other@example.test'));
        $foreign = $other->budgetItems()->first()->ulid;
        $plan = $this->plan();
        $this->postJson($this->on($plan, '/payments'), ['description' => 'X', 'amount' => '1', 'paid_on' => '2026-12-01', 'budget_item' => $foreign])
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['budget_item']]]);
    }

    public function test_an_entry_cannot_end_before_it_starts_but_may_pass_midnight(): void
    {
        $plan = $this->plan();
        $party = $this->add($plan, 'run-sheet', ['title' => 'Party', 'starts_at' => '22:00', 'ends_at' => '01:00']);
        $wrong = fn ($response) => $response->assertUnprocessable()->assertJsonPath('error.details.ends_at.0', 'The end time is before the start time.');
        $wrong($this->postJson($this->on($plan, '/run-sheet'), ['title' => 'Lunch', 'starts_at' => '14:00', 'ends_at' => '13:00']));
        $wrong($this->patchJson($this->on($plan, "/run-sheet/{$party}"), ['starts_at' => '02:00']));
        $this->patchJson($this->on($plan, "/run-sheet/{$party}"), ['ends_at' => '23:00'])->assertOk();
    }

    public function test_the_event_day_is_in_the_order_of_the_clock(): void
    {
        $plan = $this->plan();
        $entry = fn (string $title, string $time, array $more = []) => $this->add($plan, 'run-sheet', $more + ['title' => $title, 'starts_at' => $time]);
        $entry('Last song', '01:30', ['is_next_day' => true]);
        $photos = $entry('Photos', '15:00');
        $drinks = $entry('Drinks', '15:00');
        $makeup = $entry('Makeup', '06:00', ['ends_at' => '09:30', 'responsible' => 'Tita Baby', 'location' => 'Room 4']);
        $titles = fn () => array_column($this->getJson($this->on($plan))->json('data.run_sheet'), 'title');
        $this->assertSame(['Makeup', 'Photos', 'Drinks', 'Last song'], $titles());
        $this->getJson($this->on($plan))->assertJsonPath('data.run_sheet.0.starts_at', '06:00')->assertJsonPath('data.run_sheet.0.ends_at', '09:30')->assertJsonPath('data.run_sheet.0.status', 'pending');

        $ids = $plan->runSheetItems()->pluck('ulid')->all();
        $this->putJson($this->on($plan, '/run-sheet/order'), ['ids' => [$ids[0], $drinks, $photos, $ids[3]]])->assertOk();
        $this->assertSame(['Makeup', 'Drinks', 'Photos', 'Last song'], $titles());

        $log = $plan->activities()->count();
        $this->patchJson($this->on($plan, "/run-sheet/{$makeup}"), ['starts_at' => '06:00'])->assertOk();
        $this->assertSame($log, $plan->activities()->count()); // the same time is no change
        $this->patchJson($this->on($plan, "/run-sheet/{$makeup}"), ['status' => 'done', 'ends_at' => null])->assertOk()->assertJsonPath('data.run_sheet.0.status', 'done')->assertJsonPath('data.run_sheet.0.ends_at', null);
        foreach ([['starts_at' => '25:00'], ['starts_at' => null], ['status' => 'late'], ['title' => '']] as $wrong) {
            $this->patchJson($this->on($plan, "/run-sheet/{$makeup}"), $wrong)->assertUnprocessable();
        }
    }

    public function test_viewers_see_the_event_day_but_no_payments(): void
    {
        $plan = $this->plan();
        $this->add($plan, 'payments', ['description' => 'SECRET-DEPOSIT', 'amount' => '777.77', 'paid_on' => '2026-12-01', 'notes' => 'SECRET']);
        $this->patchJson($this->on($plan, '/budget-items/'.$plan->budgetItems()->first()->ulid), ['quoted_amount' => '888.88'])->assertOk();
        $this->add($plan, 'run-sheet', ['title' => 'Ceremony', 'starts_at' => '14:00', 'responsible' => 'Tita Baby']);
        $this->actingAs($this->planMember($plan, 'viewer', 'viewer@example.test'));
        $body = $this->getJson($this->on($plan))->assertOk()->assertJsonPath('data.run_sheet.0.responsible', 'Tita Baby')->getContent();
        foreach (['SECRET', '777.77', '888.88', 'to_pay', 'used_percent', 'payments'] as $private) {
            $this->assertStringNotContainsString($private, $body);
        }
        $this->postJson($this->on($plan, '/payments'), ['description' => 'X', 'amount' => '1', 'paid_on' => '2026-12-01'])->assertForbidden();
        $this->postJson($this->on($plan, '/run-sheet'), ['title' => 'X', 'starts_at' => '14:00'])->assertForbidden();
    }

    public function test_a_shared_plan_shows_times_and_titles_only_and_a_copy_starts_with_them(): void
    {
        $plan = $this->plan();
        $this->add($plan, 'run-sheet', ['title' => 'Ceremony', 'starts_at' => '14:00', 'ends_at' => '15:00', 'responsible' => 'PRIVATE Tita', 'location' => 'PRIVATE Chapel', 'notes' => 'PRIVATE note', 'status' => 'done']);
        $this->add($plan, 'payments', ['description' => 'PRIVATE payment', 'amount' => '777.77', 'paid_on' => '2026-12-01']);
        $template = $this->published($plan);
        $public = $this->getJson("/api/v1/event-plans/{$template->slug}")->assertOk();
        $this->assertEquals([['starts_at' => '14:00', 'is_next_day' => false, 'title' => 'Ceremony']], $public->json('data.run_sheet')); // MySQL sorts the keys of stored JSON
        $this->assertStringNotContainsString('PRIVATE', $public->getContent());
        $this->assertStringNotContainsString('777.77', $public->getContent());
        $this->copyPlan($template, $this->user('customer', 'copier@example.test'))->assertCreated()
            ->assertJsonPath('data.run_sheet.0.starts_at', '14:00')->assertJsonPath('data.run_sheet.0.status', 'pending')->assertJsonPath('data.run_sheet.0.responsible', null)->assertJsonPath('data.budget.payments', []);

        // Contact details in the program are refused like everywhere else.
        $this->actingAs($this->customer);
        $this->add($plan, 'run-sheet', ['title' => 'Call 0917 123 4567 for the bus', 'starts_at' => '16:00']);
        $this->publish($plan)->assertUnprocessable();
    }

    public function test_a_version_published_before_these_lists_existed_still_opens_and_copies(): void
    {
        $template = $this->published($this->plan());
        $version = $template->liveVersion;
        $version->forceFill(['snapshot' => array_diff_key($version->snapshot, array_flip(['style', 'setting', 'colors', 'run_sheet']))])->save();
        $this->getJson("/api/v1/event-plans/{$template->slug}")->assertOk()->assertJsonPath('data.run_sheet', [])->assertJsonPath('data.colors', []);
        $this->copyPlan($template, $this->user('customer', 'copier@example.test'))->assertCreated()->assertJsonPath('data.run_sheet', [])->assertJsonPath('data.colors', []);
    }

    public function test_the_export_holds_payments_and_the_event_day(): void
    {
        $plan = $this->plan();
        $this->add($plan, 'run-sheet', ['title' => 'Ceremony', 'starts_at' => '14:00', 'responsible' => 'Tita Baby']);
        $this->add($plan, 'payments', ['description' => 'Deposit', 'amount' => '777.77', 'paid_on' => '2026-12-01']);
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('data.event_plans.0.event_day.0.responsible', 'Tita Baby')->assertJsonPath('data.event_plans.0.payments.0.amount', '777.77');
    }
}
