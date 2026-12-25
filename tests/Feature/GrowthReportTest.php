<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\Location;
use App\Models\Supplier;
use App\Services\Analytics\TownReadiness;
use App\Support\Discovery\SearchText;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-5.4 market report and WP-5.5 readiness for another town. */
class GrowthReportTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-15 03:00:00'); // 11:00 in Manila
        $this->setUpMatching();
    }

    private function search(string $date, ?string $term = null, ?int $category = null, ?int $town = null): void
    {
        DB::table('search_logs')->insert(['view' => 'suppliers', 'term' => $term, 'normalized_term' => $term === null ? null : SearchText::key($term), 'category_id' => $category, 'location_id' => $town,
            'result_count' => 0, 'searched_on' => $date, 'created_at' => $date]);
    }

    private function inquiries(Supplier $supplier, string $at, int $count = 1, bool $answered = false, array $values = []): void
    {
        foreach (range(1, $count) as $i) {
            $id = DB::table('supplier_inquiries')->insertGetId($values + ['ulid' => strtolower((string) str()->ulid()), 'supplier_id' => $supplier->id, 'contact_name' => 'SECRET-NAME', 'message' => 'Hello',
                'location_id' => $this->town->id, 'customer_user_id' => $this->customer->id, 'consent_text_id' => ConsentText::query()->value('id'), 'consent_given_at' => $at, 'created_at' => $at, 'updated_at' => $at]);
            if ($answered) {
                DB::table('inquiry_messages')->insert(['ulid' => strtolower((string) str()->ulid()), 'supplier_inquiry_id' => $id, 'sender_role' => 'supplier', 'body' => 'Yes', 'created_at' => $at, 'updated_at' => $at]);
            }
        }
    }

    private function report(string $query = ''): array
    {
        return $this->actingAs($this->user('admin', 'admin'.random_int(1, 99999).'@example.test'))->getJson('/api/v1/admin/market-report'.$query)->assertOk()->json('data');
    }

    public function test_the_report_compares_with_the_period_before_only_when_it_was_recorded(): void
    {
        $supplier = $this->supplier('Studio', ['published_at' => '2026-12-10 00:00:00']);
        $photography = DB::table('supplier_categories')->where('slug', 'photography')->value('id');
        $this->search('2026-12-15', 'photographer', $photography, $this->town->id);
        $this->search('2026-11-10');
        $this->inquiries($supplier, '2026-12-14 00:00:00', 2);
        $this->inquiries($supplier, '2026-12-14 00:00:00', 1, values: ['is_spam_flagged' => true]);
        $this->inquiries($supplier, '2026-11-15 15:59:59'); // 23:59 in Manila the day before the period
        $this->inquiries($supplier, '2026-11-15 16:00:00'); // midnight: the first moment of it

        $data = $this->report();
        $this->assertSame(['2026-11-16', '2026-12-15'], [$data['from'], $data['to']]);
        $this->assertSame(['current' => 3, 'previous' => null], $data['changes']['inquiries']); // the site is younger than the period before
        $this->assertSame(['current' => 1, 'previous' => null], $data['changes']['searches']);
        $this->assertSame(1, $data['changes']['businesses_published']['current']);

        DB::table('users')->where('id', $this->customer->id)->update(['created_at' => '2026-01-01 00:00:00']);
        $this->search('2026-10-01');
        $data = $this->report();
        $this->assertSame(['current' => 3, 'previous' => 1], $data['changes']['inquiries']);
        $this->assertSame(['current' => 1, 'previous' => 1], $data['changes']['searches']);
        $this->assertNull($this->report('?days=90')['changes']['searches']['previous']);

        $this->assertSame([['name' => 'Photography', 'businesses' => 1, 'searches' => 1, 'inquiries' => 3, 'requests' => 0]], $data['services']);
        $this->assertSame([['name' => 'City of Kabankalan', 'businesses' => 1, 'searches' => 1, 'inquiries' => 3, 'requests' => 0]], $data['towns']);
    }

    public function test_the_journey_counts_what_became_of_the_requests(): void
    {
        $this->supplier('Studio');
        $reached = $this->submit();
        $this->submit(['categories' => ['catering'], 'event_date' => '2027-03-01']);
        $lead = DB::table('lead_distributions')->where('event_request_id', $reached->id)->value('id');
        $this->assertNotNull($lead);

        $data = $this->report();
        $this->assertSame(['made' => 2, 'reached_a_business' => 1, 'got_an_offer' => 0, 'accepted_an_offer' => 0, 'shared_contact_details' => 0], $data['journey']);
        // A business that only opened the application form has not reached the customer.
        $lead = (array) DB::table('lead_distributions')->where('id', $lead)->first();
        $second = DB::table('event_requests')->where('id', '!=', $reached->id)->value('id');
        DB::table('lead_distributions')->insert(['id' => null, 'ulid' => strtolower((string) str()->ulid()), 'event_request_id' => $second, 'source' => 'applied'] + $lead);
        $this->assertSame(1, $this->report()['journey']['reached_a_business']);
        $catering = collect($data['services'])->firstWhere('name', 'Catering');
        $this->assertSame([0, 1], [$catering['businesses'], $catering['requests']]);

        DB::table('event_requests')->where('id', $reached->id)->update(['status' => 'rejected_spam']);
        $this->assertSame([1, 0], [$this->report()['journey']['made'], $this->report()['journey']['reached_a_business']]);
    }

    public function test_the_download_needs_the_export_permission_and_is_recorded(): void
    {
        $this->inquiries($this->supplier('Studio'), '2026-12-14 00:00:00');
        $this->actingAs($this->customer)->getJson('/api/v1/admin/market-report')->assertForbidden();
        $this->getJson('/api/v1/admin/market-report.csv')->assertForbidden();

        $admin = $this->user('super_admin', 'owner@example.test');
        $csv = $this->actingAs($admin)->get('/api/v1/admin/market-report.csv?days=90')->assertOk()->streamedContent();
        $this->assertStringContainsString('Photography,1,0,1,0', $csv);
        $this->assertStringNotContainsString('SECRET', $csv);
        $this->assertSame(['days' => 90], AuditLog::where('action', 'market_report.exported')->sole()->changes);
        $this->getJson('/api/v1/admin/market-report?days=7')->assertUnprocessable();
    }

    public function test_the_gate_needs_every_figure_in_each_of_the_last_three_full_months(): void
    {
        $services = DB::table('supplier_categories')->where('is_active', true)->orderBy('id')->limit(6)->pluck('slug')->all();
        foreach (range(0, 29) as $i) {
            $suppliers[] = $this->supplier("Business {$i}", [], [$services[$i % 6]]);
        }
        foreach (['2026-09', '2026-10', '2026-11'] as $month) {
            $this->inquiries($suppliers[0], "{$month}-10 00:00:00", 50, answered: true);
            $this->inquiries($suppliers[1], "{$month}-11 00:00:00", $month === '2026-10' ? 49 : 50);
        }

        $gate = TownReadiness::gate();
        $this->assertSame([30, true, 6, true], [$gate['businesses']['value'], $gate['businesses']['met'], $gate['services']['value'], $gate['services']['met']]);
        $this->assertSame([['2026-09', 100, 0.5, true], ['2026-10', 99, 0.5051, false], ['2026-11', 100, 0.5, true]], array_map(array_values(...), $gate['months']));
        $this->assertFalse($gate['met']);

        $this->inquiries($suppliers[1], '2026-10-31 15:59:59'); // still October in Manila
        $this->assertTrue(TownReadiness::gate()['met']);
    }

    public function test_another_town_opens_only_with_a_reason_and_clear_confirmations(): void
    {
        Location::whereKey([$this->otherTown->id, $this->town->id])->update(['is_active' => false]);
        $admin = $this->user('admin', 'admin@example.test');
        $open = fn (array $data = [], string $slug = 'himamaylan') => $this->actingAs($admin)->patchJson("/api/v1/admin/locations/{$slug}", ['is_active' => true] + $data);

        $open()->assertUnprocessable()->assertJsonValidationErrors(['reason', 'costs_confirmed', 'gate_confirmed'], 'error.details');
        $open(['reason' => 'Next town', 'costs_confirmed' => true])->assertUnprocessable()->assertJsonValidationErrors(['gate_confirmed'], 'error.details')->assertJsonMissingValidationErrors(['reason'], 'error.details');
        $this->assertFalse($this->otherTown->fresh()->is_active);
        $open(['reason' => 'Next town', 'costs_confirmed' => true, 'gate_confirmed' => true])->assertOk()->assertJsonPath('data.is_active', true);
        $this->assertSame('Next town', AuditLog::where('action', 'taxonomy.location.updated')->sole()->reason);

        // The first town, provinces, and changes to an open town ask nothing.
        $open(slug: 'kabankalan-city')->assertOk();
        $open(['sort_order' => 5])->assertOk();
        Location::whereKey($this->province->id)->update(['is_active' => false]);
        $open(slug: 'negros-occidental')->assertOk();
    }

    public function test_it_names_the_closed_towns_people_search_for(): void
    {
        Location::whereKey($this->otherTown->id)->update(['name' => 'City of Himamaylan', 'is_active' => false]);
        $this->search('2026-12-01', 'photographer Himamaylan');
        $this->search('2026-12-02', 'himamaylan');
        $this->search('2026-12-02', 'photographer kabankalan');
        $this->search('2026-08-01', 'himamaylan');

        $this->actingAs($this->user('admin', 'admin@example.test'))->getJson('/api/v1/admin/locations/readiness')->assertOk()
            ->assertJsonPath('data.demand', [['slug' => 'himamaylan', 'name' => 'City of Himamaylan', 'searches' => 2]])->assertJsonPath('data.gate.met', false);
        $this->actingAs($this->customer)->getJson('/api/v1/admin/locations/readiness')->assertForbidden();
    }
}
