<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\EventPlan;
use App\Models\EventPlanGuest;
use App\Services\EventPlans\EventPlanGuestService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** The private guest list of a plan (WP-6.4). */
class EventPlanGuestApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private EventPlan $plan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->plan = $this->plan();
    }

    /** @param  array<string, mixed>  $more */
    private function guest(string $name, array $more = []): string
    {
        return $this->postJson($this->on($this->plan, '/guests'), $more + ['name' => $name])->assertCreated()->json('data.id');
    }

    private function import(string $csv, string $name = 'guests.csv'): TestResponse
    {
        return $this->post($this->on($this->plan, '/guests/import'), ['file' => UploadedFile::fake()->createWithContent($name, $csv)], ['Accept' => 'application/json']);
    }

    public function test_guests_are_added_found_changed_and_counted_in_seats(): void
    {
        $santos = $this->guest('Santos family', ['group_name' => 'Bride', 'seats' => 4, 'reply' => 'attending', 'dietary' => 'No pork', 'table_name' => 'Table 1']);
        $this->guest('Ben Cruz', ['group_name' => 'Groom', 'reply' => 'invited']);
        $this->guest('100% Ana');
        $list = fn (string $query = '') => $this->getJson($this->on($this->plan, "/guests{$query}"))->assertOk();
        $list()->assertJsonPath('data.*.name', ['100% Ana', 'Ben Cruz', 'Santos family'])->assertJsonPath('groups', ['Bride', 'Groom'])->assertJsonPath('meta.total', 3);
        $list('?q=table 1')->assertJsonPath('data.*.name', ['Santos family']);
        $this->assertNotContains('Ben Cruz', $list('?q=%25')->json('data.*.name')); // a percent sign is no wildcard
        $list('?reply=invited')->assertJsonPath('data.*.name', ['Ben Cruz']);
        $list('?group=Bride')->assertJsonPath('data.*.name', ['Santos family']);

        $this->patchJson($this->on($this->plan, "/guests/{$santos}"), ['attended' => true, 'table_name' => null])->assertOk()->assertJsonPath('data.table_name', null)->assertJsonPath('data.seats', 4);
        $this->getJson($this->on($this->plan))->assertJsonPath('data.guests', ['rows' => 3, 'seats' => 6, 'attending' => 4, 'maybe' => 0, 'declined' => 0, 'waiting' => 1, 'not_invited' => 1, 'attended' => 4]);
        $this->deleteJson($this->on($this->plan, "/guests/{$santos}"))->assertOk()->assertJsonStructure(['totals' => ['rows', 'seats']]);
        $this->deleteJson($this->on($this->plan, "/guests/{$santos}"))->assertNotFound();
        foreach ([['name' => ''], ['seats' => 0], ['seats' => 51], ['reply' => 'yes'], ['name' => str_repeat('a', 121)]] as $wrong) {
            $this->postJson($this->on($this->plan, '/guests'), $wrong + ['name' => 'X'])->assertUnprocessable();
        }
        $this->deleteJson($this->on($this->plan, '/guests'))->assertOk()->assertJsonPath('totals.rows', 0);
        $this->assertSame(0, EventPlanGuest::count());
    }

    /** @return array<string, array{string, string}> */
    public static function endpoints(): array
    {
        return ['list' => ['get', ''], 'add' => ['post', ''], 'change' => ['patch', '/{guest}'], 'remove' => ['delete', '/{guest}'], 'clear' => ['delete', ''], 'import' => ['post', '/import']];
    }

    #[DataProvider('endpoints')]
    public function test_only_people_who_can_edit_the_plan_reach_the_list(string $method, string $path): void
    {
        $path = str_replace('{guest}', $this->guest('Santos family'), $path);
        $viewer = $this->planMember($this->plan, 'viewer', 'viewer@example.test');
        $call = fn () => $this->json($method, $this->on($this->plan, "/guests{$path}"), ['name' => 'New']);
        foreach ([$this->user('customer', 'stranger@example.test'), $this->user('super_admin', 'admin@example.test')] as $outsider) {
            $this->actingAs($outsider);
            $call()->assertNotFound();
        }
        $this->actingAs($viewer);
        $call()->assertForbidden();
        $this->actingAs($this->planMember($this->plan, 'editor', 'editor@example.test'));
        $this->assertContains($call()->status(), $path === '/import' ? [422] : [200, 201, 204]); // 422: allowed in, but no file
        $this->app['auth']->forgetGuards();
        $call()->assertUnauthorized();
    }

    public function test_a_guest_of_another_plan_cannot_be_reached(): void
    {
        $guest = $this->guest('Santos family');
        $mine = $this->plan([], $this->user('customer', 'other@example.test'));
        $this->patchJson($this->on($mine, "/guests/{$guest}"), ['name' => 'Mine now'])->assertNotFound();
        $this->deleteJson($this->on($mine, "/guests/{$guest}"))->assertNotFound();
        $this->assertDatabaseHas('event_plan_guests', ['name' => 'Santos family']);
    }

    public function test_guests_show_nowhere_else(): void
    {
        $this->guest('SECRET Santos', ['dietary' => 'SECRET diet', 'notes' => 'SECRET note', 'group_name' => 'SECRET group', 'reply' => 'attending']);
        $slug = $this->published($this->plan)->slug;
        $seen = $this->getJson("/api/v1/event-plans/{$slug}")->assertOk()->getContent().$this->getJson($this->on($this->plan))->assertOk()->getContent();
        $copy = $this->copyPlan($this->plan->template, $this->user('customer', 'copier@example.test'))->assertCreated()->assertJsonPath('data.guests.rows', 0);
        $viewer = $this->actingAs($this->planMember($this->plan, 'viewer', 'viewer@example.test'))->getJson($this->on($this->plan))->assertOk()->assertJsonPath('data.guests.attending', 1);
        $this->assertNotContains('guests.added', array_column($viewer->json('data.activities'), 'action'));
        $this->assertStringNotContainsString('SECRET', $seen.$copy->getContent().$viewer->getContent().json_encode(AuditLog::all()));
        // The owner's own export has it.
        $this->actingAs($this->customer)->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('data.event_plans.0.guests.0.name', 'SECRET Santos');
    }

    public function test_a_file_may_use_the_words_of_the_page_and_everyday_ones(): void
    {
        $this->import("Name,Reply\nAna,Coming\nBen,YES\nCarla,Not coming\nDan,\"Invited, no answer\"\nEva,Not invited yet\nFe,Maybe\nGio,Declined\n")->assertSuccessful();
        $this->assertSame(['Ana' => 'attending', 'Ben' => 'attending', 'Carla' => 'declined', 'Dan' => 'invited', 'Eva' => 'not_invited', 'Fe' => 'maybe', 'Gio' => 'declined'],
            EventPlanGuest::orderBy('name')->get()->mapWithKeys(fn ($guest) => [$guest->name => $guest->reply->value])->all());
    }

    public function test_a_file_from_excel_is_imported_and_a_second_time_adds_nothing(): void
    {
        $this->guest('Ben Cruz', ['group_name' => 'Groom']);
        $csv = "\xEF\xBB\xBFName;Group;Pax;RSVP;Food needs;Table;Phone\r\nPeña family;Bride;4;Attending;\"No pork; no nuts\";1;0917\r\n\r\nben cruz;groom;;;;;\r\nAna;;;Not invited;;;\r\nAna;;;;;;\r\n";
        $this->import($csv)->assertCreated()->assertJsonPath('data', ['added' => 3, 'skipped' => 1])->assertJsonPath('totals.rows', 4);
        $this->assertDatabaseHas('event_plan_guests', ['name' => 'Peña family', 'group_name' => 'Bride', 'seats' => 4, 'reply' => 'attending', 'dietary' => 'No pork; no nuts', 'table_name' => '1']);
        $this->assertDatabaseHas('event_plan_guests', ['name' => 'Ana', 'seats' => 1, 'reply' => 'not_invited']);
        $this->assertCount(4, array_unique(EventPlanGuest::pluck('ulid')->all()));
        $this->assertStringNotContainsString('0917', (string) json_encode(EventPlanGuest::all())); // unknown columns are left out

        $this->import($csv)->assertCreated()->assertJsonPath('data', ['added' => 0, 'skipped' => 4]);
        $this->import("Name,Guest\nAna,Ben\n")->assertUnprocessable()->assertSee('Two columns of this file mean the same');

        $this->import(mb_convert_encoding("Name\nNiño\n", 'Windows-1252', 'UTF-8'))->assertCreated();
        $this->assertDatabaseHas('event_plan_guests', ['name' => 'Niño']);
    }

    public function test_one_wrong_row_stops_the_whole_file_and_says_which(): void
    {
        $response = $this->import("Name,Seats,Reply\nAna,2,\nBen,zero,\n,1,\nCara,1,perhaps\n")->assertUnprocessable();
        $this->assertSame([
            'Row 3: Enter how many seats they need, from 1 to 50.', 'Row 4: Write the name of the guest or family.',
            'Row 5: Use one of these replies: not invited, invited, attending, maybe, declined.',
        ], $response->json('error.details.file'));
        $this->assertSame(0, EventPlanGuest::count());
    }

    public function test_files_that_are_no_guest_list_are_refused(): void
    {
        foreach (["First,Last\nAna,Cruz\n", "Name\n", " \n", "PK\x03\x04\0\0"] as $contents) {
            $this->import($contents)->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['file']]]);
        }
        $this->import("Name\nAna\n", 'guests.xlsx')->assertUnprocessable();
        $this->import("Name\n".implode("\n", array_map(fn (int $i) => "Guest {$i}", range(1, EventPlanGuestService::MAX_GUESTS + 1))))->assertUnprocessable();
    }

    public function test_the_list_has_a_limit(): void
    {
        $this->import("Name\n".implode("\n", array_map(fn (int $i) => "Guest {$i}", range(1, EventPlanGuestService::MAX_GUESTS))))->assertCreated()->assertJsonPath('data.added', EventPlanGuestService::MAX_GUESTS);
        $this->postJson($this->on($this->plan, '/guests'), ['name' => 'One more'])->assertConflict()->assertJsonPath('error.code', 'PLAN_LIST_FULL');
        $this->import("Name\nOne more\n")->assertConflict();
    }
}
