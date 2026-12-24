<?php

namespace Tests\Feature\Api;

use App\Enums\PromoEventType;
use App\Enums\PromoTemplateStatus;
use App\Models\AuditLog;
use App\Models\PromoCollection;
use App\Models\PromoTemplate;
use App\Models\PromoTemplateEvent;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Support\LocalDate;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Admin Template Manager of the Promo Studio (WP-2.15). */
class AdminPromoTemplatesApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private const URL = '/api/v1/admin/promo';

    private const LOOK = ['paper' => '#FFFFFF', 'ink' => '#20231D', 'muted' => '#5F6368', 'accent' => '#0057FF', 'soft' => '#EEF3FF', 'font' => 'SourceSans3-Bold'];

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        $this->seed([RoleSeeder::class, SupplierCategorySeeder::class]);
        $this->admin = $this->user('admin');
    }

    private function user(string $role): User
    {
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    /** @param array<string, mixed> $with */
    private function payload(array $with = []): array
    {
        return [...[
            'name' => 'Garden notes', 'description' => 'A calm card for one service.', 'tier' => 'free', 'purpose' => 'booking',
            'composition' => 'booking_notice', 'look' => self::LOOK, 'copy' => ['headline' => 'Now booking', 'cta' => null],
            'ratios' => ['square', 'portrait'], 'formats' => ['png', 'jpg'],
        ], ...$with];
    }

    /** @param array<string, mixed> $with */
    private function template(array $with = []): PromoTemplate
    {
        $template = new PromoTemplate;
        $template->forceFill([...$this->payload(), 'copy' => ['headline' => 'Now booking'], ...$with])->save();

        return $template->refresh();
    }

    private function audit(string $action): AuditLog
    {
        return AuditLog::where('action', $action)->sole();
    }

    public function test_only_admins_reach_any_route(): void
    {
        $template = $this->template();
        $collection = PromoCollection::create(['slug' => 'weddings', 'name' => 'Weddings']);
        $routes = collect(Route::getRoutes())->filter(fn ($route) => str_starts_with($route->uri(), 'api/v1/admin/promo/'));
        $this->assertCount(17, $routes);
        $users = [null, $this->user('customer'), $this->memberOf($this->publicSupplier()), $this->user('supplier')];

        foreach ($users as $user) {
            foreach ($routes as $route) {
                $url = '/'.str_replace(['{template}', '{collection}'], [$template->ulid, $collection->ulid], $route->uri());
                $response = ($user ? $this->actingAs($user) : $this)->json($route->methods()[0], $url);
                $this->assertSame($user ? 403 : 401, $response->status(), "{$route->methods()[0]} {$url}");
            }
        }
        $this->assertSame(0, AuditLog::count());
    }

    public function test_a_new_template_is_a_draft_until_it_is_published(): void
    {
        $supplier = $this->publicSupplier();
        $owner = $this->memberOf($supplier)->assignRole('supplier');
        $library = fn () => collect($this->actingAs($owner)->getJson("/api/v1/supplier/businesses/{$supplier->ulid}/promo/templates")->assertOk()->json('data'))->pluck('id')->all();
        $collection = PromoCollection::create(['slug' => 'weddings', 'name' => 'Weddings']);

        $id = $this->actingAs($this->admin)->postJson(self::URL.'/templates', $this->payload(['status' => 'published', 'collection' => $collection->ulid, 'categories' => ['photography']]))
            ->assertCreated()
            ->assertJsonPath('data.status', 'draft')->assertJsonPath('data.live', false)
            ->assertJsonPath('data.collection', $collection->ulid)->assertJsonPath('data.categories', ['photography'])
            ->assertJsonPath('data.copy', ['headline' => 'Now booking'])
            ->assertJsonPath('data.designs_count', 0)
            ->json('data.id');
        $this->assertSame('Garden notes', $this->audit('promo.template.created')->changes['after']['name']);
        $this->assertSame([], $library());

        $publish = self::URL."/templates/{$id}/publish";
        $this->actingAs($this->admin)->postJson($publish)->assertOk()->assertJsonPath('data.live', true);
        $this->actingAs($this->admin)->postJson($publish)->assertOk();
        $this->assertSame(['status' => 'published'], $this->audit('promo.template.published')->changes['after']);
        $this->assertSame([$id], $library());

        $this->actingAs($this->admin)->postJson(self::URL."/templates/{$id}/unpublish")->assertOk()->assertJsonPath('data.status', 'draft')->assertJsonPath('data.published_at', null);
        $this->assertSame($this->admin->id, $this->audit('promo.template.unpublished')->actor_user_id);
        $this->assertSame([], $library());
    }

    public function test_bad_settings_are_refused_with_the_field_that_is_wrong(): void
    {
        $cases = [
            'name' => ['name' => ''],
            'description' => ['description' => str_repeat('a', 256)],
            'tier' => ['tier' => 'gold'],
            'purpose' => ['purpose' => 'testimonial'],
            'composition' => ['composition' => ['x']],
            'collection' => ['collection' => 'nope'],
            'categories.0' => ['categories' => ['nope']],
            'ratios' => ['ratios' => []],
            'ratios.1' => ['ratios' => ['square', 'square']],
            'formats.0' => ['formats' => ['gif']],
            'look.accent' => ['look' => [...self::LOOK, 'accent' => 'red']],
            'look.font' => ['look' => [...self::LOOK, 'font' => '../../.env']],
            'look.soft' => ['look' => array_diff_key(self::LOOK, ['soft' => 1])],
            'look.ink' => ['look' => [...self::LOOK, 'ink' => '#BBBBBB']],
            'copy' => ['copy' => ['price' => 'From ₱100']], // booking_notice shows no price
            'copy.headline' => ['copy' => ['headline' => str_repeat('a', 71)]],
            'copy.details' => ['composition' => 'package_list', 'copy' => ['details' => array_fill(0, 7, 'x')]],
            'copy.details.0' => ['composition' => 'package_list', 'copy' => ['details' => [str_repeat('a', 61)]]],
            'available_from' => ['repeats_yearly' => true, 'available_until' => '2026-12-31'],
            'available_until' => ['available_from' => '2026-12-10', 'available_until' => '2026-12-09'],
        ];
        foreach ($cases as $field => $with) {
            $details = $this->actingAs($this->admin)->postJson(self::URL.'/templates', $this->payload($with))->assertUnprocessable()->json('error.details');
            $this->assertArrayHasKey($field, $details, $field);
        }
        $this->assertSame(0, PromoTemplate::count());
        $this->assertSame(0, AuditLog::count());
    }

    public function test_an_update_checks_against_the_saved_values_and_audits_only_what_changed(): void
    {
        $template = $this->template(['available_from' => '2026-12-01', 'composition' => 'service_spotlight', 'copy' => ['headline' => 'Hello', 'price' => 'From ₱100']]);
        $url = self::URL."/templates/{$template->ulid}";

        $this->actingAs($this->admin)->patchJson($url, ['available_until' => '2026-11-30'])->assertUnprocessable();
        $this->actingAs($this->admin)->patchJson($url, ['repeats_yearly' => true])->assertUnprocessable();
        $this->actingAs($this->admin)->patchJson($url, ['name' => $template->name])->assertOk();
        $this->assertSame(0, AuditLog::count());

        // October to January runs over New Year, which only a yearly season may do.
        $this->travelTo(Carbon::parse('2026-12-23 12:00', LocalDate::TIMEZONE));
        $this->actingAs($this->admin)->patchJson($url, [
            'available_from' => '2026-10-01', 'available_until' => '2026-01-06', 'repeats_yearly' => true, 'categories' => ['photography'],
            // The new layout has no price.
            'composition' => 'booking_notice',
        ])->assertOk()->assertJsonPath('data.available_until', '2026-01-06')->assertJsonPath('data.repeats_yearly', true)->assertJsonPath('data.copy', ['headline' => 'Hello']);
        $this->assertTrue($template->fresh()->forceFill(['status' => PromoTemplateStatus::Published])->isLive());

        $changes = $this->audit('promo.template.updated')->changes;
        $this->assertEqualsCanonicalizing(['available_from', 'available_until', 'repeats_yearly', 'categories', 'composition', 'copy'], array_keys($changes['after']));
        $this->assertSame([], $changes['before']['categories']);
        $this->assertSame('2026-12-01', $changes['before']['available_from']);
    }

    public function test_duplicate_makes_a_draft_without_files_and_seed_key(): void
    {
        $template = $this->template(['name' => str_repeat('a', 100), 'seed_key' => 'built-in', 'status' => 'published', 'published_at' => now(), 'preview_path' => 'a.jpg', 'artwork_path' => 'b.jpg']);
        $template->categories()->attach(SupplierCategory::where('slug', 'photography')->value('id'));

        $id = $this->actingAs($this->admin)->postJson(self::URL."/templates/{$template->ulid}/duplicate")->assertCreated()
            ->assertJsonPath('data.status', 'draft')->assertJsonPath('data.has_artwork', false)->assertJsonPath('data.has_custom_preview', false)
            ->assertJsonPath('data.categories', ['photography'])->json('data.id');

        $copy = PromoTemplate::where('ulid', $id)->sole();
        $this->assertNotSame($template->ulid, $id);
        $this->assertNull($copy->seed_key);
        $this->assertStringEndsWith(' copy', $copy->name);
        $this->assertSame($template->ulid, $this->audit('promo.template.duplicated')->changes['from']);
    }

    public function test_uploads_are_encoded_again_on_the_private_disk_and_replace_the_old_file(): void
    {
        $template = $this->template();
        $url = self::URL."/templates/{$template->ulid}";
        $png = UploadedFile::fake()->image('art.png', 2400, 1200);
        file_put_contents($png->getRealPath(), 'HIDDEN-PAYLOAD', FILE_APPEND);

        $this->actingAs($this->admin)->getJson("{$url}/artwork")->assertNotFound();
        $this->actingAs($this->admin)->post("{$url}/artwork", ['image' => $png], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.has_artwork', true)->assertJsonMissing(['artwork_path']);

        $path = $template->fresh()->artwork_path;
        $this->assertMatchesRegularExpression("~^promo/assets/{$template->ulid}/[A-Za-z0-9]{40}\.jpg$~", $path);
        $bytes = Storage::disk('local')->get($path);
        $this->assertSame([2160, 1080, IMAGETYPE_JPEG], array_slice(getimagesizefromstring($bytes), 0, 3));
        $this->assertStringNotContainsString('HIDDEN-PAYLOAD', $bytes);
        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertNotSame(200, $this->get("/storage/{$path}")->status());

        $response = $this->actingAs($this->admin)->get("{$url}/artwork")->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->actingAs($this->memberOf($this->publicSupplier()))->getJson("{$url}/artwork")->assertForbidden();

        $upload = fn (string $file, UploadedFile $image) => $this->actingAs($this->admin)->post("{$url}/{$file}", ['image' => $image], ['Accept' => 'application/json']);
        $upload('artwork', UploadedFile::fake()->image('new.jpg', 40, 40))->assertOk();
        Storage::disk('local')->assertMissing($path);
        $upload('preview-image', UploadedFile::fake()->image('tall.webp', 1200, 1600))->assertOk()->assertJsonPath('data.has_custom_preview', true);
        $this->assertSame([1080, 1440], array_slice(getimagesizefromstring(Storage::disk('local')->get($template->fresh()->preview_path)), 0, 2));

        $log = AuditLog::where('action', 'promo.template.artwork_uploaded')->latest('id')->first();
        $this->assertEquals(['before' => ['has_artwork' => true], 'after' => ['has_artwork' => true]], $log->changes);
        $this->audit('promo.template.preview_uploaded');

        foreach (['artwork', 'preview-image'] as $file) {
            $this->actingAs($this->admin)->deleteJson("{$url}/{$file}")->assertOk();
            $this->actingAs($this->admin)->deleteJson("{$url}/{$file}")->assertOk();
        }
        $this->audit('promo.template.artwork_removed');
        $this->audit('promo.template.preview_removed');
        $this->assertSame([], Storage::disk('local')->allFiles('promo'));
    }

    public function test_files_that_are_not_a_fitting_picture_are_refused(): void
    {
        $url = self::URL.'/templates/'.$this->template()->ulid.'/artwork';
        $broken = UploadedFile::fake()->image('broken.png', 50, 50);
        file_put_contents($broken->getRealPath(), substr($broken->getContent(), 0, 40));
        // A header that claims 7000 x 10 px; it must be refused without decoding.
        $wide = UploadedFile::fake()->image('wide.png', 7000, 10);
        $files = [UploadedFile::fake()->createWithContent('page.jpg', '<?php echo 1;'), UploadedFile::fake()->image('a.gif', 10, 10), UploadedFile::fake()->image('big.jpg', 10, 10)->size(8193), $wide, $broken];
        foreach ($files as $file) {
            $this->actingAs($this->admin)->post($url, ['image' => $file], ['Accept' => 'application/json'])
                ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['image']]]);
        }
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame(0, AuditLog::count());
    }

    public function test_unsaved_settings_are_drawn_and_nothing_is_saved(): void
    {
        $settings = ['composition' => 'booking_notice', 'look' => self::LOOK, 'copy' => ['headline' => 'Now booking'], 'ratio' => 'landscape'];
        $this->actingAs($this->admin)->postJson(self::URL.'/preview', [...$settings, 'ratio' => 'round'])->assertUnprocessable();

        $response = $this->actingAs($this->admin)->postJson(self::URL.'/preview', $settings)->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertSame(540, getimagesizefromstring($response->getContent())[0]);
        $this->assertSame(0, PromoTemplate::count());
    }

    public function test_usage_counts_are_the_recorded_events_of_the_period(): void
    {
        $this->travelTo(Carbon::parse('2026-12-23 09:00', LocalDate::TIMEZONE));
        [$used, $unused] = [$this->template(), $this->template()];
        [$a, $b] = [Supplier::factory()->create(), Supplier::factory()->create()];
        $record = fn (Supplier $supplier, PromoEventType $type, string $manila) => (new PromoTemplateEvent)->forceFill([
            'promo_template_id' => $used->id, 'supplier_id' => $supplier->id, 'type' => $type, 'created_at' => Carbon::parse($manila, LocalDate::TIMEZONE)->utc(),
        ])->save();
        $record($a, PromoEventType::View, '2026-12-23 08:00');
        $record($a, PromoEventType::View, '2026-11-24 00:00'); // first minute of the 30 days
        $record($b, PromoEventType::Export, '2026-11-23 23:59'); // one minute too early
        $record($b, PromoEventType::Upgrade, '2026-01-01 10:00');
        $used->designs()->make(['name' => 'Mine', 'ratio' => 'square', 'content' => []])->forceFill(['supplier_id' => $a->id])->save();

        $usage = fn (string $query) => collect($this->actingAs($this->admin)->getJson(self::URL."/templates{$query}")->assertOk()->json('data'))->keyBy('id');
        $none = ['view' => 0, 'select' => 0, 'upgrade' => 0, 'create' => 0, 'export' => 0, 'businesses' => 0];
        $this->assertSame([...$none, 'view' => 2, 'businesses' => 1], $usage('')[$used->ulid]['usage']);
        $this->assertSame([...$none, 'view' => 2, 'export' => 1, 'businesses' => 2], $usage('?days=90')[$used->ulid]['usage']);
        $all = $usage('?days=all');
        $this->assertSame([...$none, 'view' => 2, 'upgrade' => 1, 'export' => 1, 'businesses' => 2], $all[$used->ulid]['usage']);
        $this->assertSame($none, $all[$unused->ulid]['usage']);
        $this->assertSame(1, $all[$used->ulid]['designs_count']);
        $this->actingAs($this->admin)->getJson(self::URL.'/templates?days=7')->assertUnprocessable();
    }

    public function test_collections_are_managed_and_deleted_only_when_empty(): void
    {
        $id = $this->actingAs($this->admin)->postJson(self::URL.'/collections', ['name' => 'Christmas season'])->assertCreated()
            ->assertJsonPath('data.slug', 'christmas-season')->assertJsonPath('data.is_active', true)->json('data.id');
        $url = self::URL."/collections/{$id}";
        $this->actingAs($this->admin)->patchJson($url, ['name' => 'Christmas', 'is_active' => false])->assertOk()->assertJsonPath('data.slug', 'christmas-season');
        $this->assertEquals(['before' => ['name' => 'Christmas season', 'is_active' => true], 'after' => ['name' => 'Christmas', 'is_active' => false]], $this->audit('promo.collection.updated')->changes);

        $template = $this->template(['promo_collection_id' => PromoCollection::sole()->id]);
        $this->actingAs($this->admin)->deleteJson($url)->assertConflict()->assertJsonPath('error.code', 'COLLECTION_IN_USE');
        $this->actingAs($this->admin)->patchJson(self::URL."/templates/{$template->ulid}", ['collection' => null])->assertOk()->assertJsonPath('data.collection', null);
        $this->actingAs($this->admin)->deleteJson($url)->assertNoContent();
        $this->assertSame(0, PromoCollection::count());
        $this->audit('promo.collection.deleted');
    }

    public function test_options_list_what_the_forms_offer(): void
    {
        $data = $this->actingAs($this->admin)->getJson(self::URL.'/options')->assertOk()->json('data');
        $this->assertContains(['key' => 'booking_notice', 'label' => 'Booking Notice', 'fields' => ['headline', 'subline', 'cta'], 'photos' => 1], $data['compositions']);
        $this->assertContains(['key' => 'DMSerifDisplay-Italic', 'label' => 'Serif Italic'], $data['fonts']);
        $this->assertSame(['paper', 'ink', 'muted', 'accent', 'soft'], $data['colors']);
        $this->assertContains('photography', array_column($data['categories'], 'slug'));
    }
}
