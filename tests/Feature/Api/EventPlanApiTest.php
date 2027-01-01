<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\EventPlan;
use App\Models\EventPlanMember;
use App\Models\EventType;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\EventPlans\EventPlanService;
use App\Services\EventPlans\EventPlanStarter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** Private event plans (WP-6.1): who may open them, the lists, dates, money, suppliers, people and recommendations. */
class EventPlanApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    public function test_a_title_and_an_event_type_start_a_plan_with_the_wedding_lists(): void
    {
        $response = $this->actingAs($this->customer)->postJson('/api/v1/me/event-plans', ['request_key' => (string) Str::uuid(), 'title' => 'Someday', 'event_type' => 'wedding'])->assertCreated();

        $starter = EventPlanStarter::for('wedding');
        $response->assertJsonCount(count($starter['tasks']), 'data.tasks')->assertJsonCount(count($starter['milestones']), 'data.milestones')->assertJsonCount(count($starter['budget']), 'data.budget.items')
            ->assertJsonPath('data.role', 'owner')->assertJsonPath('data.currency', 'PHP')->assertJsonPath('data.event_date', null)->assertJsonPath('data.days_left', null)
            ->assertJsonPath('data.tasks.0.due_date', null)->assertJsonPath('data.progress', ['done' => 0, 'total' => count($starter['tasks']), 'percent' => 0]);
        foreach ($starter['tasks'] as $task) {
            if ($task[3] !== null) {
                $this->assertDatabaseHas('supplier_categories', ['slug' => $task[3], 'is_active' => true]);
            }
        }
    }

    public function test_every_event_type_starts_with_lists_that_fit_it(): void
    {
        $this->actingAs($this->customer);
        $services = SupplierCategory::query()->where('is_active', true)->pluck('slug')->all();
        foreach (EventType::query()->active()->pluck('slug') as $type) {
            $starter = EventPlanStarter::for($type);
            $this->assertSame([], array_values(array_diff(array_filter([...array_column($starter['tasks'], 3), ...array_column($starter['budget'], 1)]), $services)), $type);
            $this->postJson('/api/v1/me/event-plans', ['request_key' => (string) Str::uuid(), 'title' => $type, 'event_type' => $type])->assertCreated()
                ->assertJsonPath('data.event_type.slug', $type)->assertJsonCount(count($starter['tasks']), 'data.tasks')->assertJsonCount(count($starter['budget']), 'data.budget.items');
        }
        $this->assertSame(EventPlanStarter::for('other'), EventPlanStarter::for('reunion')); // a type an admin adds later
    }

    public function test_a_plan_starts_with_the_services_and_checklist_the_person_chose(): void
    {
        $body = fn (array $more) => $more + ['request_key' => (string) Str::uuid(), 'title' => 'Party', 'event_type' => 'birthday'];
        $url = '/api/v1/me/event-plans';
        $made = $this->actingAs($this->customer)->postJson($url, $body(['services' => ['catering', 'videography'], 'checklist' => 'services']))->assertCreated()->json('data');
        // Videography is not in the birthday lists, so it gets its own task and budget line.
        $this->assertSame(['catering', 'videography'], array_map(fn ($task) => $task['supplier_category']['slug'], $made['tasks']));
        $this->assertEqualsCanonicalizing(['catering', 'videography'], array_values(array_filter(array_map(fn ($item) => $item['supplier_category']['slug'] ?? null, $made['budget']['items']))));
        $this->postJson($url, $body(['checklist' => 'empty', 'services' => ['catering']]))->assertCreated()
            ->assertJsonCount(0, 'data.tasks')->assertJsonCount(0, 'data.milestones')->assertJsonCount(0, 'data.budget.items');
        $this->postJson($url, $body(['services' => ['nothing'], 'checklist' => 'some']))->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['services.0', 'checklist']]]);
    }

    public function test_the_start_time_is_private_kept_when_unchanged_and_can_be_taken_out(): void
    {
        $plan = $this->plan(['event_time' => '15:00']);
        $this->assertSame('15:00', $plan->event_time);
        $logged = $plan->activities()->count();
        $this->patchJson($this->on($plan), ['event_time' => '15:00'])->assertOk();
        $this->assertSame($logged, $plan->activities()->count());
        $this->patchJson($this->on($plan), ['event_time' => '3pm'])->assertJsonValidationErrors('event_time', 'error.details');

        $this->assertArrayNotHasKey('event_time', ($template = $this->published($plan))->liveVersion->snapshot);
        $copy = $this->copyPlan($template, $this->user('customer', 'copy@example.test'), ['event_time' => '10:00'])->assertCreated()->json('data.id');
        $this->assertSame('10:00', EventPlan::where('ulid', $copy)->sole()->event_time);

        $this->actingAs($this->customer)->patchJson($this->on($plan), ['event_time' => null])->assertOk()->assertJsonPath('data.event_time', null);
    }

    public function test_venue_and_style_are_saved_and_checked(): void
    {
        $plan = $this->plan(['venue_name' => 'Lola Ana garden', 'is_budget_flexible' => true]);
        $style = ['style' => 'Boho', 'setting' => 'outdoor', 'colors' => ['#aabbcc', '#112233']];
        $this->patchJson($this->on($plan), $style)->assertOk()->assertJsonPath('data.venue_name', 'Lola Ana garden')->assertJsonPath('data.is_budget_flexible', true)
            ->assertJsonPath('data.colors', $style['colors'])->assertJsonPath('data.setting', 'outdoor');
        $this->patchJson($this->on($plan), ['setting' => 'space', 'colors' => ['red;background:url(x)']])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['setting', 'colors.0']]]);
        $this->patchJson($this->on($plan), ['colors' => ['a' => '#aabbcc']])->assertUnprocessable();

        // A shared plan shows the style, never the venue or that the budget is flexible.
        $slug = $this->published($plan)->slug;
        $public = $this->getJson("/api/v1/event-plans/{$slug}")->assertOk()->assertJsonPath('data.colors', $style['colors'])->assertJsonPath('data.style', 'Boho');
        $this->assertStringNotContainsString('Lola Ana', $public->getContent());
        $this->assertArrayNotHasKey('is_budget_flexible', $public->json('data'));
        $copy = $this->copyPlan($this->published($plan), $this->user('customer', 'copier@example.test'))->assertCreated();
        $copy->assertJsonPath('data.colors', $style['colors'])->assertJsonPath('data.setting', 'outdoor')->assertJsonPath('data.venue_name', null);
    }

    public function test_a_link_on_the_inspiration_board_is_a_web_address_and_stays_private(): void
    {
        $plan = $this->plan();
        $url = $this->on($plan, '/inspirations');
        $this->postJson($url, ['title' => 'Bad', 'link_url' => 'javascript:alert(1)'])->assertUnprocessable();
        $this->postJson($url, ['title' => 'Arch', 'link_url' => 'https://example.com/arch', 'supplier_category' => 'event-styling-florists'])->assertCreated()
            ->assertJsonPath('data.inspirations.0.link_url', 'https://example.com/arch')->assertJsonPath('data.inspirations.0.supplier_category.slug', 'event-styling-florists');
        $this->assertStringNotContainsString('example.com/arch', $this->getJson('/api/v1/event-plans/'.$this->published($plan)->slug)->assertOk()->getContent());
    }

    public function test_the_same_request_makes_one_plan(): void
    {
        $body = ['request_key' => (string) Str::uuid(), 'title' => 'Once', 'event_type' => 'wedding'];
        $first = $this->actingAs($this->customer)->postJson('/api/v1/me/event-plans', $body)->assertCreated()->json('data.id');
        $this->postJson('/api/v1/me/event-plans', $body)->assertOk()->assertJsonPath('data.id', $first);
        $this->assertSame(1, EventPlan::count());
    }

    public function test_creating_checks_its_input_the_role_and_the_limit(): void
    {
        $url = '/api/v1/me/event-plans';
        $this->postJson($url, [])->assertUnauthorized();
        $this->actingAs($this->customer)->postJson($url, ['title' => 'x', 'event_type' => 'no-such-type', 'event_date' => '2020-01-01', 'location' => 'negros-occidental', 'budget_total' => '10.999', 'guest_count' => 0])
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['request_key', 'title', 'event_type', 'event_date', 'location', 'budget_total', 'guest_count']]]);
        $supplier = $this->member($this->supplier('Studio'), 'studio@example.test');
        $this->actingAs($supplier)->postJson($url, ['request_key' => (string) Str::uuid(), 'title' => 'Mine', 'event_type' => 'wedding'])->assertForbidden();

        for ($i = 0; $i < EventPlanService::MAX_PLANS; $i++) {
            (new EventPlan)->forceFill(['owner_user_id' => $this->customer->id, 'event_type_id' => EventType::where('slug', 'wedding')->value('id'), 'title' => 'P', 'request_key' => (string) Str::uuid()])->save();
        }
        $this->actingAs($this->customer)->postJson($url, ['request_key' => (string) Str::uuid(), 'title' => 'One more', 'event_type' => 'wedding'])->assertConflict()->assertJsonPath('error.code', 'PLAN_LIMIT_REACHED');
    }

    /** @return array<string, array{string, string, array<string, mixed>, string}> */
    public static function endpoints(): array
    {
        return [ // method, path, body, least role that may use it
            'show' => ['get', '', [], 'viewer'],
            'recommendations' => ['get', '/recommendations', [], 'viewer'],
            'update' => ['patch', '', ['title' => 'New'], 'editor'],
            'add task' => ['post', '/tasks', ['title' => 'T', 'category' => 'Food'], 'editor'],
            'edit task' => ['patch', '/tasks/{task}', ['completed' => true], 'editor'],
            'remove task' => ['delete', '/tasks/{task}', [], 'editor'],
            'add budget item' => ['post', '/budget-items', ['name' => 'Rings'], 'editor'],
            'add date' => ['post', '/milestones', ['title' => 'Fitting'], 'editor'],
            'add event day entry' => ['post', '/run-sheet', ['title' => 'Ceremony', 'starts_at' => '14:00'], 'editor'],
            'add payment' => ['post', '/payments', ['description' => 'Deposit', 'amount' => '10', 'paid_on' => '2026-12-01'], 'editor'],
            'order event day' => ['put', '/run-sheet/order', ['ids' => ['{entry}']], 'editor'],
            'add idea' => ['post', '/inspirations', ['title' => 'Candles'], 'editor'],
            'add supplier' => ['post', '/suppliers', ['supplier' => 'studio-one'], 'editor'],
            'edit supplier' => ['patch', '/suppliers/{supplier}', ['status' => 'selected'], 'editor'],
            'remove supplier' => ['delete', '/suppliers/{supplier}', [], 'editor'],
            'invite' => ['post', '/invites', ['email' => 'new@example.test', 'role' => 'editor'], 'administrator'],
            'change role' => ['patch', '/members/{member}', ['role' => 'viewer'], 'administrator'],
            'remove member' => ['delete', '/members/{member}', [], 'administrator'],
            'publication' => ['get', '/publication', [], 'owner'],
            'preview' => ['post', '/publication/preview', ['creator_name' => 'Bea', 'include_budget' => true, 'include_suppliers' => true, 'include_inspiration' => true], 'owner'],
            'publish' => ['post', '/publication', ['visibility' => 'unlisted', 'creator_name' => 'Bea', 'include_budget' => true, 'include_suppliers' => true, 'include_inspiration' => true, 'consent' => true], 'owner'],
            'unpublish' => ['delete', '/publication', [], 'owner'],
            'delete' => ['delete', '', [], 'owner'],
        ];
    }

    /** @param  array<string, mixed>  $body */
    #[DataProvider('endpoints')]
    public function test_every_endpoint_asks_who_is_calling(string $method, string $path, array $body, string $least): void
    {
        $plan = $this->plan();
        $old = $this->supplier('Old Studio');
        $this->supplier('Studio One', ['slug' => 'studio-one']);
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $old->slug])->assertCreated();
        $this->postJson($this->on($plan, '/run-sheet'), ['title' => 'Makeup', 'starts_at' => '06:00'])->assertCreated();
        if ($path === '/run-sheet/order') {
            $body = ['ids' => $plan->runSheetItems()->pluck('ulid')->all()];
        }
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $editor = $this->planMember($plan, 'editor', 'editor@example.test');
        $path = strtr($path, ['{task}' => $plan->tasks()->first()->ulid, '{supplier}' => $plan->planSuppliers()->first()->ulid, '{member}' => $plan->members()->first()->ulid]);
        $people = [
            'stranger' => $this->user('customer', 'stranger@example.test'),
            'supplier' => $this->member($old, 'old@example.test'),
            'admin' => $this->user('super_admin', 'admin@example.test'),
            'viewer' => $viewer, 'editor' => $editor, 'administrator' => $this->planMember($plan, 'administrator', 'manager@example.test'),
        ];
        $rank = ['viewer' => 1, 'editor' => 2, 'administrator' => 3, 'owner' => 4];
        if (isset($body['consent'])) {
            $body['preview_key'] = $this->actingAs($this->customer)->postJson($this->on($plan, '/publication/preview'), $body)->json('data.preview_key');
        }
        $call = fn () => $this->json($method, $this->on($plan, $path), $body);

        foreach ($people as $who => $user) {
            $this->actingAs($user);
            if (! isset($rank[$who])) {
                $call()->assertNotFound();
            } elseif ($rank[$who] < $rank[$least]) {
                $call()->assertForbidden();
            } elseif ($who === $least) {
                $this->assertTrue($call()->isSuccessful());
            }
        }
        if ($least === 'owner') {
            $this->actingAs($this->customer);
            $this->assertTrue($call()->isSuccessful());
        }
        $this->app['auth']->forgetGuards();
        $call()->assertUnauthorized();
    }

    public function test_an_entry_of_another_plan_cannot_be_reached_through_your_own(): void
    {
        $theirs = $this->plan();
        $task = $theirs->tasks()->first();
        $me = $this->user('customer', 'me@example.test');
        $mine = $this->plan([], $me);

        $this->actingAs($me)->patchJson($this->on($mine, "/tasks/{$task->ulid}"), ['title' => 'Taken'])->assertNotFound();
        $this->deleteJson($this->on($mine, "/tasks/{$task->ulid}"))->assertNotFound();
        $this->patchJson($this->on($mine, "/tasks/{$mine->tasks()->first()->ulid}"), ['assignee' => $this->customer->ulid])->assertUnprocessable();
        $this->assertSame($task->title, $task->fresh()->title);
        $this->getJson('/api/v1/me/event-plans')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_dates_follow_the_event_until_someone_picks_or_confirms_them(): void
    {
        $plan = $this->plan();
        $event = $plan->event_date;
        [$follows, $picked, $done] = $plan->tasks()->where('days_before', '<', 200)->take(3)->get();
        $confirmed = $plan->milestones()->first();
        $this->assertSame($event->copy()->subDays($follows->days_before)->toDateString(), $follows->due_date->toDateString());

        $this->patchJson($this->on($plan, "/tasks/{$picked->ulid}"), ['due_date' => $event->copy()->subDays(5)->toDateString()])->assertOk();
        $this->patchJson($this->on($plan, "/tasks/{$done->ulid}"), ['completed' => true])->assertOk()->assertJsonPath('data.progress.done', 1);
        $this->patchJson($this->on($plan, "/milestones/{$confirmed->ulid}"), ['is_confirmed' => true])->assertOk();
        $before = $confirmed->due_date->toDateString();

        $moved = $event->copy()->addDays(30);
        $this->patchJson($this->on($plan), ['event_date' => $moved->toDateString()])->assertOk();
        $this->assertSame($moved->copy()->subDays($follows->days_before)->toDateString(), $follows->fresh()->due_date->toDateString());
        $this->assertSame($event->copy()->subDays(5)->toDateString(), $picked->fresh()->due_date->toDateString());
        $this->assertSame($done->due_date->toDateString(), $done->fresh()->due_date->toDateString());
        $this->assertSame($before, $confirmed->fresh()->due_date->toDateString());

        // Too close for the usual lead time: due in a week, or on the event if that is sooner.
        $soon = now('Asia/Manila')->addDays(10)->toDateString();
        $this->patchJson($this->on($plan), ['event_date' => $soon])->assertOk()->assertJsonPath('data.days_left', 10);
        $this->assertSame(now('Asia/Manila')->addDays(7)->toDateString(), $follows->fresh()->due_date->toDateString());
        $tomorrow = now('Asia/Manila')->addDay()->toDateString();
        $this->patchJson($this->on($plan), ['event_date' => $tomorrow])->assertOk();
        $this->assertSame($tomorrow, $follows->fresh()->due_date->toDateString());
        $this->patchJson($this->on($plan), ['title' => ''])->assertUnprocessable()->assertJsonPath('error.details.title.0', 'Give your plan a name.');
        $this->patchJson($this->on($plan), ['event_date' => null])->assertOk();
        $this->assertNull($follows->fresh()->due_date);
    }

    public function test_only_dates_that_are_already_late_get_another_week(): void
    {
        $today = Carbon::parse('2026-12-25');
        $on = fn (string $event, int $days) => (new EventPlan)->forceFill(['event_date' => $event])->dateBefore($days, $today);

        $this->assertSame('2026-12-29', $on('2026-12-30', 1)); // the rehearsal stays the day before
        $this->assertSame('2026-12-25', $on('2026-12-30', 5)); // today is not late
        $this->assertSame('2026-12-30', $on('2026-12-30', 6)); // late: on the event, which comes before the week is over
        $this->assertSame('2027-01-01', $on('2027-03-01', 90)); // late: in a week
    }

    public function test_an_event_that_passed_can_be_edited_but_not_moved_into_the_past(): void
    {
        $plan = $this->plan();
        $past = now('Asia/Manila')->subDays(3)->toDateString();
        $plan->forceFill(['event_date' => $past])->save();
        $this->patchJson($this->on($plan), ['event_date' => $past, 'title' => 'It was lovely'])->assertOk()->assertJsonPath('data.title', 'It was lovely')->assertJsonPath('data.days_left', -3);
        $this->patchJson($this->on($plan), ['event_date' => now('Asia/Manila')->subDay()->toDateString()])->assertUnprocessable();
    }

    public function test_money_adds_up_exactly_and_warns_when_over(): void
    {
        $plan = $this->plan(['budget_total' => '100.30']);
        $plan->budgetItems()->delete();
        foreach (['0.10', '0.20', '99.99'] as $i => $amount) {
            $last = $this->postJson($this->on($plan, '/budget-items'), ['name' => "Item {$i}", 'planned_amount' => $amount, 'actual_amount' => $amount, 'payment_status' => 'partial'])->assertCreated();
        }
        $last->assertJsonPath('data.budget.planned', '100.29')->assertJsonPath('data.budget.actual', '100.29')->assertJsonPath('data.budget.remaining', '0.01')
            ->assertJsonPath('data.budget.unplanned', '0.01')->assertJsonPath('data.budget.is_overplanned', false)->assertJsonPath('data.budget.is_overspent', false);
        $item = $plan->budgetItems()->first();
        $this->patchJson($this->on($plan, "/budget-items/{$item->ulid}"), ['actual_amount' => '0.12'])->assertOk()
            ->assertJsonPath('data.budget.items.0.is_over', true)->assertJsonPath('data.budget.is_overspent', true)->assertJsonPath('data.budget.remaining', '-0.01');
        $this->patchJson($this->on($plan, "/budget-items/{$item->ulid}"), ['actual_amount' => '-1'])->assertUnprocessable();
        $this->patchJson($this->on($plan, "/budget-items/{$item->ulid}"), ['planned_amount' => '1.005'])->assertUnprocessable();
    }

    public function test_a_viewer_does_not_see_spending_quotes_supplier_notes_or_emails(): void
    {
        $plan = $this->plan();
        $studio = $this->supplier('Studio');
        $item = $plan->budgetItems()->first();
        $this->patchJson($this->on($plan, "/budget-items/{$item->ulid}"), ['actual_amount' => '777.77', 'quote_notes' => 'SECRET-QUOTE'])->assertOk();
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $studio->slug])->assertCreated();
        $this->patchJson($this->on($plan, '/suppliers/'.$plan->planSuppliers()->first()->ulid), ['notes' => 'SECRET-SUPPLIER-NOTE'])->assertOk();
        $this->postJson($this->on($plan, '/invites'), ['email' => 'pending-secret@example.test', 'role' => 'viewer'])->assertCreated();

        $body = $this->actingAs($this->planMember($plan, 'viewer', 'viewer@example.test'))->getJson($this->on($plan))->assertOk()->getContent();
        foreach (['777.77', 'SECRET', 'payment_status', 'inquiry', 'remaining', $this->customer->email, 'viewer@example.test'] as $private) {
            $this->assertStringNotContainsString($private, $body);
        }
        $editor = $this->actingAs($this->planMember($plan, 'editor', 'editor@example.test'))->getJson($this->on($plan))->assertOk()->getContent();
        $this->assertStringContainsString('SECRET-QUOTE', $editor);
        $this->assertStringNotContainsString('pending-secret@example.test', $editor);
    }

    public function test_a_list_can_be_reordered_only_as_a_whole(): void
    {
        $plan = $this->plan();
        $ids = $plan->tasks()->pluck('ulid')->reverse()->values()->all();
        $this->putJson($this->on($plan, '/tasks/order'), ['ids' => $ids])->assertOk()->assertJsonPath('data.tasks.0.id', $ids[0]);
        $this->putJson($this->on($plan, '/tasks/order'), ['ids' => array_slice($ids, 1)])->assertConflict();
        $this->putJson($this->on($plan, '/tasks/order'), ['ids' => array_fill(0, count($ids), $ids[0])])->assertUnprocessable();
    }

    public function test_suppliers_are_referenced_replaced_and_never_booked(): void
    {
        $plan = $this->plan();
        $one = $this->supplier('Studio One');
        $two = $this->supplier('Studio Two');
        $draft = Supplier::factory()->create(['name' => 'Draft Studio']);
        $suppliers = Supplier::count();

        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $draft->slug])->assertUnprocessable();
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $one->slug, 'category' => 'catering'])->assertUnprocessable();
        $row = $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $one->slug])->assertCreated()->assertJsonPath('data.suppliers.0.status', 'shortlisted')
            ->assertJsonPath('data.suppliers.0.category.slug', 'photography')->assertJsonPath('data.suppliers.0.serves_location', true)->json('data.suppliers.0.id');
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $one->slug])->assertCreated()->assertJsonCount(1, 'data.suppliers');
        $this->patchJson($this->on($plan, "/suppliers/{$row}"), ['status' => 'booked'])->assertUnprocessable();

        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $two->slug, 'replaces' => $row])->assertCreated()
            ->assertJsonPath('data.suppliers.0.status', 'rejected')->assertJsonPath('data.suppliers.1.supplier.name', 'Studio Two');
        $two->forceFill(['status' => 'suspended'])->save();
        $this->getJson($this->on($plan))->assertOk()->assertJsonPath('data.suppliers.1.available', false)->assertJsonPath('data.suppliers.1.supplier', null)->assertDontSee('Studio Two","slug');
        $this->patchJson($this->on($plan), ['location' => 'himamaylan'])->assertOk()->assertJsonPath('data.suppliers.0.serves_location', false);
        $this->assertSame($suppliers, Supplier::count());
        $this->assertSame(0, SupplierInquiry::count());
    }

    public function test_an_inquiry_sent_from_a_plan_marks_the_supplier_contacted_and_counts_once(): void
    {
        $plan = $this->plan();
        $studio = $this->supplier('Studio');
        $send = fn (array $extra) => $this->postJson("/api/v1/suppliers/{$studio->slug}/inquiries", $extra + ['contact_name' => 'Bea', 'message' => 'Are you free?', 'consent' => true]);

        $send(['event_plan' => $plan->ulid])->assertCreated();
        $inquiry = SupplierInquiry::sole();
        $this->assertSame($plan->id, $inquiry->event_plan_id);
        $this->getJson($this->on($plan))->assertOk()->assertJsonPath('data.suppliers.0.status', 'contacted')->assertJsonPath('data.suppliers.0.inquiry.status', 'new');

        // The supplier sees the inquiry, not where it came from.
        $owner = $this->member($studio, 'studio@example.test');
        $body = $this->actingAs($owner)->getJson("/api/v1/supplier/businesses/{$studio->ulid}/inquiries/{$inquiry->ulid}")->assertOk()->getContent();
        $this->assertStringNotContainsString($plan->ulid, $body);
        $this->assertStringNotContainsString($plan->title, $body);

        $this->actingAs($this->user('customer', 'stranger@example.test'));
        $send(['event_plan' => $plan->ulid])->assertUnprocessable();
        $this->actingAs($this->planMember($plan, 'viewer', 'viewer@example.test'));
        $send(['event_plan' => $plan->ulid])->assertUnprocessable();
        $this->assertSame(1, SupplierInquiry::count());
    }

    public function test_inspiration_keeps_a_reference_to_the_photo_and_its_supplier(): void
    {
        $plan = $this->plan();
        $studio = $this->supplier('Studio');
        $photo = $this->photoOf($studio);
        $files = DB::table('media_assets')->count();
        $this->postJson($this->on($plan, '/inspirations'), ['photo' => $photo->ulid, 'group' => 'Flowers', 'notes' => 'Like the arch'])->assertCreated()
            ->assertJsonPath('data.inspirations.0.photo.supplier.name', 'Studio')->assertJsonPath('data.inspirations.0.group', 'Flowers');
        $this->postJson($this->on($plan, '/inspirations'), ['photo' => $photo->ulid])->assertCreated()->assertJsonCount(1, 'data.inspirations');
        $this->postJson($this->on($plan, '/inspirations'), [])->assertUnprocessable();
        $this->assertSame($files, DB::table('media_assets')->count());

        // The first photo is the picture of the plan in the list.
        $this->patchJson($this->on($plan), ['colors' => ['#0f766e']])->assertOk();
        $this->getJson('/api/v1/me/event-plans')->assertOk()->assertJsonPath('data.0.cover.supplier.name', 'Studio')->assertJsonCount(1, 'data.0.colors');

        $photo->forceFill(['visibility' => 'hidden'])->save();
        $this->getJson($this->on($plan))->assertOk()->assertJsonPath('data.inspirations.0.photo', null)->assertJsonPath('data.inspirations.0.is_photo', true);
        $this->getJson('/api/v1/me/event-plans')->assertOk()->assertJsonPath('data.0.cover', null);
        $hidden = $this->photoOf($studio);
        $hidden->forceFill(['visibility' => 'hidden'])->save();
        $this->postJson($this->on($plan, '/inspirations'), ['photo' => $hidden->ulid])->assertUnprocessable();
    }

    public function test_an_invite_works_once_for_the_invited_account_only(): void
    {
        $plan = $this->plan();
        $url = $this->postJson($this->on($plan, '/invites'), ['email' => 'Friend@Example.test', 'role' => 'editor'])->assertCreated()->json('invite_url');
        $token = Str::afterLast($url, '/');
        $this->assertStringNotContainsString($token, (string) json_encode(DB::table('event_plan_members')->get()).json_encode(AuditLog::query()->get()));
        $this->assertStringNotContainsString('friend@example.test', mb_strtolower((string) json_encode(AuditLog::query()->pluck('changes'))));

        $this->getJson("/api/v1/event-plan-invites/{$token}")->assertOk()->assertDontSee('friend@example.test');
        $this->actingAs($this->user('customer', 'other@example.test'))->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertForbidden();
        $unverified = User::factory()->unverified()->create(['email' => 'friend@example.test']);
        $this->actingAs($unverified)->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertForbidden();
        $unverified->forceFill(['email_verified_at' => now()])->save();
        $this->actingAs($unverified->fresh())->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertOk()->assertJsonPath('data.plan', $plan->ulid);
        $this->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertGone();
        $this->patchJson($this->on($plan), ['title' => 'Ours'])->assertOk();

        // Removed: no access from the next request on, and no longer assigned to anything.
        $member = $plan->members()->first();
        $task = $plan->tasks()->first();
        $this->actingAs($this->customer)->patchJson($this->on($plan, "/tasks/{$task->ulid}"), ['assignee' => $unverified->ulid])->assertOk();
        $this->deleteJson($this->on($plan, "/members/{$member->ulid}"))->assertOk();
        $this->assertNull($task->fresh()->assigned_user_id);
        $this->actingAs($unverified->fresh())->getJson($this->on($plan))->assertNotFound();
    }

    public function test_cancelled_expired_and_renewed_invites_stop_working(): void
    {
        $plan = $this->plan();
        $friend = $this->user('customer', 'friend@example.test');
        $invite = fn (): string => Str::afterLast($this->actingAs($this->customer)->postJson($this->on($plan, '/invites'), ['email' => 'friend@example.test', 'role' => 'viewer'])->assertCreated()->json('invite_url'), '/');
        $old = $invite();
        $new = $invite();
        $this->assertSame(1, EventPlanMember::count());
        $accept = fn (string $token) => $this->actingAs($friend)->postJson("/api/v1/event-plan-invites/{$token}/accept");
        $accept($old)->assertGone();
        $this->travel(8)->days();
        $accept($new)->assertGone();
        $this->travelBack();
        $this->actingAs($this->customer)->deleteJson($this->on($plan, '/members/'.EventPlanMember::sole()->ulid))->assertOk();
        $accept($new)->assertGone();
        $this->actingAs($this->customer)->postJson($this->on($plan, '/invites'), ['email' => $this->customer->email, 'role' => 'viewer'])->assertUnprocessable();
        $this->postJson($this->on($plan, '/invites'), ['email' => 'x@example.test', 'role' => 'owner'])->assertUnprocessable();
    }

    public function test_an_administrator_looks_after_editors_and_viewers_only(): void
    {
        $plan = $this->plan();
        $manager = $this->planMember($plan, 'administrator', 'manager@example.test');
        $second = $this->planMember($plan, 'administrator', 'second@example.test');
        $this->planMember($plan, 'editor', 'editor@example.test');
        $id = fn (string $email): string => $plan->members()->where('email', $email)->sole()->ulid;

        $this->actingAs($manager);
        $this->postJson($this->on($plan, '/invites'), ['email' => 'new@example.test', 'role' => 'administrator'])->assertForbidden();
        $this->postJson($this->on($plan, '/invites'), ['email' => $this->customer->email, 'role' => 'viewer'])->assertUnprocessable();
        $this->patchJson($this->on($plan, '/members/'.$id('editor@example.test')), ['role' => 'administrator'])->assertForbidden();
        foreach (['manager@example.test', 'second@example.test'] as $email) {
            $this->patchJson($this->on($plan, '/members/'.$id($email)), ['role' => 'viewer'])->assertForbidden();
            $this->deleteJson($this->on($plan, '/members/'.$id($email)))->assertForbidden();
        }
        $this->postJson($this->on($plan, '/invites'), ['email' => 'new@example.test', 'role' => 'viewer'])->assertCreated();
        $this->patchJson($this->on($plan, '/members/'.$id('editor@example.test')), ['role' => 'viewer'])->assertOk();

        // An open invite the owner made for an administrator is not theirs to change, renew or cancel.
        $this->actingAs($this->customer)->postJson($this->on($plan, '/invites'), ['email' => 'third@example.test', 'role' => 'administrator'])->assertCreated();
        $this->actingAs($manager)->postJson($this->on($plan, '/invites'), ['email' => 'third@example.test', 'role' => 'viewer'])->assertForbidden();
        $this->deleteJson($this->on($plan, '/members/'.$id('third@example.test')))->assertForbidden();

        // The owner takes the role back: it ends with the next request.
        $this->actingAs($this->customer)->patchJson($this->on($plan, '/members/'.$id('manager@example.test')), ['role' => 'editor'])->assertOk();
        $this->actingAs($manager)->postJson($this->on($plan, '/invites'), ['email' => 'late@example.test', 'role' => 'viewer'])->assertForbidden();
        // The links they made end with the role; the owner's own stay.
        $this->assertFalse($plan->members()->where('email', 'new@example.test')->exists());
        // Links an administrator made stop working when they are gone.
        $token = Str::afterLast($this->actingAs($second)->postJson($this->on($plan, '/invites'), ['email' => 'guest@example.test', 'role' => 'editor'])->assertCreated()->json('invite_url'), '/');
        $this->postJson($this->on($plan, '/leave'))->assertNoContent();
        $this->actingAs($this->user('customer', 'guest@example.test'))->postJson("/api/v1/event-plan-invites/{$token}/accept")->assertGone();
        $this->assertTrue($plan->members()->where('email', 'third@example.test')->exists());
    }

    public function test_a_member_can_leave_but_the_owner_cannot(): void
    {
        $plan = $this->plan();
        $this->postJson($this->on($plan, '/leave'))->assertConflict();
        $this->actingAs($this->planMember($plan, 'viewer', 'viewer@example.test'))->postJson($this->on($plan, '/leave'))->assertNoContent();
        $this->getJson($this->on($plan))->assertNotFound();
    }

    public function test_recommendations_fit_the_plan_explain_themselves_and_ignore_popularity(): void
    {
        $plan = $this->plan();
        $this->supplier('Far Studio', [], ['photography'], [$this->otherTown->id]);
        $weak = $this->supplier('Weak Studio', ['verification_status' => 'not_submitted', 'completeness_score' => 20]);
        $strong = $this->supplier('Strong Studio', ['completeness_score' => 90, 'last_activity_at' => now(), 'base_location_id' => $this->town->id]);
        $strong->eventTypes()->attach($plan->event_type_id);
        $this->supplier('Province Studio', [], ['photography'], [$this->province->id]);
        $own = $this->supplier('Own Studio');
        $own->members()->attach($this->customer->id, ['role' => 'owner', 'accepted_at' => now()]);
        $draft = $this->supplier('Hidden Studio');
        $draft->forceFill(['status' => 'suspended'])->save();
        $url = $this->on($plan, '/recommendations?category=photography');

        $names = fn (): array => array_column(array_column($this->getJson($url)->assertOk()->json('data.0.suggestions'), 'supplier'), 'name');
        $first = $this->getJson($url)->assertOk();
        $this->assertSame('Strong Studio', $first->json('data.0.suggestions.0.supplier.name'));
        $this->assertContains('Based in City of Kabankalan', $first->json('data.0.suggestions.0.reasons'));
        $this->assertContains('Verified business', $first->json('data.0.suggestions.0.reasons'));
        $this->assertEqualsCanonicalizing(['Strong Studio', 'Province Studio', 'Weak Studio'], $names());
        $this->assertSame('Weak Studio', last($names()));

        // Likes, views and saves by others change nothing.
        $photo = $this->photoOf($weak);
        $photo->forceFill(['views_count' => 100000, 'appreciations_count' => 100000])->save();
        foreach (User::factory()->count(5)->create() as $fan) {
            $fan->favoriteSuppliers()->attach($weak->id);
        }
        $this->assertSame('Weak Studio', last($names()));

        // Already in the plan, whatever its status: not suggested again.
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $strong->slug])->assertCreated();
        $this->assertNotContains('Strong Studio', $names());
        // A new town gives new suggestions.
        $this->patchJson($this->on($plan), ['location' => 'himamaylan'])->assertOk();
        $this->assertEqualsCanonicalizing(['Far Studio', 'Province Studio'], $names());
    }

    public function test_the_overview_suggests_for_open_services_only(): void
    {
        $plan = $this->plan();
        $this->supplier('Studio');
        $cook = $this->supplier('Cook', [], ['catering']);
        $open = fn () => array_column($this->getJson($this->on($plan, '/recommendations'))->assertOk()->json('open_categories'), 'slug');
        $this->assertContains('catering', $open());
        $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $cook->slug])->assertCreated();
        $this->assertNotContains('catering', $open());
        $row = $this->on($plan, '/suppliers/'.$plan->planSuppliers()->first()->ulid);
        foreach (['rejected' => true, 'selected' => false, 'suggested' => true] as $status => $isOpen) {
            $this->patchJson($row, ['status' => $status])->assertOk();
            $this->assertSame($isOpen, in_array('catering', $open(), true), $status);
        }
    }

    public function test_paid_places_are_labelled_and_apart_and_never_change_the_order(): void
    {
        $plan = $this->plan();
        $paid = $this->supplier('Paid Studio', ['completeness_score' => 10, 'verification_status' => 'not_submitted']);
        $this->supplier('Good Studio', ['completeness_score' => 90]);
        $url = $this->on($plan, '/recommendations?category=photography');
        $before = $this->getJson($url)->assertOk()->assertJsonPath('data.0.sponsored', [])->json('data.0.suggestions');

        $admin = $this->user('admin', 'a@example.test');
        app(SubscriptionService::class)->grant($paid, SubscriptionPlan::where('code', 'pro')->sole(), $admin, 30, 'Test plan');
        $this->actingAs($admin)->postJson('/api/v1/admin/featured', ['supplier' => $paid->slug, 'starts_at' => now()->subMinute()->toIso8601String(), 'ends_at' => now()->addDay()->toIso8601String(), 'reason' => 'Test place', 'no_payment' => true])->assertSuccessful();

        $after = $this->actingAs($this->customer)->getJson($url)->assertOk()->assertJsonPath('data.0.sponsored.0.supplier.name', 'Paid Studio')->assertJsonPath('data.0.sponsored.0.label', 'Featured')->json('data.0.suggestions');
        $this->assertSame(array_column($before, 'score'), array_column($after, 'score'));
        $this->assertSame('Good Studio', $after[0]['supplier']['name']);
    }

    public function test_the_weights_are_settings_a_super_admin_changes(): void
    {
        $body = ['category' => 0, 'location' => 0, 'quality' => 100, 'portfolio' => 0, 'response' => 0, 'preferences' => 0];
        $this->actingAs($this->user('admin', 'a@example.test'))->putJson('/api/v1/admin/event-plan-weights', $body)->assertForbidden();
        $this->actingAs($this->user('super_admin', 's@example.test'))->putJson('/api/v1/admin/event-plan-weights', ['quality' => 99] + $body)->assertUnprocessable();
        $this->putJson('/api/v1/admin/event-plan-weights', $body)->assertOk()->assertJsonPath('data.quality', 100);
        $this->assertDatabaseHas('audit_logs', ['action' => 'platform_setting.planner_weights_updated']);

        $plan = $this->plan();
        $this->supplier('Studio', ['verification_status' => 'not_submitted', 'completeness_score' => 0]);
        $this->getJson($this->on($plan, '/recommendations?category=photography'))->assertOk()->assertJsonPath('data.0.suggestions.0.score', 0);
    }

    public function test_reminders_go_out_once_to_the_right_person(): void
    {
        $plan = $this->plan();
        $editor = $this->planMember($plan, 'editor', 'editor@example.test');
        [$mine, $theirs, $done] = $plan->tasks()->take(3)->get();
        $soon = now('Asia/Manila')->addDays(2)->toDateString();
        $mine->forceFill(['due_date' => $soon])->save();
        $theirs->forceFill(['due_date' => $soon, 'assigned_user_id' => $editor->id])->save();
        $done->forceFill(['due_date' => $soon, 'completed_at' => now()])->save();

        $this->artisan('event-plans:remind')->assertSuccessful();
        $this->artisan('event-plans:remind')->assertSuccessful();
        $this->assertSame(1, $this->customer->notifications()->where('data', 'like', '%event_plan.due_soon%')->count());
        $this->assertSame(1, $editor->notifications()->where('data', 'like', '%event_plan.due_soon%')->count());
        $this->patchJson($this->on($plan, "/tasks/{$mine->ulid}"), ['due_date' => Carbon::parse($soon)->addDay()->toDateString()])->assertOk();
        $this->artisan('event-plans:remind')->assertSuccessful();
        $this->assertSame(2, $this->customer->notifications()->where('data', 'like', '%event_plan.due_soon%')->count());
    }

    public function test_the_owner_is_reminded_when_the_assigned_person_is_suspended(): void
    {
        $plan = $this->plan();
        $editor = $this->planMember($plan, 'editor', 'editor@example.test');
        $plan->tasks()->first()->forceFill(['due_date' => now('Asia/Manila')->addDays(2)->toDateString(), 'assigned_user_id' => $editor->id])->save();
        $editor->forceFill(['status' => UserStatus::Suspended])->save();

        $this->artisan('event-plans:remind')->assertSuccessful();
        $this->assertSame(1, $this->customer->notifications()->where('data', 'like', '%event_plan.due_soon%')->count());
        $this->assertSame(0, $editor->notifications()->where('data', 'like', '%event_plan.due_soon%')->count());
    }

    public function test_opening_a_plan_takes_the_same_number_of_queries_however_full_it_is(): void
    {
        $plan = $this->plan();
        $count = function () use ($plan): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson($this->on($plan))->assertOk();
            DB::disableQueryLog();

            return count(DB::getQueryLog());
        };
        $add = function (int $n) use ($plan): void {
            $studio = $this->supplier("Studio {$n}");
            $this->postJson($this->on($plan, '/suppliers'), ['supplier' => $studio->slug])->assertCreated();
            $this->postJson($this->on($plan, '/inspirations'), ['photo' => $this->photoOf($studio)->ulid])->assertCreated();
            $this->postJson($this->on($plan, '/run-sheet'), ['title' => "Part {$n}", 'starts_at' => "1{$n}:00"])->assertCreated();
            $item = $this->postJson($this->on($plan, '/budget-items'), ['name' => "Line {$n}", 'supplier_category' => 'photography'])->assertCreated()->json('data.budget.items');
            $this->postJson($this->on($plan, '/payments'), ['description' => "Part {$n}", 'amount' => '10', 'paid_on' => '2026-12-01', 'budget_item' => end($item)['id']])->assertCreated();
            $this->postJson($this->on($plan, '/guests'), ['name' => "Guest {$n}"])->assertCreated();
            $plan->documents()->make()->forceFill(['uploaded_by_user_id' => $this->planMember($plan, 'editor', "editor{$n}@example.test")->id, 'category' => 'quotation', 'name' => 'Q', 'path' => "event-plans/x/{$n}/q.pdf", 'extension' => 'pdf', 'size_bytes' => 1])->save();
        };
        $add(1);
        $few = $count();
        foreach (range(2, 6) as $n) {
            $add($n);
        }
        $this->assertSame($few, $count());
        $this->assertLessThan(60, $few);
    }

    public function test_a_video_cannot_be_an_inspiration_photo(): void
    {
        $plan = $this->plan();
        $photo = $this->photoOf($this->supplier('Studio One'));
        $video = $this->photoOf($this->supplier('Studio Two'));
        $video->forceFill(['item_type' => 'video_link'])->save();

        $this->actingAs($this->customer)->postJson($this->on($plan, '/inspirations'), ['photo' => $photo->ulid])->assertCreated();
        $this->postJson($this->on($plan, '/inspirations'), ['photo' => $video->ulid])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['photo']]]);
    }
}
