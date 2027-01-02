<?php

namespace Tests\Feature;

use App\Enums\LocationType;
use App\Enums\SupplierStatus;
use App\Models\Location;
use App\Models\MonthlyRanking;
use App\Models\SupplierCategory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** WP-9.5: robots.txt, the robots tag, the sitemap and the business facts on a profile. */
class SearchEngineTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    private const TAG = '<meta name="robots" content="noindex, nofollow">';

    /** @return list<string> the paths of the sitemap */
    private function paths(): array
    {
        $response = $this->get('/sitemap.xml')->assertOk()->assertHeader('Content-Type', 'application/xml; charset=UTF-8')->assertCookieMissing(config('session.cookie'));
        $urls = [];
        foreach (simplexml_load_string($response->getContent())->url as $url) {
            $urls[] = substr((string) $url->loc, strlen(url('/'))) ?: '/';
        }

        return $urls;
    }

    public function test_everything_is_closed_until_launch(): void
    {
        $this->assertFileDoesNotExist(public_path('robots.txt')); // the web server would answer with it instead
        $this->assertStringContainsString("User-agent: facebookexternalhit\nDisallow:\n\nUser-agent: *\nDisallow: /\n", $this->get('/robots.txt')->assertOk()->getContent()); // Facebook reads pages only for link previews
        foreach (['/', '/about', '/contact', '/sign-in'] as $page) {
            $this->assertStringContainsString(self::TAG, $this->get($page)->assertOk()->getContent());
        }
    }

    public function test_the_launch_setting_opens_public_pages_and_nothing_else(): void
    {
        config(['app.search_engines' => true]);
        $supplier = $this->supplier('Bloom Studio');

        $robots = $this->get('/robots.txt')->assertOk()->assertHeader('Content-Type', 'text/plain; charset=UTF-8')->getContent();
        $this->assertStringContainsString("Disallow:\n", $robots);
        $this->assertStringContainsString('Sitemap: '.url('/sitemap.xml'), $robots);

        // Every page the sitemap names may be indexed.
        foreach ($this->paths() as $path) {
            $this->assertStringNotContainsString(self::TAG, $this->get($path)->assertOk()->getContent(), $path);
        }
        $this->assertContains("/suppliers/{$supplier->slug}", $this->paths());

        foreach (['/sign-in', '/supplier/login', '/supplier/invite/abc', '/admin/login', '/forgot-password', '/reset-password'] as $path) {
            $this->assertStringContainsString(self::TAG, $this->get($path)->getContent(), $path);
        }
        $this->actingAs($this->customer);
        $this->assertStringContainsString(self::TAG, $this->get('/account')->assertOk()->getContent());
        $this->assertStringContainsString(self::TAG, $this->get('/no-such-page')->assertNotFound()->getContent());
    }

    public function test_every_listed_page_has_its_own_title_and_address(): void
    {
        $this->supplier('Bloom Studio');
        $titles = [];
        foreach ($this->paths() as $path) {
            $html = $this->get($path)->assertOk()->getContent();
            $this->assertStringContainsString('<link rel="canonical" href="'.url($path).'">', $html, $path);
            preg_match('~<title>(.+?)</title>~', $html, $match);
            $titles[$path] = $match[1];
        }
        $this->assertSame($titles, array_unique($titles));

        // Shared links to the sign-in pages say what they are for, and stay out of search engines.
        $this->assertStringContainsString('<title>List your business | foreventsPh</title>', $this->get('/supplier/register')->assertOk()->assertDontSee('rel="canonical"', false)->getContent());
    }

    public function test_the_sitemap_lists_only_what_visitors_can_see(): void
    {
        $shown = $this->supplier('Bloom Studio');
        $hidden = $this->supplier('Hidden Studio', ['status' => SupplierStatus::Suspended], ['catering']);
        $listed = $this->published($this->plan(['title' => 'Listed plan']), ['visibility' => 'public']);
        $unlisted = $this->published($this->plan(['title' => 'Link only']), ['visibility' => 'unlisted']);
        MonthlyRanking::forceCreate(['month' => '2026-10', 'title' => 'Best of October', 'published_at' => now()]);
        MonthlyRanking::forceCreate(['month' => '2026-11', 'title' => 'Draft']);
        $quiet = (new Location)->forceFill(['name' => 'Quiet Town', 'slug' => 'quiet-town', 'type' => LocationType::Municipality, 'is_active' => true, 'psgc_code' => '9930000000']);
        $quiet->save();

        $paths = $this->paths();

        foreach (['/', '/help', "/suppliers/{$shown->slug}", '/categories/photography', '/locations/kabankalan-city', "/event-plans/{$listed->slug}", '/best-of/2026-10'] as $path) {
            $this->assertContains($path, $paths);
        }
        foreach (["/suppliers/{$hidden->slug}", '/categories/catering', '/locations/quiet-town', "/event-plans/{$unlisted->slug}", '/best-of/2026-11'] as $path) {
            $this->assertNotContains($path, $paths);
        }
        $this->assertSame($paths, array_values(array_unique($paths)));

        // A province is a page of its own as soon as one of its towns has a business.
        $province = (new Location)->forceFill(['name' => 'Test Province', 'slug' => 'test-province', 'type' => LocationType::Province, 'is_active' => true, 'psgc_code' => '9940000000']);
        $province->save();
        $this->assertNotContains('/locations/test-province', $this->paths());
        Location::where('slug', 'kabankalan-city')->update(['parent_id' => $province->id]);
        $this->assertContains('/locations/test-province', $this->paths());

        // The last business of a category leaves: its page is gone from the list at once.
        SupplierCategory::where('slug', 'photography')->update(['is_active' => false]);
        $this->assertNotContains('/categories/photography', $this->paths());
        $this->assertNotContains("/suppliers/{$shown->slug}", $this->paths());
    }

    public function test_a_profile_states_the_public_facts_of_the_business_only(): void
    {
        $supplier = $this->supplier('Sulyap </script><b>Studio', [
            'public_phone' => '09171234567', 'public_email' => 'hello@example.test', 'address_line' => '12 Rizal Street', 'show_address' => false,
        ]);
        $html = $this->get("/suppliers/{$supplier->slug}")->assertOk()->getContent();

        $this->assertSame(1, preg_match('#<script type="application/ld\+json">(.*?)</script>#s', $html, $match));
        $facts = json_decode($match[1], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame(['LocalBusiness', 'Sulyap </script><b>Studio', url("/suppliers/{$supplier->slug}")], [$facts['@type'], $facts['name'], $facts['url']]);
        $this->assertSame(['City of Kabankalan'], $facts['areaServed']);
        $this->assertContains($supplier->facebook_url, $facts['sameAs']);
        foreach (['telephone', 'email', 'aggregateRating', 'review'] as $key) {
            $this->assertArrayNotHasKey($key, $facts);
        }
        foreach (['09171234567', 'hello@example.test', 'Rizal'] as $private) {
            $this->assertStringNotContainsString($private, $match[1]);
        }
        $this->assertStringNotContainsString('ld+json', $this->get('/about')->getContent());
    }
}
