<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\SupplierAvailabilityDate;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** WP-9.50 (BR-097): suppliers keep their own calendar, and customers search by the exact date of their event. */
class AvailabilityApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private const DATE = '2027-03-15';

    private Supplier $studio;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2027-01-20 04:00:00', 'UTC'));
        $this->setUpMatching();
        $this->studio = $this->supplier('Luna Studio');
        $this->owner = $this->member($this->studio, 'luna@example.test');
    }

    private function url(?Supplier $supplier = null): string
    {
        return '/api/v1/supplier/businesses/'.($supplier ?? $this->studio)->ulid.'/availability';
    }

    private function as(User $user): static
    {
        return $this->actingAs($user->fresh());
    }

    private function save(array $dates, ?string $status, array $more = [])
    {
        return $this->as($this->owner)->putJson($this->url(), ['dates' => $dates, 'status' => $status] + $more);
    }

    private function mark(Supplier $supplier, string $status, string $date = self::DATE, ?string $notes = null): void
    {
        $supplier->availabilityDates()->create(['availability_date' => $date, 'status' => $status, 'private_notes' => $notes]);
    }

    /** @return array<string, string> date => status, as saved */
    private function saved(?Supplier $supplier = null): array
    {
        return DB::table('supplier_availability_dates')->where('supplier_id', ($supplier ?? $this->studio)->id)->orderBy('availability_date')->pluck('status', 'availability_date')->all();
    }

    /** One business per status on DATE. */
    private function four(): void
    {
        $this->studio->delete();
        foreach (['Taken' => 'unavailable', 'Silent' => null, 'Maybe' => 'limited', 'Free' => 'available'] as $name => $status) {
            $supplier = $this->supplier($name);
            if ($status !== null) {
                $this->mark($supplier, $status, notes: 'Reyes wedding');
            }
        }
    }

    private function found(string $query): array
    {
        return collect($this->getJson("/api/v1/suppliers?{$query}")->assertOk()->json('data'))->pluck('availability', 'name')->all();
    }

    // The supplier's calendar

    public function test_a_supplier_sets_changes_and_clears_a_date_with_a_private_note(): void
    {
        $this->save([self::DATE], 'unavailable', ['private_notes' => 'Reyes wedding'])->assertOk()
            ->assertExactJson(['data' => ['events_per_day' => null, 'dates' => [['date' => self::DATE, 'status' => 'unavailable', 'private_notes' => 'Reyes wedding', 'bookings' => 0, 'from_bookings' => 'available']]]]);
        // Without the key the note stays; the same change again is no change.
        $this->save([self::DATE], 'limited')->assertOk()->assertJsonPath('data.dates.0.private_notes', 'Reyes wedding');
        $this->save([self::DATE], 'limited')->assertOk();
        $this->save([self::DATE], 'limited', ['private_notes' => ''])->assertOk()->assertJsonPath('data.dates.0.private_notes', null);
        $this->assertSame([self::DATE => 'limited'], $this->saved());
        $this->save([self::DATE], null)->assertOk()->assertJsonPath('data.dates', []);
        $this->assertSame([], $this->saved());

        $audit = AuditLog::query()->where('action', 'supplier.availability_changed')->orderBy('id')->get();
        $this->assertSame(['unavailable', 'limited', 'limited', 'cleared'], $audit->pluck('changes.status')->all());
        $this->assertStringNotContainsString('Reyes', $audit->toJson());
    }

    public function test_a_bulk_change_covers_several_ranges_and_keeps_blocked_dates_when_asked(): void
    {
        $this->save(['2027-02-06', '2027-02-07', '2027-02-13'], 'unavailable')->assertOk()->assertJsonCount(3, 'data.dates');
        $ranges = ['2027-02-05', '2027-02-06', '2027-02-07', '2027-12-30', '2027-12-31', '2028-01-01', '2027-02-05'];
        $this->save($ranges, 'available', ['keep_unavailable' => true])->assertOk();
        $this->assertSame([
            '2027-02-05' => 'available', '2027-02-06' => 'unavailable', '2027-02-07' => 'unavailable', '2027-02-13' => 'unavailable',
            '2027-12-30' => 'available', '2027-12-31' => 'available', '2028-01-01' => 'available',
        ], $this->saved());
        $this->save(['2027-02-06', '2027-02-07'], 'available')->assertOk();
        $this->save(['2027-02-13', '2027-12-30', '2027-12-31', '2028-01-01', '2027-06-01'], null)->assertOk();
        $this->assertSame(['2027-02-05' => 'available', '2027-02-06' => 'available', '2027-02-07' => 'available'], $this->saved());
    }

    public function test_every_day_of_two_years_can_be_set_at_once(): void
    {
        $days = collect(range(0, SupplierAvailabilityDate::DAYS_AHEAD))->map(fn (int $n) => Carbon::parse('2027-01-20')->addDays($n)->toDateString())->all();
        $this->save($days, 'available')->assertOk()->assertJsonCount(731, 'data.dates');
    }

    public function test_wrong_dates_and_values_are_refused_and_save_nothing(): void
    {
        foreach ([[], 'x', ['a' => self::DATE], ['2027-02-30'], ['15/03/2027'], [20270315], [[self::DATE]], [null], ['2027-01-19'], ['2029-01-20'], [self::DATE, '2020-01-01']] as $dates) {
            $this->as($this->owner)->putJson($this->url(), ['dates' => $dates, 'status' => 'available'])->assertUnprocessable();
        }
        $this->save([self::DATE], 'booked')->assertUnprocessable();
        $this->putJson($this->url(), ['dates' => [self::DATE]])->assertUnprocessable();
        $this->save([self::DATE], 'available', ['private_notes' => str_repeat('a', 256)])->assertUnprocessable();
        $this->save(array_fill(0, 732, self::DATE), 'available')->assertUnprocessable();
        $this->assertSame([], $this->saved());
    }

    public function test_only_the_team_reads_or_changes_a_calendar(): void
    {
        $this->mark($this->studio, 'limited', notes: 'Reyes wedding');
        $body = ['dates' => [self::DATE], 'status' => 'available'];
        $this->getJson($this->url())->assertUnauthorized();
        $this->putJson($this->url(), $body)->assertUnauthorized();
        $this->as($this->customer)->putJson($this->url(), $body)->assertForbidden();
        $rival = $this->member($this->supplier('Rival Studio'), 'rival@example.test');
        $this->as($rival)->getJson($this->url())->assertNotFound();
        $this->putJson($this->url(), $body)->assertNotFound();
        $this->putJson($this->url(), [])->assertNotFound();
        $this->studio->forceFill(['status' => 'suspended'])->save();
        $this->save([self::DATE], 'available')->assertConflict();
        $this->assertSame([self::DATE => 'limited'], $this->saved());
    }

    public function test_today_is_the_day_in_manila(): void
    {
        // 17:00 UTC on the 20th is 01:00 on the 21st in Manila.
        $this->travelTo(Carbon::parse('2027-01-20 17:00:00', 'UTC'));
        $this->mark($this->studio, 'available', '2027-01-20');
        $this->save(['2027-01-20'], 'unavailable')->assertUnprocessable();
        $this->save(['2027-01-21'], 'unavailable')->assertOk()->assertJsonPath('data.dates.*.date', ['2027-01-21']);
        $this->save(['2029-01-20'], 'available')->assertOk();
        $this->getJson('/api/v1/suppliers?date=2027-01-20')->assertUnprocessable();
        $this->getJson('/api/v1/suppliers?date=2027-01-21')->assertOk()->assertJsonCount(0, 'data');
    }

    // Several events a day (WP-9.51)

    private function perDay(?int $events)
    {
        return $this->as($this->owner)->putJson($this->url().'/events-per-day', ['events_per_day' => $events]);
    }

    private function book(int $change = 1, array $more = [])
    {
        return $this->as($this->owner)->postJson($this->url().'/bookings', ['date' => self::DATE, 'change' => $change] + $more);
    }

    public function test_the_status_follows_the_bookings_of_a_date(): void
    {
        $this->book()->assertConflict();
        $this->perDay(3)->assertOk()->assertJsonPath('data.events_per_day', 3);
        $this->book(-1)->assertConflict();
        $this->assertSame([], $this->saved());
        foreach (['available', 'limited', 'unavailable'] as $n => $status) {
            $this->book(more: $n === 0 ? ['private_notes' => 'Reyes wedding'] : [])->assertOk()->assertJsonPath('data.dates.0.status', $status)
                ->assertJsonPath('data.dates.0.bookings', $n + 1)->assertJsonPath('data.dates.0.private_notes', 'Reyes wedding');
        }
        $this->book()->assertConflict()->assertJsonPath('error.code', 'DATE_FULL');
        $this->assertSame([], $this->found('date='.self::DATE));
        $this->book(-1)->assertOk()->assertJsonPath('data.dates.0.status', 'limited');
        $this->book(-1)->assertOk()->assertJsonPath('data.dates.0.status', 'available');
        $this->assertStringNotContainsString('Reyes', AuditLog::query()->get()->toJson());
    }

    public function test_one_event_a_day_is_full_with_one_booking(): void
    {
        $this->perDay(1);
        $this->book()->assertJsonPath('data.dates.0.status', 'unavailable');
        $this->book(-1)->assertJsonPath('data.dates.0.status', 'available');
    }

    public function test_a_date_blocked_by_hand_stays_blocked_whatever_its_bookings(): void
    {
        $this->perDay(5);
        $this->book();
        $this->save([self::DATE], 'unavailable');
        $this->book()->assertJsonPath('data.dates.0.status', 'unavailable')->assertJsonPath('data.dates.0.bookings', 2);
        $this->book(-1)->assertJsonPath('data.dates.0.status', 'unavailable');
        $this->perDay(9)->assertJsonPath('data.dates.0.status', 'unavailable');
        $this->save([self::DATE], 'available')->assertJsonPath('data.dates.0.status', 'available');
    }

    public function test_a_full_date_cannot_be_called_free(): void
    {
        $this->perDay(2);
        $this->book();
        $this->save([self::DATE, '2027-03-16'], 'available')->assertOk();
        $this->assertSame([self::DATE => 'limited', '2027-03-16' => 'available'], $this->saved());
        $this->book();
        $this->save([self::DATE], 'limited')->assertJsonPath('data.dates.0.status', 'unavailable')->assertJsonPath('data.dates.0.bookings', 2);
        // Cleared is cleared: the bookings go too.
        $this->save([self::DATE], null);
        $this->book()->assertJsonPath('data.dates.0.bookings', 1);
    }

    public function test_another_number_of_events_a_day_changes_the_dates_with_bookings(): void
    {
        $this->perDay(2);
        $this->book();
        $this->book();
        $this->save(['2027-03-16'], 'available');
        $this->perDay(5)->assertJsonPath('data.dates.*.status', ['available', 'available']);
        $this->perDay(1)->assertJsonPath('data.dates.*.status', ['unavailable', 'available']);
        // More bookings than places can still be taken out one by one.
        $this->book(-1)->assertOk()->assertJsonPath('data.dates.0.status', 'unavailable');
        // Counting stops: a full date does not open by itself.
        $this->perDay(null)->assertOk()->assertJsonPath('data.dates.*.status', ['unavailable', 'available']);
        foreach ([0, 101, 'many', 1.5] as $wrong) {
            $this->as($this->owner)->putJson($this->url().'/events-per-day', ['events_per_day' => $wrong])->assertUnprocessable();
        }
    }

    public function test_counting_off_and_on_again_frees_a_full_date_but_not_one_the_business_blocked(): void
    {
        $this->perDay(1);
        $this->book();
        $this->save(['2027-03-16'], 'unavailable');
        $this->perDay(null)->assertJsonPath('data.dates.*.status', ['unavailable', 'unavailable']);
        $this->perDay(3)->assertJsonPath('data.dates.*.status', ['available', 'unavailable']);
        // Said "no" while the date was full: it stays closed when the booking goes.
        $this->perDay(1)->assertJsonPath('data.dates.0.status', 'unavailable');
        $this->save([self::DATE], 'unavailable');
        $this->book(-1)->assertJsonPath('data.dates.0.status', 'unavailable');
    }

    public function test_only_the_team_counts_bookings(): void
    {
        $this->perDay(3);
        foreach ([2, 0, 'x'] as $wrong) {
            $this->as($this->owner)->postJson($this->url().'/bookings', ['date' => self::DATE, 'change' => $wrong])->assertUnprocessable();
        }
        $this->postJson($this->url().'/bookings', ['date' => '2027-01-19', 'change' => 1])->assertUnprocessable();
        $this->as($this->member($this->supplier('Rival Studio'), 'rival@example.test'));
        $this->postJson($this->url().'/bookings', ['date' => self::DATE, 'change' => 1])->assertNotFound();
        $this->putJson($this->url().'/events-per-day', ['events_per_day' => 9])->assertNotFound();
        $this->studio->forceFill(['status' => 'suspended'])->save();
        $this->book()->assertConflict();
        $this->perDay(4)->assertConflict();
        $this->assertSame([], $this->saved());
    }

    public function test_customers_read_a_month_without_notes_or_bookings(): void
    {
        $this->perDay(2);
        $this->book(more: ['private_notes' => 'Reyes wedding']);
        $this->mark($this->studio, 'available', '2027-01-19');
        $this->mark($this->studio, 'available', '2027-01-31');
        $this->mark($this->studio, 'unavailable', '2027-02-28');
        $month = fn (string $month) => $this->getJson("/api/v1/suppliers/{$this->studio->slug}/calendar?month={$month}");
        $month('2027-03')->assertExactJson(['data' => [['date' => self::DATE, 'status' => 'limited']]]);
        $month('2027-01')->assertExactJson(['data' => [['date' => '2027-01-31', 'status' => 'available']]]);
        $month('2027-02')->assertJsonPath('data.*.date', ['2027-02-28']);
        $month('2026-12')->assertExactJson(['data' => []]);
        foreach (['', '2027-13', '2027-03-01', 'soon'] as $wrong) {
            $month($wrong)->assertUnprocessable();
        }
        $this->getJson("/api/v1/suppliers/{$this->studio->slug}")->assertOk()->assertJsonMissingPath('data.events_per_day');
        $this->studio->forceFill(['status' => 'unpublished'])->save();
        $month('2027-03')->assertNotFound();
    }

    // Searching by date

    public function test_a_search_shows_each_status_for_that_date_only_with_available_first(): void
    {
        $this->four();
        $date = 'date='.self::DATE;
        $this->assertSame(['Free' => 'available', 'Maybe' => 'limited', 'Silent' => 'not_set'], $this->found($date));
        $this->assertSame(['Free' => 'available', 'Maybe' => 'limited', 'Silent' => 'not_set', 'Taken' => 'unavailable'], $this->found("{$date}&availability=all"));
        $this->assertSame(['Free' => 'available'], $this->found("{$date}&availability=available"));
        $this->assertSame(['Maybe' => 'limited'], $this->found("{$date}&availability=limited"));
        // The day after, nobody said anything.
        $this->assertSame(['not_set'], array_values(array_unique($this->found('date=2027-03-16'))));
        $this->assertSame([], $this->found('date=2027-03-16&availability=available'));
        // No date: no status, and no claim.
        $this->getJson('/api/v1/suppliers')->assertJsonCount(4, 'data')->assertJsonMissingPath('data.0.availability');
        $this->assertStringNotContainsString('Reyes', $this->getJson("/api/v1/suppliers?{$date}&availability=all")->getContent());
    }

    public function test_the_order_holds_over_pages_and_another_sort_stays_itself(): void
    {
        $this->four();
        $page = fn (int $n) => $this->found('date='.self::DATE."&availability=all&per_page=2&page={$n}");
        $this->assertSame(['Free', 'Maybe'], array_keys($page(1)));
        $this->assertSame(['Silent', 'Taken'], array_keys($page(2)));
        Supplier::where('name', 'Silent')->update(['published_at' => now()->addMinute()]);
        $this->assertSame('Silent', array_key_first($this->found('date='.self::DATE.'&sort=newest')));
    }

    public function test_the_date_works_together_with_the_other_filters(): void
    {
        $this->mark($this->studio, 'available');
        $this->mark($this->supplier('Cook', categories: ['catering']), 'available');
        $this->mark($this->supplier('New Studio', ['verification_status' => 'not_submitted']), 'available');
        $this->mark($this->supplier('Busy Studio'), 'unavailable');
        $query = 'date='.self::DATE.'&availability=available&category=photography&location='.$this->town->slug;
        $this->assertEqualsCanonicalizing(['Luna Studio', 'New Studio'], array_keys($this->found($query)));
        $this->assertSame(['Luna Studio'], array_keys($this->found("{$query}&verified=1")));
        $this->assertSame(['New Studio'], array_keys($this->found("{$query}&q=new+studio")));
    }

    public function test_a_card_says_what_its_lowest_price_is_for(): void
    {
        $this->package($this->studio, ['price_type' => 'fixed', 'price_from' => '350.00', 'price_unit' => 'per_head']);
        $this->package($this->studio, ['price_type' => 'fixed', 'price_from' => '9000.00', 'price_unit' => 'per_event']);
        $this->studio->forceFill(['min_package_price' => '350.00'])->save();
        $this->getJson('/api/v1/suppliers')->assertJsonPath('data.0.min_package_price', '350.00')->assertJsonPath('data.0.min_package_price_basis', 'per head');
    }

    public function test_wrong_searches_are_refused(): void
    {
        foreach (['date=2027-02-30', 'date=soon', 'date[]=2027-03-15', 'date=2027-01-19', 'date='.self::DATE.'&availability=unknown'] as $query) {
            $this->getJson("/api/v1/suppliers?{$query}")->assertUnprocessable();
        }
    }

    public function test_more_suppliers_do_not_mean_more_queries(): void
    {
        $count = function (): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson('/api/v1/suppliers?date='.self::DATE)->assertOk();

            return count(DB::getQueryLog());
        };
        $this->mark($this->studio, 'available');
        $count();
        $one = $count();
        foreach (range(1, 5) as $n) {
            $this->mark($this->supplier("Studio {$n}"), 'available');
        }
        $this->assertSame($one, $count());
    }

    public function test_work_and_paid_places_follow_the_same_date(): void
    {
        $this->four();
        Supplier::all()->each(fn (Supplier $supplier) => $this->publicPhoto($supplier));
        $this->getJson('/api/v1/portfolio?date='.self::DATE)->assertOk()->assertJsonCount(3, 'data');
        $this->getJson('/api/v1/portfolio?date='.self::DATE.'&availability=available')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_nobody_available_offers_the_others_for_the_same_date(): void
    {
        $this->mark($this->supplier('Maybe'), 'limited');
        $this->getJson('/api/v1/search/alternatives?date='.self::DATE.'&availability=available')->assertOk()
            ->assertJsonPath('data.relaxed', 'availability')->assertJsonPath('data.query', ['date' => self::DATE])
            ->assertJsonPath('data.total', 2)->assertJsonPath('data.suppliers.0.availability', fn (string $status) => in_array($status, ['limited', 'not_set'], true));
    }

    public function test_a_profile_answers_for_one_date_without_the_note(): void
    {
        $this->mark($this->studio, 'limited', notes: 'Reyes wedding');
        $ask = fn (string $date) => $this->getJson("/api/v1/suppliers/{$this->studio->slug}/availability?date={$date}");
        $ask(self::DATE)->assertExactJson(['data' => ['date' => self::DATE, 'status' => 'limited']]);
        $ask('2027-03-16')->assertExactJson(['data' => ['date' => '2027-03-16', 'status' => 'not_set']]);
        $ask('soon')->assertUnprocessable();
        $this->studio->forceFill(['status' => 'unpublished'])->save();
        $ask(self::DATE)->assertNotFound();
    }

    // Matching and upkeep

    public function test_only_unavailable_dates_keep_requests_away(): void
    {
        $this->four();
        $request = $this->submit(['event_date' => self::DATE]);
        $this->assertEqualsCanonicalizing(['Free', 'Maybe', 'Silent'], $this->recipients($request));
        $this->assertDatabaseHas('lead_matches', ['event_request_id' => $request->id, 'supplier_id' => Supplier::where('name', 'Taken')->value('id'), 'exclusion_reason' => 'unavailable']);
    }

    public function test_past_dates_are_removed(): void
    {
        $this->mark($this->studio, 'available', '2026-11-01');
        $this->mark($this->studio, 'unavailable', '2027-01-15');
        $this->artisan('model:prune', ['--model' => [SupplierAvailabilityDate::class]])->assertSuccessful();
        $this->assertSame(['2027-01-15' => 'unavailable'], $this->saved());
    }

    public function test_dates_marked_before_stay_unavailable_and_going_back_never_blocks_a_free_date(): void
    {
        $migration = require database_path('migrations/2027_01_10_100000_turn_unavailable_dates_into_availability.php');
        $this->mark($this->studio, 'available', '2027-03-14');
        $this->mark($this->studio, 'unavailable');
        $migration->down();
        $this->assertSame([self::DATE], DB::table('supplier_unavailable_dates')->pluck('date')->all());
        $migration->up();
        $this->assertFalse(Schema::hasTable('supplier_unavailable_dates'));
        $this->assertSame([self::DATE => 'unavailable'], $this->saved());
    }
}
