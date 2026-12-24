<?php

namespace Tests\Feature;

use App\Enums\SupplierStatus;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
            '/' => 'home', '/about' => 'about', '/event-planner' => 'public/event-planner', '/event-plans' => 'public/event-plans', '/contact' => 'contact', '/terms' => 'terms', '/privacy' => 'privacy',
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
            ->assertSee('<title>Photography event suppliers | foreventsPh</title>', false);
        $this->get('/locations/kabankalan-city')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('public/location')->where('slug', 'kabankalan-city')->where('location.name', 'City of Kabankalan'));
        // A category with no published supplier is not a page (MASTER_BLUEPRINT §19).
        $this->get('/categories/catering')->assertNotFound();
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

        $admin = User::factory()->create();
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
