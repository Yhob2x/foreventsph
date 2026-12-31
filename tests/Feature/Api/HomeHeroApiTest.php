<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** WP-9.39: admins change the hero guests see on Home. */
class HomeHeroApiTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/admin/home-hero';

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        $this->seed(RoleSeeder::class);
        $this->admin = User::factory()->create()->assignRole('admin');
    }

    public function test_only_admins_reach_it(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
        $customer = User::factory()->create()->assignRole('customer');
        $this->actingAs($customer)->getJson(self::URL)->assertForbidden();
        $this->actingAs($customer)->putJson(self::URL, ['photos' => []])->assertForbidden();
        $this->actingAs($customer)->postJson(self::URL.'/photos')->assertForbidden();
        $this->actingAs($customer)->deleteJson(self::URL.'/photos/a.webp')->assertForbidden();
    }

    public function test_texts_and_switches_change_home_and_are_audited(): void
    {
        $slides = $this->actingAs($this->admin)->getJson(self::URL)->assertOk()->assertJsonCount(3, 'data.slides')->json('data.slides');
        $slides[0]['title'] = 'Plan with us';
        $slides[0]['accent'] = null;
        $slides[1]['enabled'] = false;
        $this->putJson(self::URL, ['slides' => $slides])->assertOk()->assertJsonPath('data.slides.0.title', 'Plan with us');
        $this->putJson(self::URL, ['slides' => $slides])->assertOk();
        $this->assertSame(1, AuditLog::where('action', 'home_hero.updated')->count()); // saving the same again is no change

        $this->flushSession();
        $this->app['auth']->forgetGuards();
        $this->get('/')->assertInertia(fn (Assert $page) => $page->has('heroSlides', 2)
            ->where('heroSlides.0.title', 'Plan with us')->where('heroSlides.0.accent', '')->where('heroSlides.1.key', 'planner'));
    }

    public function test_slides_are_checked(): void
    {
        $slides = $this->actingAs($this->admin)->getJson(self::URL)->json('data.slides');
        $this->putJson(self::URL, [])->assertUnprocessable();
        $this->putJson(self::URL, ['slides' => array_slice($slides, 0, 2)])->assertUnprocessable();
        $this->putJson(self::URL, ['slides' => [$slides[0], $slides[0], $slides[2]]])->assertUnprocessable();
        $slides[0]['title'] = str_repeat('a', 61);
        $this->putJson(self::URL, ['slides' => $slides])->assertUnprocessable();
    }

    public function test_photos_are_shrunk_ordered_and_removed(): void
    {
        $upload = fn () => $this->actingAs($this->admin)->postJson(self::URL.'/photos', ['photo' => UploadedFile::fake()->image('party.jpg', 800, 1000)]);
        $upload()->assertOk();
        [$first, $second] = array_column($upload()->assertOk()->json('data.photos'), 'name');
        $this->assertSame([480, 600], array_slice(getimagesizefromstring(Storage::disk('public')->get("hero/{$first}")), 0, 2));

        Storage::disk('public')->put('hero/by-hand.jpg', 'x');
        $this->putJson(self::URL, ['photos' => [$second, $first, '../../.env']])->assertOk()
            ->assertJsonPath('data.photos.0.name', $second)->assertJsonPath('data.photos.1.name', $first)->assertJsonPath('data.photos.2.name', 'by-hand.jpg');

        $this->deleteJson(self::URL.'/photos/'.$second)->assertOk()->assertJsonCount(2, 'data.photos');
        Storage::disk('public')->assertMissing("hero/{$second}");
        $this->deleteJson(self::URL.'/photos/'.$second)->assertNotFound();
        $this->deleteJson(self::URL.'/photos/..%2Fsuppliers')->assertNotFound();
        $this->assertSame(['home_hero.photo_added', 'home_hero.photo_added', 'home_hero.photos_ordered', 'home_hero.photo_removed'], AuditLog::orderBy('id')->pluck('action')->all());
    }

    public function test_a_wrong_file_or_a_ninth_photo_is_refused(): void
    {
        $this->actingAs($this->admin)->postJson(self::URL.'/photos', ['photo' => UploadedFile::fake()->create('a.pdf', 10, 'application/pdf')])->assertUnprocessable();
        foreach (range(1, 8) as $n) {
            Storage::disk('public')->put("hero/{$n}.jpg", 'x');
        }
        $this->postJson(self::URL.'/photos', ['photo' => UploadedFile::fake()->image('a.jpg', 400, 500)])->assertUnprocessable();
        $this->assertCount(8, Storage::disk('public')->files('hero'));
    }
}
