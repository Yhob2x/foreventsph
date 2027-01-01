<?php

namespace Tests\Feature;

use App\Enums\SupplierStatus;
use App\Models\SupplierCategory;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Inertia pages (ADR-0007): each URL renders its page, guards redirect, public pages carry meta tags. */
class PageRoutesTest extends TestCase
{
    use PublicPortfolioFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_public_and_sign_in_pages_render_their_component(): void
    {
        $pages = [
            '/' => 'home', '/about' => 'about', '/event-planner' => 'public/event-planner', '/event-plans' => 'public/event-plans', '/full-packages' => 'public/full-packages', '/contact' => 'contact', '/help' => 'help', '/terms' => 'terms', '/privacy' => 'privacy',
            '/sign-in' => 'auth/sign-in', '/supplier/login' => 'supplier/login', '/supplier/register' => 'supplier/login',
            '/admin/login' => 'admin/login', '/forgot-password' => 'auth/forgot-password',
            '/reset-password' => 'auth/reset-password', '/verify-email' => 'auth/verify-email',
        ];

        foreach ($pages as $url => $component) {
            $this->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page->component($component));
        }
    }

    public function test_unknown_pages_render_the_not_found_page_with_a_404(): void
    {
        $this->get('/no-such-page')->assertNotFound()->assertInertia(fn (Assert $page) => $page->component('not-found'));
        $this->get('/suppliers/no-such-supplier')->assertNotFound()->assertInertia(fn (Assert $page) => $page->component('not-found'));
        // API misses keep the JSON error envelope.
        $this->getJson('/api/v1/no-such-endpoint')->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');
    }

    public function test_explore_redirects_to_the_suppliers_tab_with_its_filters(): void
    {
        $this->get('/explore?q=photo&location=kabankalan-city')->assertRedirect('/?view=suppliers&q=photo&location=kabankalan-city');
    }

    public function test_supplier_page_renders_with_server_meta_tags_and_hides_unpublished_suppliers(): void
    {
        $supplier = $this->publicSupplier(attributes: ['name' => 'Sulyap <Studio>', 'tagline' => 'Weddings in Kabankalan']);

        $response = $this->get("/suppliers/{$supplier->slug}")->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('public/supplier')->where('slug', $supplier->slug));
        $html = $response->getContent();
        $this->assertStringContainsString('<title>Sulyap &lt;Studio&gt; | Event supplier | foreventsPh</title>', $html);
        $this->assertStringContainsString('<meta name="description" content="Weddings in Kabankalan">', $html);
        $this->assertStringContainsString('<link rel="canonical" href="'.url("/suppliers/{$supplier->slug}").'">', $html);

        $hidden = $this->publicSupplier(attributes: ['status' => SupplierStatus::Suspended]);
        $this->get("/suppliers/{$hidden->slug}")->assertNotFound();
    }

    public function test_category_and_location_pages_exist_only_when_the_api_shows_them(): void
    {
        $this->publicSupplier();

        $this->get('/categories/photography')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('public/category')->where('slug', 'photography')->where('category.name', 'Photography'))
            ->assertSee('<title>Photography event suppliers | foreventsPh</title>', false)
            // A page without a picture of its own shares the site's own.
            ->assertSee('<meta property="og:image" content="'.url('/share-default.png').'">', false)
            ->assertSee('<meta name="twitter:card" content="summary_large_image">', false);
        $this->assertSame([1200, 630], array_slice(getimagesize(public_path('share-default.png')), 0, 2));
        $this->get('/locations/kabankalan-city')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('public/location')->where('slug', 'kabankalan-city')->where('location.name', 'City of Kabankalan'));
        // A category with no published supplier is not a page (MASTER_BLUEPRINT §19).
        $this->get('/categories/catering')->assertNotFound();
    }

    public function test_home_shows_guests_the_owners_hero_photos_in_name_order(): void
    {
        Storage::fake('public');
        $this->get('/')->assertInertia(fn (Assert $page) => $page->where('heroPhotos', []));
        foreach (['10.jpg', '2 beach.webp', 'notes.txt'] as $name) {
            Storage::disk('public')->put("hero/{$name}", 'x');
        }
        $this->get('/')->assertInertia(fn (Assert $page) => $page->has('heroPhotos', 2)
            ->where('heroPhotos.0', fn (string $url) => str_ends_with($url, '/hero/2%20beach.webp'))
            ->where('heroPhotos.1', fn (string $url) => str_ends_with($url, '/hero/10.jpg')));
        $this->actingAs(User::factory()->create())->get('/')->assertInertia(fn (Assert $page) => $page->where('heroPhotos', []));
    }

    public function test_home_holds_a_place_for_picks_only_when_the_public_can_see_one(): void
    {
        $home = fn (bool $expected) => $this->get('/')->assertInertia(fn (Assert $page) => $page->where('hasPicks', $expected));
        $photo = $this->publicPhoto($this->publicSupplier());
        $home(false);
        $photo->forceFill(['curated_at' => now()])->save();
        $home(true);
        $photo->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $home(false);
    }

    public function test_home_shows_new_suppliers_only_when_there_are_enough(): void
    {
        $home = fn (bool $expected) => $this->get('/')->assertInertia(fn (Assert $page) => $page->where('hasNew', $expected));
        foreach (range(1, 3) as $i) {
            $this->publicSupplier()->forceFill(['published_at' => now()])->save();
        }
        $old = $this->publicSupplier();
        $old->forceFill(['published_at' => now()->subDays(61)])->save();
        $home(false);
        $old->forceFill(['published_at' => now()->subDays(59)])->save();
        $home(true);
    }

    public function test_public_pages_name_their_first_api_requests_so_the_browser_asks_at_once(): void
    {
        $preloads = function (string $url): array {
            preg_match_all('#<link rel="preload" as="fetch" crossorigin="use-credentials" href="([^"]+)">#', (string) $this->get($url)->assertOk()->getContent(), $found);

            return array_map('html_entity_decode', $found[1]);
        };
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);

        $this->assertSame(['/api/v1/portfolio?per_page=24', '/api/v1/categories'], $preloads('/'));
        $photo->forceFill(['curated_at' => now()])->save();
        $this->assertSame(['/api/v1/portfolio?curated=1&per_page=12', '/api/v1/portfolio?per_page=24', '/api/v1/categories'], $preloads('/'));
        $this->assertSame(['/api/v1/portfolio?category=photography&per_page=24'], $preloads('/categories/photography'));
        $this->assertSame(['/api/v1/suppliers?location=kabankalan-city&page=1&per_page=12'], $preloads('/locations/kabankalan-city'));
        $this->assertSame(["/api/v1/suppliers/{$supplier->slug}"], $preloads("/suppliers/{$supplier->slug}"));

        // Another view, filter or a signed-in visitor's own topics ask for something else.
        $this->assertSame([], $preloads('/?view=suppliers'));
        $this->assertSame([], $preloads('/categories/photography?view=suppliers'));
        SupplierCategory::query()->where('slug', 'photography')->update(['presentation' => 'menu']);
        $this->assertSame([], $preloads('/categories/photography'));
        $this->actingAs(User::factory()->create());
        $this->assertSame(['/api/v1/portfolio?curated=1&per_page=12', '/api/v1/categories'], $preloads('/'));
    }

    public function test_home_names_its_first_picked_photo_with_the_sizes_the_grid_uses(): void
    {
        $this->get('/')->assertDontSee('as="image"', false);
        $supplier = $this->publicSupplier();
        $this->publicPhoto($supplier)->forceFill(['curated_at' => now()->subDay()])->save();
        $this->publicPhoto($supplier)->forceFill(['curated_at' => now()])->save();

        $first = $this->getJson('/api/v1/portfolio?curated=1&per_page=12')->json('data.0.image.srcset');
        $this->assertNotEmpty($first);
        preg_match('#<link rel="preload" as="image" imagesrcset="([^"]+)" imagesizes="([^"]+)">#', (string) $this->get('/')->getContent(), $link);
        $this->assertSame($first, $link[1] ?? null);
        $this->assertStringContainsString("grid: '{$link[2]}'", (string) file_get_contents(resource_path('js/lib/format/image-sizes.ts')));
        $this->get('/?view=suppliers')->assertDontSee('as="image"', false);
    }

    public function test_account_pages_send_guests_to_sign_in(): void
    {
        $this->get('/account/saved')->assertRedirect('/sign-in?redirect=%2Faccount%2Fsaved');
        $this->get('/account/inquiries')->assertRedirect('/sign-in?redirect=%2Faccount%2Finquiries');
        $this->actingAs(User::factory()->create())->get('/account/saved')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('account-saved'));
        $this->get('/account/inquiries')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('account-inquiries'));
    }

    public function test_supplier_area_needs_the_supplier_role_and_opens_profile_tabs(): void
    {
        $this->get('/supplier/inquiries')->assertRedirect('/supplier/login?redirect=%2Fsupplier%2Finquiries');
        $this->actingAs(User::factory()->create())->get('/supplier/my-business')->assertRedirect('/supplier/login?redirect=%2Fsupplier%2Fmy-business');

        $supplier = $this->publicSupplier();
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $this->actingAs($owner);

        $this->get("/supplier/{$supplier->slug}/inquiries")->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('supplier/profile')->where('slug', $supplier->slug)->where('tab', 'inquiries'));
        $this->get('/supplier/welcome')->assertInertia(fn (Assert $page) => $page->component('supplier/welcome'));
        // Older addresses open the tab on the supplier's own profile, keeping the query.
        $this->get('/supplier/services-packages?x=1')->assertRedirect("/supplier/{$supplier->slug}/services?x=1");
        $this->get('/supplier')->assertRedirect("/supplier/{$supplier->slug}/dashboard");
        $this->get("/supplier/{$supplier->slug}/nope")->assertNotFound();
    }

    public function test_admin_area_needs_a_signed_in_admin(): void
    {
        $this->get('/admin/audit-logs')->assertRedirect('/admin/login?redirect=%2Fadmin%2Faudit-logs');

        $admin = User::factory()->withTwoFactor()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin)->get('/admin/audit-logs')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/audit-logs'));
        $this->get('/admin/plans')->assertRedirect('/admin?redirect=%2Fadmin%2Fplans'); // super admins only (BR-237)
        $this->get('/admin/users')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/users'));
        $this->get('/admin/best-of')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/best-of'));
        $this->get('/admin/messages')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/messages'));
        $this->get('/admin/review-requests')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/review-requests'));
        $this->get('/admin/reports')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/reports'));

        $admin->syncRoles('super_admin');
        $this->get('/admin/plans')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/plans'));
    }
}
