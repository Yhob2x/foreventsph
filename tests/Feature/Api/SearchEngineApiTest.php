<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\SearchLog;
use App\Models\SearchTerm;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPackage;
use App\Models\User;
use App\Support\Discovery\SearchIntent;
use App\Support\Discovery\SearchQuery;
use App\Support\Discovery\SearchText;
use App\Support\Discovery\SearchVocabulary;
use App\Support\LocalDate;
use Database\Seeders\CategoryAttributeSeeder;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** WP-9.8: misspelled, foreign, vague and empty searches, their order, their analytics and their administration. */
class SearchEngineApiTest extends TestCase
{
    use RefreshDatabase;

    private Location $province;

    private Location $town;

    private Location $elsewhere;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class, EventTypeSeeder::class, CategoryAttributeSeeder::class, ConsentTextSeeder::class]);
        $this->province = $this->place('Negros Occidental', LocationType::Province);
        $this->town = $this->place('City of Kabankalan', LocationType::City);
        $this->elsewhere = $this->place('City of Bacolod', LocationType::City);
        $this->supplier('Lens Studio', 'photography');
        $this->supplier('Reel Stories', 'videography');
        $this->supplier('Aling Nena', 'catering');
        $this->supplier('Hacienda', 'venues');
        $this->supplier('Bloom House', 'event-styling-florists');
        $this->supplier('Loud and Clear', 'sounds-lights');
        $this->supplier('MC Jun', 'hosts-entertainment');
        $this->supplier('Chair Depot', 'rentals');
    }

    private function place(string $name, LocationType $type): Location
    {
        $parent = $type === LocationType::Province ? null : $this->province->id;
        $place = new Location;
        $place->forceFill(['name' => $name, 'slug' => str($name)->slug(), 'type' => $type, 'is_active' => true, 'parent_id' => $parent, 'province_id' => $parent,
            'psgc_code' => (string) (9920000000 + Location::count())])->save();

        return $place;
    }

    private function supplier(string $name, string $category, array $attributes = [], ?Location $place = null): Supplier
    {
        $supplier = Supplier::factory()->published()->create(['name' => $name, 'tagline' => null, 'description' => null, 'completeness_score' => 90,
            'last_activity_at' => now(), 'facebook_url' => 'https://www.facebook.com/example', ...$attributes]);
        $supplier->categories()->attach(SupplierCategory::where('slug', $category)->value('id'), ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach(($place ?? $this->town)->id);

        return $supplier;
    }

    private function search(string $q, string $more = ''): array
    {
        return $this->getJson('/api/v1/suppliers?per_page=50&q='.rawurlencode($q).$more)->assertOk()->json();
    }

    /** @return list<string> */
    private function names(string $q, string $more = ''): array
    {
        return collect($this->search($q, $more)['data'])->pluck('name')->sort()->values()->all();
    }

    private function admin(): User
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        return $admin;
    }

    public function test_misspelled_words_find_what_was_meant_and_say_so(): void
    {
        foreach ([
            'Photograpy' => ['photography', ['Lens Studio']],
            'fotografer' => ['photographer', ['Lens Studio']],
            'photo graphy' => ['photography', ['Lens Studio']],
            'photogarpher' => ['photographer', ['Lens Studio']],
            'Caterng' => ['catering', ['Aling Nena']],
            'katering' => ['catering', ['Aling Nena']],
            'Videografer' => ['videographer', ['Reel Stories']],
            'Eventstyling' => ['event styling', ['Bloom House']],
            'soundsandlights' => ['sounds and lights', ['Loud and Clear']],
            'Decortion' => ['decoration', ['Bloom House']],
            'Rentel' => ['rentals', ['Chair Depot']],
            'Lens Stduio' => ['lens studio', ['Lens Studio']],
            'aling nema' => ['aling nena', ['Aling Nena']],
            'wedding photograpy in Kabankaln' => ['wedding photography in kabankalan', ['Lens Studio']],
        ] as $typed => [$used, $names]) {
            $result = $this->search($typed);
            $this->assertSame($names, collect($result['data'])->pluck('name')->all(), $typed);
            $this->assertSame($used !== null, $result['meta']['search']['corrected'], $typed);
            $this->assertSame($used ?? $typed, $result['meta']['search']['used'], $typed);
            $this->assertSame($typed, $result['meta']['search']['query']);
        }
    }

    public function test_the_typed_words_can_be_searched_as_they_are_and_filters_stay(): void
    {
        $this->supplier('Far Lens', 'photography', place: $this->elsewhere);

        $this->assertSame(['Lens Studio'], $this->names('photograpy', '&location=city-of-kabankalan'));
        $this->assertSame(['Far Lens'], $this->names('photograpy', '&location=city-of-bacolod'));
        $exact = $this->search('caterng', '&exact=1');
        $this->assertSame([], $exact['data']);
        $this->assertFalse($exact['meta']['search']['corrected']);
    }

    public function test_a_word_suppliers_use_is_no_mistake_and_a_distant_one_still_finds_someone(): void
    {
        // Nobody offers it, so the nearest word that finds someone is searched, and the answer says so.
        $this->assertSame(['Reel Stories'], $this->names('videoke'));
        $read = $this->search('videoke')['meta']['search'];
        $this->assertSame(['video', true, null], [$read['used'], $read['corrected'], $read['suggestion']]);
        // Beside words that do find someone it is only asked about.
        $this->assertSame('photography video', $this->search('photography videoke')['meta']['search']['suggestion']);
        // A wrong first letter, and a business name with one mistake more than is usually allowed.
        $this->assertSame(['Lens Studio'], $this->names('votography'));
        $this->assertSame(['Hacienda'], $this->names('hasyendda'));
        $this->assertSame(['Hacienda'], $this->getJson('/api/v1/search/suggestions?q=hasyendda')->json('data.suppliers.*.name'));
        $this->assertSame([], $this->names('videoke', '&exact=1'));

        $this->supplier('Party Corner', 'rentals', ['description' => 'We bring a videoke machine.']);
        $found = $this->search('videoke')['meta']['search'];
        $this->assertSame(['Party Corner'], $this->names('videoke'));
        $this->assertNull($found['suggestion']);
        // No guess for short or strange words.
        foreach (['xqzwv', 'caf', '12345', '%%%'] as $nothing) {
            $this->assertSame([], $this->names($nothing), $nothing);
            $this->assertFalse($this->search($nothing)['meta']['search']['corrected'], $nothing);
        }
    }

    public function test_filipino_english_mixed_and_whole_sentences(): void
    {
        foreach ([
            'litratista' => ['Lens Studio'], 'kainan' => ['Aling Nena'], 'food supplier' => ['Aling Nena'], 'ilaw' => ['Loud and Clear'],
            'pictorial' => ['Lens Studio'], 'photoshoot' => ['Lens Studio'], 'prenup photography' => ['Lens Studio'], 'photo coverage' => ['Lens Studio'],
            'venue styling' => ['Bloom House'], 'event decorator' => ['Bloom House'], 'wedding styling' => ['Bloom House'], 'lights and sounds' => ['Loud and Clear'],
            'music' => ['Loud and Clear', 'MC Jun'],
            'litratista sa kasal' => ['Lens Studio'], 'naghahanap ako ng photographer sa Kabankalan' => ['Lens Studio'],
            'Someone who takes wedding pictures' => ['Lens Studio'],
            'Food for 100 guests' => ['Aling Nena'],
            'Person who decorates wedding venues' => ['Bloom House'],
            'Place for birthday celebration' => ['Hacienda'],
            'Lights and sounds for events' => ['Loud and Clear'],
            'photographers' => ['Lens Studio'], 'photog' => ['Lens Studio'],
        ] as $typed => $names) {
            $this->assertSame($names, $this->names($typed), $typed);
        }
    }

    public function test_the_strongest_match_comes_first(): void
    {
        $this->supplier('Kasalan Corner', 'venues', ['description' => 'We also know good photography.']);
        $this->supplier('Photography', 'videography');
        $this->supplier('Studio Two', 'videography')->services()->create(['name' => 'Photography', 'is_active' => true, 'supplier_category_id' => SupplierCategory::where('slug', 'videography')->value('id')]);

        // Name 100, service 95, category 90. A description that only mentions the word is no answer once an offer is named (BR-091).
        $this->assertSame(['Photography', 'Studio Two', 'Lens Studio'], collect($this->search('photography')['data'])->pluck('name')->all());
        $this->assertSame([100, 97, 95, 90, 80, 70, 65, 45, 35], array_values(SearchQuery::WEIGHTS));
    }

    public function test_equal_matches_take_turns_day_by_day_and_pages_stay_stable(): void
    {
        foreach (range(1, 9) as $i) {
            $this->supplier("Snap {$i}", 'photography', ['completeness_score' => 80 + $i]);
        }
        $order = fn (): array => collect([1, 2])->flatMap(fn (int $page) => $this->getJson("/api/v1/suppliers?q=photographer&per_page=5&page={$page}")->json('data.*.slug'))->all();
        $first = $order();
        $this->assertCount(10, array_unique($first));
        $this->assertSame($first, $order());

        $leaders = collect(range(0, 19))->map(function (int $day) use ($order): string {
            $this->travelTo(LocalDate::now()->startOfDay()->addDays($day)->addHours(9));
            Supplier::query()->update(['last_activity_at' => now()]);

            return $order()[0];
        });
        $this->assertGreaterThanOrEqual(6, $leaders->unique()->count());

        // An unfinished profile still comes after good ones, whatever the day.
        $this->supplier('Snap Empty', 'photography', ['completeness_score' => 20]);
        $this->assertSame('Snap Empty', collect($this->search('photographer')['data'])->last()['name']);
    }

    public function test_hidden_suppliers_never_show_in_results_suggestions_or_spelling(): void
    {
        $this->supplier('Zanzibar Lights', 'photography', ['status' => 'suspended']);
        $this->supplier('Zanzibar Two', 'photography', ['status' => 'draft']);
        $unverified = $this->supplier('Plain Lens', 'photography', ['verification_status' => 'not_submitted']);
        $this->supplier('Checked Lens', 'photography', ['verification_status' => 'verified']);
        SearchVocabulary::forget();

        $this->assertSame([], $this->names('zanzibar'));
        $this->assertStringNotContainsStringIgnoringCase('zanzibar', json_encode($this->search('zanzibr')['meta']));
        $this->assertSame([], $this->getJson('/api/v1/search/suggestions?q=zanz')->assertOk()->json('data.suppliers'));
        // Published but not verified: shown without the badge (BR-001), and left out by the filter.
        $this->assertContains($unverified->name, $this->names('photographer'));
        $this->assertSame(['Checked Lens'], $this->names('photographer', '&verified=1'));
    }

    public function test_filters_combine_with_the_search(): void
    {
        $priced = $this->supplier('Budget Snaps', 'photography');
        $package = new SupplierPackage;
        $package->forceFill(['supplier_id' => $priced->id, 'name' => 'Prenup set', 'price_type' => 'fixed', 'price_from' => 5000, 'is_active' => true])->save();

        $this->assertSame(['Budget Snaps'], $this->names('photografer', '&packages=1&location=city-of-kabankalan&max_price=6000&category=photography'));
        $this->assertSame([], $this->names('photografer', '&packages=1&max_price=4000'));
        $this->assertSame(['Budget Snaps', 'Lens Studio'], $this->names('photografer', '&packages=0'));
        // A package is found by its name.
        $this->assertContains('Budget Snaps', $this->names('prenup set'));
    }

    public function test_suggestions_while_typing(): void
    {
        $data = $this->getJson('/api/v1/search/suggestions?q=cat')->assertOk()->json('data');
        $this->assertSame(['catering'], array_column($data['categories'], 'slug'));
        $this->assertSame(['photography'], $this->getJson('/api/v1/search/suggestions?q=photograpy')->json('data.terms'));
        $this->assertSame(['Aling Nena'], $this->getJson('/api/v1/search/suggestions?q=nena')->json('data.suppliers.*.name'));
        // A category without public suppliers is a dead end and is never offered.
        $this->assertSame([], $this->getJson('/api/v1/search/suggestions?q=souvenir')->json('data.categories'));
        $this->getJson('/api/v1/search/suggestions?q=%25')->assertOk()->assertJsonPath('data.suppliers', []);
        $this->getJson('/api/v1/search/suggestions?q='.str_repeat('a', 101))->assertUnprocessable();
        $this->assertSame(0, SearchLog::count());
    }

    public function test_a_suggested_supplier_shows_its_picture_type_and_place(): void
    {
        $photos = $this->supplier('Zyx Photos', 'photography', ['base_location_id' => $this->town->id]);
        $private = $this->supplier('Zyx Private', 'catering');
        foreach ([[$photos, 'public'], [$private, 'private']] as [$supplier, $visibility]) {
            $logo = MediaAsset::forceCreate([
                'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'collection' => 'logo', 'disk' => 'local',
                'path' => "logos/{$visibility}.jpg", 'visibility' => $visibility, 'mime_type' => 'image/jpeg', 'size_bytes' => 1000,
                'checksum_sha256' => str_repeat('a', 64), 'processing_status' => 'ready',
                'variants' => ['card' => ['disk' => 'public', 'path' => "logos/{$visibility}-card.webp"]],
            ]);
            $supplier->forceFill(['logo_media_asset_id' => $logo->id])->save();
        }

        $found = collect($this->getJson('/api/v1/search/suggestions?q=zyx')->assertOk()->json('data.suppliers'))->keyBy('name');
        $this->assertSame(['Photography', 'City of Kabankalan'], [$found['Zyx Photos']['category'], $found['Zyx Photos']['location']]);
        $this->assertStringEndsWith('/logos/public-card.webp', $found['Zyx Photos']['logo_url']);
        // A picture that is not public, and a place nobody gave, stay out.
        $this->assertSame([null, null], [$found['Zyx Private']['logo_url'], $found['Zyx Private']['location']]);
    }

    public function test_popular_searches_never_show_what_people_typed_about_people(): void
    {
        foreach (['photographer' => 4, 'maria santos' => 9, 'catering' => 2, 'souvenirs' => 5] as $term => $times) {
            for ($i = 0; $i < $times; $i++) {
                $this->getJson('/api/v1/suppliers?q='.rawurlencode($term))->assertOk();
            }
        }

        // Too rare, not our words, or nothing found: left out.
        $this->assertSame(['photographer'], $this->getJson('/api/v1/search/suggestions')->assertOk()->json('data.popular'));
    }

    public function test_nothing_found_offers_the_nearest_real_alternative(): void
    {
        $this->supplier('Far Lens', 'photography', place: $this->elsewhere);

        $this->assertSame([], $this->names('catering in Bacolod'));
        $this->getJson('/api/v1/search/alternatives?q='.rawurlencode('catering in Bacolod'))->assertOk()
            ->assertJsonPath('data.relaxed', 'location')->assertJsonPath('data.query', ['q' => 'catering'])
            ->assertJsonPath('data.total', 1)->assertJsonPath('data.suppliers.0.name', 'Aling Nena')
            ->assertJsonPath('data.related_categories.0.slug', 'catering');
        $this->getJson('/api/v1/search/alternatives?q=photographer&verified=1&location=city-of-kabankalan')->assertOk()
            ->assertJsonPath('data.relaxed', 'filters')->assertJsonPath('data.total', 2);
        // Nothing relevant is said to be nothing.
        $this->getJson('/api/v1/search/alternatives?q=xqzwv')->assertOk()->assertJsonPath('data.relaxed', null)->assertJsonCount(0, 'data.suppliers');
    }

    /** WP-9.58: a supplier may be online without photos, so an empty Work tab asks for the suppliers behind it. Nobody searched twice, so it is not logged. */
    public function test_suppliers_without_photos_are_offered_when_no_work_matches(): void
    {
        $logged = SearchLog::query()->count();
        $this->getJson('/api/v1/search/alternatives?category=catering')->assertOk()
            ->assertJsonPath('data.relaxed', 'photos')->assertJsonPath('data.query', ['category' => 'catering'])
            ->assertJsonPath('data.total', 1)->assertJsonPath('data.suppliers.0.name', 'Aling Nena');
        $this->getJson('/api/v1/search/alternatives?q=photographer&location=city-of-kabankalan')->assertOk()
            ->assertJsonPath('data.relaxed', 'photos')->assertJsonPath('data.suppliers.0.name', 'Lens Studio');
        $this->getJson('/api/v1/search/alternatives')->assertOk()->assertJsonPath('data.relaxed', 'photos')->assertJsonPath('data.total', 8);
        $this->assertSame($logged, SearchLog::query()->count());
    }

    public function test_the_log_holds_what_was_searched_and_what_it_led_to_but_not_who(): void
    {
        $slug = Supplier::where('name', 'Lens Studio')->value('slug');
        $token = $this->search('Photograpy', '&verified=0&max_price=9000')['meta']['search']['id'];
        $log = SearchLog::sole();
        $this->assertSame([$token, 'photograpy', 'photography', 'photography', 1], [$log->token, $log->term, $log->normalized_term, $log->corrected_term, $log->result_count]);
        $this->assertSame(SupplierCategory::where('slug', 'photography')->value('id'), $log->matched_category_id);
        $this->assertEquals(['max_price' => '9000', 'verified' => '0'], $log->filters);
        $this->assertNotNull($log->duration_ms);

        $agent = ['User-Agent' => 'Mozilla/5.0'];
        $this->postJson("/api/v1/suppliers/{$slug}/views", ['search' => $token], $agent)->assertNoContent();
        $this->postJson("/api/v1/suppliers/{$slug}/views", ['search' => 'made-up'], $agent)->assertNoContent();
        $this->postJson("/api/v1/suppliers/{$slug}/views", ['search' => $token], ['User-Agent' => 'Googlebot'])->assertNoContent();
        $this->assertNotNull(ConsentText::current('inquiry.share_with_supplier')->first());
        $this->postJson("/api/v1/suppliers/{$slug}/inquiries", ['contact_name' => 'Sample Person', 'contact_mobile' => '09171234567', 'consent' => true, 'search' => $token], $agent)->assertCreated();
        $log->refresh();
        $this->assertSame([1, 1], [$log->profile_clicks, $log->inquiries]);

        // An old search is not credited.
        $this->travel(25)->hours();
        $this->postJson("/api/v1/suppliers/{$slug}/views", ['search' => $token], $agent)->assertNoContent();
        $this->assertSame(1, $log->refresh()->profile_clicks);
    }

    public function test_admin_insights_add_up(): void
    {
        $row = fn (array $values): array => ['token' => null, 'term' => null, 'normalized_term' => null, 'corrected_term' => null, 'category_id' => null, 'location_id' => null, 'view' => 'suppliers',
            'result_count' => 1, 'duration_ms' => 10, 'profile_clicks' => 0, 'inquiries' => 0, 'searched_on' => LocalDate::today(), 'created_at' => now(), ...$values];
        DB::table('search_logs')->insert([
            $row(['token' => 'a', 'term' => 'photograpy', 'normalized_term' => 'photography', 'corrected_term' => 'photography', 'profile_clicks' => 3, 'inquiries' => 1]),
            $row(['token' => 'b', 'term' => 'photography', 'normalized_term' => 'photography', 'location_id' => $this->town->id]),
            $row(['token' => 'c', 'term' => 'photography', 'normalized_term' => 'photography', 'duration_ms' => 40]),
            $row(['token' => 'd', 'term' => 'videoke', 'normalized_term' => 'videoke', 'result_count' => 0]),
            $row(['term' => 'before', 'normalized_term' => null, 'duration_ms' => null]),
            $row(['term' => 'too old', 'searched_on' => LocalDate::now()->subDays(40)->toDateString()]),
        ]);

        $this->getJson('/api/v1/admin/search-insights')->assertUnauthorized();
        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/search-insights')->assertForbidden();
        $this->actingAs($this->admin())->getJson('/api/v1/admin/search-insights?days=5')->assertUnprocessable();
        $data = $this->getJson('/api/v1/admin/search-insights?days=30')->assertOk()->json('data');
        $this->assertSame([5, 4, 3, 1], [$data['searches'], $data['with_results'], $data['profile_visits'], $data['inquiries']]);
        $this->assertEquals(['value' => 0.2, 'numerator' => 1, 'denominator' => 5], $data['zero_result_rate']);
        // One search with three visits is one search that led somewhere.
        $this->assertEquals(['value' => 0.25, 'numerator' => 1, 'denominator' => 4], $data['click_rate']);
        $this->assertSame(['label' => 'photography', 'searches' => 3, 'clicked' => 1, 'inquired' => 1], $data['popular_terms'][0]);
        $this->assertSame([['label' => 'videoke', 'searches' => 1]], $data['zero_result_terms']);
        $this->assertSame([['label' => 'photograpy', 'corrected' => 'photography', 'searches' => 1]], $data['corrections']);
        $this->assertSame([['label' => 'photography', 'searches' => 3, 'before' => 0]], $data['trending_terms']);
        $this->assertSame([['label' => 'City of Kabankalan', 'searches' => 1]], $data['locations']);
        $this->assertSame(18, $data['speed']['average_ms']);
        SearchLog::query()->delete();
        $this->assertNull($this->getJson('/api/v1/admin/search-insights')->assertOk()->json('data.zero_result_rate.value'));
    }

    public function test_an_admin_teaches_search_a_word(): void
    {
        $this->assertSame([], $this->names('tigkuha'));
        $entry = ['kind' => 'synonym', 'phrase' => 'Tigkuha', 'means' => 'photographer'];
        $this->postJson('/api/v1/admin/search-terms', $entry)->assertUnauthorized();
        $this->actingAs(User::factory()->create())->postJson('/api/v1/admin/search-terms', $entry)->assertForbidden();

        $admin = $this->admin();
        $id = $this->actingAs($admin)->postJson('/api/v1/admin/search-terms', $entry)->assertCreated()->json('data.id');
        $this->assertSame(['Lens Studio'], $this->names('tigkuha'));
        $this->assertSame('Tigkuha', $this->getJson('/api/v1/admin/search-terms?q=tigk')->assertOk()->json('data.0.phrase'));

        $this->postJson('/api/v1/admin/search-terms', [...$entry, 'phrase' => 'tigkuhas'])->assertJsonValidationErrorFor('phrase', 'error.details');
        $this->postJson('/api/v1/admin/search-terms', [...$entry, 'phrase' => 'for the'])->assertJsonValidationErrorFor('phrase', 'error.details');
        $this->postJson('/api/v1/admin/search-terms', [...$entry, 'phrase' => 'abc', 'means' => 'spaceship'])->assertJsonValidationErrorFor('means', 'error.details');

        $this->patchJson("/api/v1/admin/search-terms/{$id}", ['is_active' => false])->assertOk();
        $this->assertSame([], $this->names('tigkuha'));
        $this->patchJson("/api/v1/admin/search-terms/{$id}", ['is_active' => true, 'means' => 'catering'])->assertOk();
        $this->assertSame(['Aling Nena'], $this->names('tigkuha'));
        $this->deleteJson("/api/v1/admin/search-terms/{$id}")->assertNoContent();
        $this->assertSame([], $this->names('tigkuha'));
        $this->assertSame(['search_term.created', 'search_term.updated', 'search_term.updated', 'search_term.deleted'], AuditLog::where('action', 'like', 'search_term.%')->orderBy('id')->pluck('action')->all());
    }

    public function test_every_dictionary_entry_leads_somewhere(): void
    {
        foreach (SearchTerm::all() as $term) {
            $this->assertTrue(SearchIntent::understands($term->means), "{$term->phrase} => {$term->means}");
        }
        $this->assertGreaterThan(100, SearchTerm::count());
    }

    public function test_letters_wrong_missing_extra_and_swapped(): void
    {
        foreach ([['caterng', 'catering', 1], ['cateering', 'catering', 0], ['cateirng', 'catering', 1], ['fotografer', 'photographer', 0], ['cake', 'take', 1]] as [$a, $b, $mistakes]) {
            $this->assertSame($mistakes, SearchText::mistakes($a, $b), "{$a} {$b}");
        }
    }

    public function test_hostile_input_is_only_text(): void
    {
        foreach (["' OR 1=1 --", '"); DROP TABLE suppliers; --', '<script>alert(1)</script>', '\\\\', '%_%', str_repeat('photo ', 16), '🎉🎉'] as $text) {
            $this->getJson('/api/v1/suppliers?q='.rawurlencode($text))->assertOk();
            $this->getJson('/api/v1/portfolio?q='.rawurlencode($text))->assertOk();
            $this->getJson('/api/v1/search/suggestions?q='.rawurlencode($text))->assertOk();
            $this->getJson('/api/v1/search/alternatives?q='.rawurlencode($text))->assertOk();
        }
        $this->getJson('/api/v1/suppliers?q[]=a')->assertUnprocessable();
        $this->assertSame(8, Supplier::count());
    }

    public function test_the_number_of_queries_does_not_grow_with_the_results(): void
    {
        $count = function (): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->search('wedding photograpy in kabankalan');

            return count(DB::getQueryLog());
        };
        $this->search('warm the caches');
        $few = $count();
        foreach (range(1, 12) as $i) {
            $this->supplier("Extra {$i}", 'photography');
        }
        $this->assertLessThanOrEqual($few, $count());
    }
}
