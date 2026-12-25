<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\EventGuide;
use App\Models\EventType;
use App\Models\Location;
use App\Models\SupplierCategory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** WP-5.2: guides an administrator writes, and the page of one service in one town. */
class EventGuideTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private const TAG = '<meta name="robots" content="noindex, nofollow">';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        config(['app.search_engines' => true]);
    }

    private function input(array $overrides = []): array
    {
        return $overrides + [
            'title' => 'Choosing a photographer', 'summary' => 'What to ask before you book a photographer.',
            'body' => "## Before you ask\n\n".str_repeat('Look at whole albums, not only at the best photos. ', 5),
            'event_type' => 'wedding', 'category' => 'photography', 'location' => 'kabankalan-city',
        ];
    }

    /** @return list<string> */
    private function paths(): array
    {
        preg_match_all('#<loc>'.preg_quote(url('/'), '#').'(.*?)</loc>#', $this->get('/sitemap.xml')->getContent(), $match);

        return $match[1];
    }

    public function test_a_guide_is_a_draft_until_an_admin_publishes_it(): void
    {
        $this->supplier('Wedding Studio')->eventTypes()->attach(EventType::where('slug', 'wedding')->value('id'));
        $this->supplier('Birthday Studio');
        $admin = $this->user('admin', 'admin@example.test');
        $this->actingAs($admin)->postJson('/api/v1/admin/guides', $this->input())->assertCreated()
            ->assertJsonPath('data.slug', 'choosing-a-photographer')->assertJsonPath('data.published_at', null)->assertJsonPath('data.category.name', 'Photography');

        $this->get('/guides/choosing-a-photographer')->assertNotFound();
        $empty = $this->get('/guides')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('public/guides')->has('guides', 0)->where('hasGuides', false));
        $this->assertStringContainsString(self::TAG, $empty->getContent());
        $this->assertSame([], preg_grep('#^/guides#', $this->paths()));

        $this->patchJson('/api/v1/admin/guides/choosing-a-photographer', ['published' => true])->assertOk();
        $html = $this->get('/guides/choosing-a-photographer')->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('public/guide')->where('hasGuides', true)
                ->where('guide.category.slug', 'photography')->where('guide.location.name', 'City of Kabankalan')->has('guide.body')->where('suppliers.total', 1)->where('suppliers.data.0.name', 'Wedding Studio'))->getContent();
        $this->assertStringNotContainsString(self::TAG, $html);
        $this->assertStringContainsString('<title>Choosing a photographer | foreventsPh</title>', $html);
        $this->assertSame(0, DB::table('search_logs')->count()); // reading a guide is not a search
        $this->get('/guides')->assertInertia(fn (AssertableInertia $page) => $page->has('guides', 1)->missing('guides.0.body'));
        $this->assertContains('/guides', $this->paths());
        $this->assertContains('/guides/choosing-a-photographer', $this->paths());

        // Taken offline, changed and published again: the address and the first date stay out of the way of readers.
        $this->patchJson('/api/v1/admin/guides/choosing-a-photographer', ['published' => false])->assertOk()->assertJsonPath('data.published_at', null);
        $this->get('/guides/choosing-a-photographer')->assertNotFound();
        $this->patchJson('/api/v1/admin/guides/choosing-a-photographer', ['title' => 'A better title', 'slug' => 'other'])->assertOk()->assertJsonPath('data.slug', 'choosing-a-photographer');
        $this->deleteJson('/api/v1/admin/guides/choosing-a-photographer')->assertNoContent();

        $this->assertSame(['event_guide.created', 'event_guide.published', 'event_guide.unpublished', 'event_guide.updated', 'event_guide.deleted'], AuditLog::orderBy('id')->pluck('action')->all());
        $this->assertSame(0, EventGuide::count());
    }

    public function test_only_administrators_write_guides_and_links_must_be_open(): void
    {
        $this->actingAs($this->customer)->postJson('/api/v1/admin/guides', $this->input())->assertForbidden();
        $this->actingAs($this->customer)->getJson('/api/v1/admin/guides')->assertForbidden();

        Location::whereKey($this->otherTown->id)->update(['is_active' => false]);
        $this->actingAs($this->user('admin', 'admin@example.test'))
            ->postJson('/api/v1/admin/guides', $this->input(['location' => 'himamaylan', 'category' => 'nothing', 'body' => 'Too short', 'summary' => '']))
            ->assertUnprocessable()->assertJsonValidationErrors(['location', 'category', 'body', 'summary'], 'error.details');
        $this->postJson('/api/v1/admin/guides', $this->input(['event_type' => null, 'category' => null, 'location' => null]))->assertCreated()->assertJsonPath('data.location', null);
        // The same title gets an address of its own.
        $this->postJson('/api/v1/admin/guides', $this->input())->assertCreated()->assertJsonPath('data.slug', 'choosing-a-photographer-2');
    }

    public function test_a_link_that_was_closed_later_disappears_from_the_guide(): void
    {
        $this->actingAs($this->user('admin', 'admin@example.test'))->postJson('/api/v1/admin/guides', $this->input(['published' => true]))->assertCreated();
        SupplierCategory::where('slug', 'photography')->update(['is_active' => false]);
        $this->get('/guides/choosing-a-photographer')->assertInertia(fn (AssertableInertia $page) => $page->where('guide.category', null)->where('guide.location.slug', 'kabankalan-city'));
    }

    public function test_a_service_in_a_town_is_for_search_engines_once_three_businesses_offer_it(): void
    {
        $page = '/locations/kabankalan-city/photography';
        $this->supplier('One');
        $this->supplier('Two', [], ['photography'], [$this->province->id]); // the whole province covers the town
        $this->supplier('Elsewhere', [], ['photography'], [$this->otherTown->id]);
        $this->supplier('Draft', ['status' => 'draft']);

        $html = $this->get($page)->assertOk()->assertInertia(fn (AssertableInertia $p) => $p->component('public/town-service')->where('category.name', 'Photography'))->getContent();
        $this->assertStringContainsString(self::TAG, $html);
        $this->assertStringContainsString('<title>Photography in City of Kabankalan | foreventsPh</title>', $html);
        $this->assertNotContains($page, $this->paths());
        $this->get('/locations/kabankalan-city')->assertInertia(fn (AssertableInertia $p) => $p->where('services', [['slug' => 'photography', 'name' => 'Photography', 'businesses' => 2]]));

        $this->supplier('Three');
        $this->assertStringNotContainsString(self::TAG, $this->get($page)->getContent());
        $this->assertContains($page, $this->paths());

        $this->setting('landing_min_businesses', 4);
        $this->assertNotContains($page, $this->paths());

        // A province has no page per service: it would repeat its towns.
        $this->get('/locations/negros-occidental/photography')->assertNotFound();
        $this->assertSame([], preg_grep('#^/locations/negros-occidental/#', $this->paths()));

        // No business yet: the page helps, and stays out of search engines. Closed or unknown: not a page.
        $this->assertStringContainsString(self::TAG, $this->get('/locations/kabankalan-city/catering')->assertOk()->getContent());
        SupplierCategory::where('slug', 'catering')->update(['is_active' => false]);
        $this->get('/locations/kabankalan-city/catering')->assertNotFound();
        $this->get('/locations/kabankalan-city/nothing')->assertNotFound();
        Location::whereKey($this->town->id)->update(['is_active' => false]);
        $this->get($page)->assertNotFound();
    }

    public function test_an_open_town_without_a_business_is_not_for_search_engines(): void
    {
        $this->supplier('One');
        $this->assertStringNotContainsString(self::TAG, $this->get('/locations/kabankalan-city')->assertOk()->getContent());
        $this->assertStringContainsString(self::TAG, $this->get('/locations/himamaylan')->assertOk()->getContent());
    }

    public function test_public_texts_name_the_town_until_a_second_one_is_open(): void
    {
        $this->assertStringContainsString('<title>foreventsPh | Event suppliers in Negros</title>', $this->get('/')->getContent());
        Location::whereKey($this->otherTown->id)->update(['is_active' => false]);
        $this->get('/')->assertSee('<title>foreventsPh | Event suppliers in City of Kabankalan</title>', false)->assertInertia(fn (AssertableInertia $p) => $p->where('market', 'City of Kabankalan'));
        Location::whereKey($this->town->id)->update(['is_active' => false]);
        $this->assertSame('Negros', Location::marketName());
    }
}
