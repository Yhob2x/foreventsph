<?php

namespace Tests\Feature\Security;

use App\Http\Controllers\RankingController;
use App\Models\EventGuide;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Dom\HTMLDocument;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Text people write must not change the structure of the HTML documents the server builds. */
class HostileTextInPagesTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    /** Without a closing tag this makes an HTML parser read the rest of the document as script text. */
    private const SWALLOW = 'Bloom <!--<script>';

    private const BREAKOUT = '"\'></title></script><script>alert(1)</script><img src=x onerror=alert(1)>';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    /** Sends the change as the owner of a published business, over the API. */
    private function rename(Supplier $supplier, array $data): void
    {
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $this->actingAs($owner)->patchJson("/api/v1/supplier/businesses/{$supplier->ulid}", $data)->assertOk();
        $this->app['auth']->forgetGuards();
    }

    /** The app can start: its mount point exists and its page data is JSON, as a browser parses the document. */
    private function assertAppBoots(string $html): void
    {
        $document = HTMLDocument::createFromString($html, LIBXML_NOERROR);
        $data = $document->querySelector('script[data-page="app"]');
        $this->assertNotNull($data);
        $this->assertNotNull($document->getElementById('app'), 'The mount point #app was swallowed by the page data.');
        $this->assertNotNull(json_decode($data->textContent, true), 'The page data is no longer JSON.');
        foreach ($document->querySelectorAll('script') as $script) {
            $this->assertStringNotContainsString('alert(1)</', $script->textContent);
            $this->assertTrue($script->hasAttribute('src') || $script->hasAttribute('data-page') || $script->getAttribute('type') === 'application/ld+json' || $script->getAttribute('type') === 'module');
        }
        $this->assertCount(0, $document->querySelectorAll('[onerror]'));
    }

    /** @return array<string, array{string}> */
    public static function payloads(): array
    {
        return ['comment and script opener' => [self::SWALLOW], 'tag breakout' => [self::BREAKOUT]];
    }

    #[DataProvider('payloads')]
    public function test_a_business_name_cannot_break_the_ranking_page(string $name): void
    {
        $suppliers = array_map(fn () => $this->publicSupplier(), range(1, 5));
        $item = $this->publicPhoto($suppliers[0]);
        foreach (User::factory()->count(3)->create(['created_at' => now()->subDays(40)]) as $user) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $user->id, 'portfolio_item_id' => $item->id, 'created_at' => now()->subDay(), 'updated_at' => now()->subDay()]);
        }
        $this->rename($suppliers[0], ['name' => $name]);

        $html = $this->get('/rankings/top')->assertOk()->getContent();
        $this->assertStringContainsString($suppliers[0]->slug, $html);
        $this->assertAppBoots($html);
    }

    #[DataProvider('payloads')]
    public function test_a_business_description_cannot_break_a_guide(string $text): void
    {
        $supplier = $this->publicSupplier();
        $this->publicPhoto($supplier);
        EventGuide::query()->create(['slug' => 'photographers', 'title' => 'Photographers', 'summary' => 'What to ask.', 'body' => 'Look at albums.', 'published_at' => now()]);
        $this->rename($supplier, ['tagline' => $text]);

        $html = $this->get('/guides/photographers')->assertOk()->getContent();
        $this->assertStringContainsString($supplier->slug, $html);
        $this->assertAppBoots($html);
    }

    #[DataProvider('payloads')]
    public function test_a_hostile_name_stays_text_on_the_profile_and_its_share_page(string $name): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier, ['caption' => $name, 'alt_text' => $name]);
        $this->rename($supplier, ['name' => $name, 'tagline' => $name]);

        $html = $this->get("/suppliers/{$supplier->slug}")->assertOk()->getContent();
        $this->assertAppBoots($html);
        $page = HTMLDocument::createFromString($html, LIBXML_NOERROR);
        $this->assertSame($name, json_decode($page->querySelector('script[type="application/ld+json"]')->textContent, true)['name']);

        $share = HTMLDocument::createFromString($this->get("/share/suppliers/{$supplier->slug}?photo={$photo->ulid}&ref=https://evil.example")->assertOk()->getContent(), LIBXML_NOERROR);
        $this->assertCount(1, $share->querySelectorAll('script'));
        $this->assertCount(0, $share->querySelectorAll('img, iframe, [onerror]'));
        // share-redirect.js follows the first link: always this site.
        $this->assertSame(rtrim((string) config('app.url'), '/')."/suppliers/{$supplier->slug}#photo-{$photo->ulid}", $share->querySelector('a')->getAttribute('href'));
    }

    public function test_the_badge_and_the_sitemap_stay_well_formed_with_a_hostile_category_name(): void
    {
        $suppliers = array_map(fn () => $this->publicSupplier(), range(1, 5));
        $item = $this->publicPhoto($suppliers[0]);
        foreach (User::factory()->count(3)->create(['created_at' => now()->subDays(40)]) as $user) {
            DB::table('portfolio_appreciations')->insert(['user_id' => $user->id, 'portfolio_item_id' => $item->id, 'created_at' => now()->subDay(), 'updated_at' => now()->subDay()]);
        }
        DB::table('supplier_categories')->where('slug', 'photography')->update(['name' => self::BREAKOUT]);
        $token = RankingController::badgeToken('top', $suppliers[0]->slug, 'photography', null);

        $svg = $this->get("/rankings/badge/{$token}.svg")->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('Content-Security-Policy')->getContent();
        $xml = simplexml_load_string($svg);
        $this->assertNotFalse($xml);
        $this->assertCount(0, $xml->xpath('//*[local-name()="script" or local-name()="img" or @onload or @onerror]'));
        $this->assertNotFalse(simplexml_load_string($this->get('/sitemap.xml')->assertOk()->getContent()));
    }

    /** @return array<string, array{string, string}> */
    public static function badLinks(): array
    {
        $links = [];
        foreach (['javascript:alert(1)', "java\nscript:alert(1)", 'data:text/html,<script>alert(1)</script>', '//evil.example', 'javascript://example.com/%0aalert(1)', 'vbscript:x'] as $i => $link) {
            foreach (['website_url', 'facebook_url', 'instagram_url', 'tiktok_url'] as $field) {
                $links["{$field} {$i}"] = [$field, $link];
            }
        }

        return $links + [
            'facebook look-alike' => ['facebook_url', 'https://facebook.com.evil.example/page'],
            'facebook user info' => ['facebook_url', 'https://facebook.com@evil.example/page'],
            'instagram backslash' => ['instagram_url', 'https://evil.example\\@instagram.com/x'],
            'tiktok user info' => ['tiktok_url', 'https://x:y@tiktok.com/@a'],
        ];
    }

    #[DataProvider('badLinks')]
    public function test_profile_links_refuse_scripts_and_look_alikes(string $field, string $link): void
    {
        $supplier = $this->publicSupplier();
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $this->actingAs($owner)->patchJson("/api/v1/supplier/businesses/{$supplier->ulid}", [$field => $link])->assertUnprocessable();
    }

    public function test_a_website_cannot_hide_its_host_behind_user_info(): void
    {
        $supplier = $this->publicSupplier();
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $this->actingAs($owner)->patchJson("/api/v1/supplier/businesses/{$supplier->ulid}", ['website_url' => 'https://www.facebook.com@evil.example/'])->assertUnprocessable();
    }

    public function test_sign_in_redirects_carry_only_an_address_of_this_site(): void
    {
        foreach (['/account?next=https://evil.example', '/admin/users?x=//evil.example', '/supplier/profile?x=1'] as $path) {
            $location = (string) $this->get($path)->assertRedirect()->headers->get('Location');
            $this->assertStringStartsWith(url('/'), $location);
            parse_str((string) parse_url($location, PHP_URL_QUERY), $query);
            $this->assertSame($path, $query['redirect']);
        }
    }
}
