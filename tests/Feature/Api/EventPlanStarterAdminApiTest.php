<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\EventPlan;
use App\Services\EventPlans\EventPlanStarter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** Starter lists an admin can change (WP-6.7). */
class EventPlanStarterAdminApiTest extends TestCase
{
    use PlannerFixtures;
    use RefreshDatabase;

    private const URL = '/api/v1/admin/event-types/wedding/starter';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    /** @return array<string, list<array<string, mixed>>> */
    private function lists(): array
    {
        return [
            'tasks' => [['group' => 'Papers', 'title' => 'Get the marriage licence', 'days_before' => 60, 'supplier_category' => null], ['group' => 'Photos', 'title' => 'Choose a photographer', 'days_before' => 90, 'supplier_category' => 'photography']],
            'milestones' => [['kind' => 'payment', 'title' => 'Pay the balance', 'days_before' => 7]],
            'budget' => [['name' => 'Photos', 'supplier_category' => 'photography']],
        ];
    }

    private function newPlan(): EventPlan
    {
        $id = $this->actingAs($this->customer)->postJson('/api/v1/me/event-plans', ['request_key' => (string) Str::uuid(), 'title' => 'Ours', 'event_type' => 'wedding', 'event_date' => now()->addYear()->toDateString()])->assertCreated()->json('data.id');

        return EventPlan::query()->where('ulid', $id)->sole();
    }

    public function test_changed_lists_reach_new_plans_only_and_can_be_reset(): void
    {
        $standard = EventPlanStarter::for('wedding');
        $before = $this->newPlan();
        $admin = $this->user('admin', 'admin@example.test');

        $this->actingAs($admin)->getJson(self::URL)->assertOk()->assertJsonPath('data.is_default', true)->assertJsonCount(count($standard['tasks']), 'data.tasks');
        // What the page reads can be saved again without changes.
        $this->putJson(self::URL, $this->getJson(self::URL)->json('data'))->assertOk();
        $this->assertEquals($standard, EventPlanStarter::for('wedding'));

        $this->putJson(self::URL, $this->lists())->assertOk()->assertJsonPath('data.is_default', false)->assertJsonPath('data.updated_by', $admin->name)->assertJsonPath('data.tasks.1.supplier_category', 'photography');
        $after = $this->newPlan();
        $this->assertSame(['Get the marriage licence', 'Choose a photographer'], $after->tasks()->orderBy('id')->pluck('title')->all());
        $this->assertSame(['Pay the balance'], $after->milestones()->pluck('title')->all());
        $this->assertSame(count($standard['tasks']), $before->tasks()->count());

        $this->actingAs($admin)->deleteJson(self::URL)->assertOk()->assertJsonPath('data.is_default', true);
        $this->deleteJson(self::URL)->assertOk();
        $this->assertEquals($standard, EventPlanStarter::for('wedding'));
        $this->assertSame(['event_plan.starter_changed' => 2, 'event_plan.starter_reset' => 1], AuditLog::query()->where('action', 'like', 'event_plan.starter%')->pluck('action')->countBy()->all());
    }

    public function test_the_lists_are_checked(): void
    {
        $this->actingAs($this->user('admin', 'admin@example.test'));
        $lists = $this->lists();
        $lists['tasks'][1]['title'] = '';
        $lists['tasks'][0]['days_before'] = 5000;
        $lists['budget'][0]['supplier_category'] = 'no-such-service';
        $lists['milestones'][0]['kind'] = 'party';
        $this->putJson(self::URL, $lists)->assertUnprocessable()->assertSee('Row 2: write a title.')
            ->assertJsonValidationErrors(['tasks.1.title', 'tasks.0.days_before', 'budget.0.supplier_category', 'milestones.0.kind'], 'error.details');
        $this->putJson(self::URL, ['tasks' => []])->assertUnprocessable();
        $this->putJson(self::URL, ['tasks' => array_fill(0, 61, $this->lists()['tasks'][0])] + $this->lists())->assertUnprocessable();
        $this->assertDatabaseCount('event_plan_starters', 0);
    }

    public function test_only_people_who_manage_the_lists_of_types_may_open_them(): void
    {
        foreach (['get', 'put', 'delete'] as $method) {
            $this->json($method, self::URL, $method === 'put' ? $this->lists() : [])->assertUnauthorized();
        }
        $this->actingAs($this->customer);
        foreach (['get', 'put', 'delete'] as $method) {
            $this->json($method, self::URL, $method === 'put' ? $this->lists() : [])->assertForbidden();
        }
        $this->actingAs($this->user('admin', 'admin@example.test'))->getJson('/api/v1/admin/event-types/no-such-type/starter')->assertNotFound();
    }
}
