<?php

namespace Tests\Feature\Api;

use App\Enums\PromoTemplateStatus;
use App\Enums\SubscriptionStatus;
use App\Enums\SupplierStatus;
use App\Models\PlatformSetting;
use App\Models\PromoDesign;
use App\Models\PromoTemplate;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPackage;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use App\Services\Promo\PromoContentBuilder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Promo Studio (WP-2.15): who may use which template, saved designs, exports, real content and recorded use. */
class PromoStudioApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private const LOOK = ['paper' => '#FFFFFF', 'ink' => '#20231D', 'muted' => '#5B6057', 'accent' => '#0057FF', 'soft' => '#E8EEFF', 'font' => 'DMSerifDisplay-Regular'];

    private Supplier $supplier;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->supplier = $this->publicSupplier(attributes: ['name' => 'Sulyap Studio', 'public_phone' => '0917 555 0123']);
        $this->owner = $this->memberOf($this->supplier);
        $this->owner->assignRole('supplier');
        $this->actingAs($this->owner);
    }

    private function template(string $tier = 'free', array $attributes = []): PromoTemplate
    {
        $template = new PromoTemplate;
        $template->forceFill([
            'name' => ucfirst($tier).' design', 'description' => 'A test design.', 'tier' => $tier, 'purpose' => 'introduction',
            'composition' => 'intro_card', 'look' => self::LOOK, 'copy' => ['headline' => 'Hello from {name}', 'subline' => '{category} in {location}'],
            'ratios' => ['square', 'landscape'], 'formats' => ['png', 'jpg'], 'status' => PromoTemplateStatus::Published, ...$attributes,
        ])->save();

        return $template;
    }

    private function subscribe(array $state = []): SupplierSubscription
    {
        $plan = SubscriptionPlan::firstOrCreate(['code' => 'test-paid'], ['name' => 'Test paid plan', 'price_monthly' => 199, 'is_public' => false]);
        foreach (SubscriptionCatalogueSeeder::FREE_LIMITS as $key => $value) {
            $plan->limits()->firstOrCreate(['subscription_feature_id' => SubscriptionFeature::where('feature_key', $key)->value('id')],
                ['value' => $key === 'promo.premium_templates' ? 'true' : $value]);
        }
        $subscription = new SupplierSubscription;
        $subscription->forceFill([
            'supplier_id' => $this->supplier->id, 'subscription_plan_id' => $plan->id, 'status' => SubscriptionStatus::Active, 'price_amount' => 199, 'started_at' => now()->subMonth(),
            'current_period_start' => now()->subMonth(), 'current_period_end' => now()->addMonth(), ...$state,
        ])->save();
        app(EntitlementService::class)->flush();

        return $subscription;
    }

    private function url(string $path = '', ?Supplier $supplier = null): string
    {
        return '/api/v1/supplier/businesses/'.($supplier ?? $this->supplier)->ulid.'/promo'.$path;
    }

    private function body(array $content = [], array $rest = []): array
    {
        return ['ratio' => 'landscape', 'content' => ['headline' => 'Garden weddings', ...$content], ...$rest];
    }

    private function save(PromoTemplate $template, array $content = []): TestResponse
    {
        return $this->postJson($this->url('/designs'), $this->body($content, ['template' => $template->ulid]));
    }

    private function design(PromoTemplate $template): PromoDesign
    {
        $design = new PromoDesign(['name' => 'Saved', 'ratio' => 'landscape', 'content' => ['headline' => 'Saved headline', 'photos' => []]]);
        $design->supplier()->associate($this->supplier);
        $design->template()->associate($template);
        $design->save();

        return $design;
    }

    private function assertSize(int $width, int $height, TestResponse $response): void
    {
        $this->assertSame([$width, $height], array_slice(getimagesizefromstring($response->getContent()), 0, 2));
    }

    public function test_free_supplier_saves_and_exports_a_free_template(): void
    {
        $template = $this->template();
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.access.premium', false)->assertJsonPath('data.access.checkout_url', null);

        $id = $this->save($template)->assertCreated()->assertJsonPath('data.locked', false)->json('data.id');
        $this->patchJson($this->url("/designs/{$id}"), $this->body(['headline' => 'Beach weddings'], ['name' => 'Beach']))->assertOk()->assertJsonPath('data.content.headline', 'Beach weddings');

        $png = $this->postJson($this->url("/designs/{$id}/export"), ['format' => 'png'])->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertSize(1200, 630, $png);
        $this->postJson($this->url("/designs/{$id}/export"), ['format' => 'gif'])->assertUnprocessable();
        $this->deleteJson($this->url("/designs/{$id}"))->assertNoContent();
        $this->getJson($this->url("/designs/{$id}"))->assertNotFound();
    }

    public function test_free_supplier_only_gets_a_small_watermarked_preview_of_a_premium_template(): void
    {
        $premium = $this->template('premium');
        $this->getJson($this->url("/templates/{$premium->ulid}"))->assertOk()->assertJsonPath('data.allowed', false)->assertJsonPath('data.tier', 'premium');
        $marked = $this->postJson($this->url("/templates/{$premium->ulid}/preview"), $this->body())->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertSize(720, 378, $marked);

        $this->save($premium)->assertForbidden()->assertJsonPath('error.code', 'PREMIUM_REQUIRED');
        $this->assertSame(0, PromoDesign::count());

        // The same request with access has no watermark.
        $this->subscribe();
        $clean = $this->postJson($this->url("/templates/{$premium->ulid}/preview"), $this->body())->assertOk();
        $this->assertNotSame($marked->getContent(), $clean->getContent());
    }

    public function test_premium_supplier_uses_free_and_premium_templates(): void
    {
        $this->subscribe();
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.access.premium', true)->assertJsonPath('data.access.plan.code', 'test-paid');
        $this->save($this->template())->assertCreated();
        $id = $this->save($this->template('premium'))->assertCreated()->json('data.id');
        $this->postJson($this->url("/designs/{$id}/export"), ['format' => 'jpg'])->assertOk()->assertHeader('Content-Type', 'image/jpeg');
    }

    public function test_access_follows_the_subscription(): void
    {
        $over = ['current_period_end' => now()->subMinute()];
        $cases = [
            'running' => [true, []],
            'cancelled, paid period still running' => [true, ['cancel_at_period_end' => true]],
            'period over, in grace' => [true, $over],
            'waiting for payment' => [false, ['status' => SubscriptionStatus::PendingPayment]],
            'grace over' => [false, ['status' => SubscriptionStatus::PastDue, 'current_period_end' => now()->subDays(8), 'grace_ends_at' => now()->subDay()]],
            'cancelled, paid period over' => [false, [...$over, 'cancel_at_period_end' => true]],
        ];
        foreach ($cases as $case => [$expected, $state]) {
            SupplierSubscription::query()->delete();
            $this->subscribe($state);
            $this->artisan('subscriptions:advance')->assertSuccessful();
            app(EntitlementService::class)->flush();
            $this->assertSame($expected, app(EntitlementService::class)->allows($this->supplier, 'promo.premium_templates'), $case);
        }
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.access.premium', false)->assertJsonPath('data.access.plan.code', 'free')
            ->assertJsonPath('data.access.ended_at', fn ($value) => $value !== null);
    }

    public function test_saved_premium_design_is_kept_but_locked_when_the_subscription_ends(): void
    {
        $subscription = $this->subscribe();
        $premium = $this->template('premium');
        $id = $this->save($premium)->assertCreated()->json('data.id');

        $subscription->forceFill(['current_period_end' => now()->subMinute(), 'cancel_at_period_end' => true])->save();
        $this->artisan('subscriptions:advance')->assertSuccessful();
        app(EntitlementService::class)->flush();

        $this->getJson($this->url('/designs'))->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.locked', true)->assertJsonPath('data.0.content.headline', 'Garden weddings');
        $this->assertSize(720, 378, $this->get($this->url("/designs/{$id}/preview"))->assertOk());
        $this->postJson($this->url("/designs/{$id}/export"), ['format' => 'png'])->assertForbidden()->assertJsonPath('error.code', 'PREMIUM_REQUIRED');
        $this->patchJson($this->url("/designs/{$id}"), $this->body())->assertForbidden();
        $this->assertDatabaseMissing('promo_template_events', ['type' => 'export']);

        $this->subscribe();
        $this->postJson($this->url("/designs/{$id}/export"), ['format' => 'jpg'])->assertOk();
    }

    public function test_free_template_moved_to_premium_locks_existing_designs(): void
    {
        $template = $this->template();
        $design = $this->design($template);
        $template->update(['tier' => 'premium']);

        $this->postJson($this->url("/designs/{$design->ulid}/export"), ['format' => 'png'])->assertForbidden();
    }

    public function test_other_businesses_guests_and_customers_are_refused(): void
    {
        $template = $this->template();
        $design = $this->design($template);
        $rival = $this->publicSupplier();
        $rivalOwner = $this->memberOf($rival);
        $rivalOwner->assignRole('supplier');

        $this->actingAs($rivalOwner);
        foreach (['', '/templates', "/templates/{$template->ulid}", '/designs', "/designs/{$design->ulid}", "/designs/{$design->ulid}/preview"] as $path) {
            $this->getJson($this->url($path))->assertNotFound();
        }
        $this->postJson($this->url("/designs/{$design->ulid}/export"), ['format' => 'png'])->assertNotFound();
        $this->postJson($this->url("/templates/{$template->ulid}/preview"), $this->body())->assertNotFound();
        // Their own business does not open someone else's design either.
        $this->getJson($this->url("/designs/{$design->ulid}", $rival))->assertNotFound();
        $this->postJson($this->url("/designs/{$design->ulid}/export", $rival), ['format' => 'png'])->assertNotFound();

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $this->actingAs($customer)->getJson($this->url())->assertForbidden();
        $this->get("/promo/templates/{$template->ulid}/sample")->assertNotFound();

        $this->app['auth']->forgetGuards();
        $this->getJson($this->url())->assertUnauthorized();
        $this->get("/promo/templates/{$template->ulid}/sample")->assertRedirect();
    }

    public function test_suspended_business_cannot_save_or_export(): void
    {
        $template = $this->template();
        $design = $this->design($template);
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();

        $this->save($template)->assertConflict()->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->postJson($this->url("/designs/{$design->ulid}/export"), ['format' => 'png'])->assertConflict();
    }

    public function test_library_lists_live_templates_without_their_internals(): void
    {
        $live = $this->template();
        $draft = $this->template(attributes: ['status' => PromoTemplateStatus::Draft, 'artwork_path' => 'promo/assets/x/secret.jpg']);
        $this->template(attributes: ['available_until' => now()->subDays(3)]);

        $response = $this->getJson($this->url('/templates'))->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $live->ulid);
        foreach (['look', 'composition', 'artwork', 'promo/assets', 'seed_key'] as $internal) {
            $this->assertStringNotContainsString("\"{$internal}", $response->getContent());
        }
        $this->getJson($this->url("/templates/{$draft->ulid}"))->assertNotFound();
        $this->save($draft)->assertNotFound();
        $this->get("/promo/templates/{$draft->ulid}/sample")->assertNotFound();

        $sample = $this->get($response->json('data.0.preview_url'))->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertStringContainsString('private', (string) $sample->headers->get('Cache-Control'));
        $this->assertSize(540, 540, $sample);
        $this->assertCount(1, Storage::disk('local')->allFiles('promo/samples'));
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_a_yearly_season_may_run_over_new_year(): void
    {
        $template = $this->template(attributes: ['available_from' => '2026-10-01', 'available_until' => '2027-01-06', 'repeats_yearly' => true]);
        // Manila dates: 16:30 UTC on 6 January is already the 7th there.
        foreach (['2028-12-24 04:00' => true, '2029-01-06 04:00' => true, '2029-01-06 16:30' => false, '2028-06-01 04:00' => false, '2028-09-30 16:30' => true] as $time => $live) {
            $this->travelTo(Carbon::parse($time, 'UTC'));
            $this->assertSame($live, $template->isLive(), $time);
        }
    }

    public function test_an_unpublished_template_keeps_its_saved_designs_working(): void
    {
        $template = $this->template();
        $design = $this->design($template);
        $template->forceFill(['status' => PromoTemplateStatus::Draft])->save();

        $this->save($template)->assertNotFound();
        $this->postJson($this->url("/templates/{$template->ulid}/preview"), $this->body())->assertOk();
        $this->get("/promo/templates/{$template->ulid}/sample")->assertOk();
        $this->postJson($this->url("/designs/{$design->ulid}/export"), ['format' => 'jpg'])->assertOk();
    }

    public function test_content_starts_from_the_suppliers_real_details(): void
    {
        $photo = $this->publicPhoto($this->supplier);
        (new SupplierPackage)->forceFill([
            'supplier_id' => $this->supplier->id, 'name' => 'Full-day wedding', 'price_type' => 'starting_at', 'price_from' => '25000.00',
            'inclusions' => ['Two photographers', 'Online gallery'], 'is_active' => true, 'sort_order' => 0,
        ])->save();
        $package = $this->template(attributes: ['purpose' => 'package', 'composition' => 'package_list']);

        $this->getJson($this->url("/templates/{$package->ulid}"))->assertOk()
            ->assertJsonPath('data.defaults.headline', 'Full-day wedding')
            ->assertJsonPath('data.defaults.price', 'From ₱25,000')
            ->assertJsonPath('data.defaults.details', ['Two photographers', 'Online gallery'])
            ->assertJsonPath('data.defaults.photos', [$photo->ulid]);

        // No place on the profile: the line that needs it is left out, not printed with a gap.
        $this->getJson($this->url('/templates/'.$this->template()->ulid))->assertOk()
            ->assertJsonPath('data.defaults.headline', 'Hello from Sulyap Studio')->assertJsonPath('data.defaults.subline', null);
    }

    public function test_only_the_suppliers_own_public_photos_can_be_used(): void
    {
        $template = $this->template();
        $hidden = $this->publicPhoto($this->supplier, ['visibility' => 'hidden']);
        $removed = $this->publicPhoto($this->supplier, ['moderation_status' => 'removed']);
        $foreign = $this->publicPhoto($this->publicSupplier());
        foreach ([$hidden, $removed, $foreign] as $photo) {
            $this->save($template, ['photos' => [$photo->ulid]])->assertUnprocessable();
        }

        // A photo hidden after saving is no longer drawn.
        $photo = $this->publicPhoto($this->supplier);
        $image = imagecreatetruecolor(80, 60);
        ob_start();
        imagejpeg($image);
        Storage::disk('public')->put($photo->mediaAsset->variants['large']['path'], (string) ob_get_clean());
        $this->save($template, ['photos' => [$photo->ulid]])->assertCreated();
        $builder = app(PromoContentBuilder::class);
        $this->assertCount(1, $builder->build($this->supplier, $template, ['photos' => [$photo->ulid]])->photos);
        $photo->update(['visibility' => 'hidden']);
        $this->assertSame([], $builder->build($this->supplier, $template, ['photos' => [$photo->ulid]])->photos);
    }

    public function test_content_is_validated(): void
    {
        $template = $this->template();
        $this->save($template, ['headline' => str_repeat('a', 71)])->assertUnprocessable();
        $this->save($template, ['accent' => 'red'])->assertUnprocessable();
        $this->save($template, ['palette' => 'rainbow'])->assertUnprocessable();
        $this->save($template, ['mirrored' => 'sideways'])->assertUnprocessable();
        $this->save($template, ['details' => array_fill(0, 7, 'x')])->assertUnprocessable();
        $this->postJson($this->url('/designs'), ['template' => $template->ulid, 'ratio' => 'portrait', 'content' => ['headline' => 'x']])->assertUnprocessable();
        $this->assertArrayNotHasKey('evil', $this->save($template, ['evil' => 'x'])->assertCreated()->json('data.content'));
    }

    public function test_colours_arrangement_and_photo_tone_are_saved_and_drawn(): void
    {
        $template = $this->template();
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.palettes.0.key', 'ivory')->assertJsonCount(3, 'data.palettes.0.colors');
        $this->getJson($this->url("/templates/{$template->ulid}"))->assertOk()
            ->assertJsonPath('data.editable.mirrors', $template->composition->mirrors())->assertJsonPath('data.defaults.palette', null)->assertJsonPath('data.defaults.mirrored', false);

        $choices = ['palette' => 'noir', 'mirrored' => true, 'mono' => true];
        $saved = $this->save($template, $choices)->assertCreated()->json('data.content');
        $this->assertSame($choices, array_intersect_key($saved, $choices));

        $photo = $this->publicPhoto($this->supplier);
        $image = imagecreatetruecolor(80, 60);
        imagefill($image, 0, 0, 0xCC2200);
        ob_start();
        imagejpeg($image);
        Storage::disk('public')->put($photo->mediaAsset->variants['large']['path'], (string) ob_get_clean());
        $photos = ['photos' => [$photo->ulid]];
        $plain = $this->postJson($this->url("/templates/{$template->ulid}/preview"), $this->body($photos))->assertOk()->getContent();
        foreach ($choices as $key => $value) {
            $this->assertNotSame($plain, $this->postJson($this->url("/templates/{$template->ulid}/preview"), $this->body([...$photos, $key => $value]))->assertOk()->getContent(), $key);
        }
    }

    public function test_an_unpublished_profile_gets_no_public_address_on_the_design(): void
    {
        $draft = $this->publicSupplier(published: false);
        $builder = app(PromoContentBuilder::class);

        $this->assertNull($builder->build($draft, $this->template(), [])->url);
        $this->assertStringEndsWith("/suppliers/{$this->supplier->slug}", $builder->build($this->supplier, $this->template(), [])->url);
        $this->assertSame([], $builder->build($this->supplier, $this->template(), ['show_contact' => false])->contacts);
    }

    public function test_use_is_recorded_only_when_it_happened(): void
    {
        $template = $this->template();
        foreach (['view', 'select', 'upgrade'] as $type) {
            $this->postJson($this->url("/templates/{$template->ulid}/events"), ['type' => $type])->assertNoContent();
        }
        // The browser cannot claim a design or an export.
        foreach (['create', 'export', 'other'] as $type) {
            $this->postJson($this->url("/templates/{$template->ulid}/events"), ['type' => $type])->assertUnprocessable();
        }
        $id = $this->save($template)->json('data.id');
        $this->postJson($this->url("/designs/{$id}/export"), ['format' => 'jpg'])->assertOk();

        $this->assertEquals(['create' => 1, 'export' => 1, 'select' => 1, 'upgrade' => 1, 'view' => 1],
            DB::table('promo_template_events')->where('supplier_id', $this->supplier->id)->groupBy('type')->orderBy('type')->selectRaw('type, COUNT(*) AS n')->pluck('n', 'type')->all());
    }

    public function test_a_new_plan_gives_access_and_leads_back_to_the_wanted_template(): void
    {
        $this->subscribe()->delete(); // only makes the plan
        $plan = SubscriptionPlan::where('code', 'test-paid')->sole();
        $premium = $this->template('premium');
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.access.checkout_url', null);
        $plan->update(['is_public' => true]);
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.access.checkout_url', null); // no payment instructions yet
        PlatformSetting::query()->updateOrCreate(['setting_key' => 'payment_instructions'], ['value' => 'Test only', 'value_type' => 'string']);
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.access.checkout_url', "/supplier/plan?business={$this->supplier->ulid}");
        $this->postJson($this->url("/templates/{$premium->ulid}/events"), ['type' => 'upgrade'])->assertNoContent();

        $billing = app(SubscriptionService::class);
        $owner = $this->supplier->members()->firstOrFail();
        $pay = fn (string $key) => $billing->confirm($billing->checkout($this->supplier, $owner, [
            'plan_code' => 'test-paid', 'billing_interval' => 'monthly', 'method' => 'gcash_manual', 'payer_reference' => $key, 'idempotency_key' => str_repeat($key, 4),
        ])[0], User::factory()->create());
        $pay('first-payment');

        $this->getJson($this->url("/templates/{$premium->ulid}"))->assertOk()->assertJsonPath('data.allowed', true);
        $ready = $owner->notifications()->get()->where('data.type', 'promo_premium_ready');
        $this->assertCount(1, $ready);
        $link = $ready->first()->data['link'];
        $this->assertStringContainsString("template={$premium->ulid}", $link);
        $this->assertStringContainsString("/supplier/{$this->supplier->slug}/promo?", (string) $this->get($link)->assertRedirect()->headers->get('Location'));

        // A renewal is no reason for another notice.
        $pay('second-payment');
        $this->assertCount(1, $owner->notifications()->get()->where('data.type', 'promo_premium_ready'));
    }

    public function test_starting_content_never_invents_inclusions_and_always_fits(): void
    {
        $list = ['composition' => 'package_list', 'purpose' => 'package', 'copy' => ['headline' => 'All for {name}', 'details' => ['Dessert table']]];
        $template = $this->template(attributes: $list);
        $this->getJson($this->url("/templates/{$template->ulid}"))->assertOk()->assertJsonPath('data.defaults.details', []);

        $this->supplier->packages()->forceCreate(['supplier_id' => $this->supplier->id, 'name' => 'Basic', 'price_type' => 'fixed', 'price_from' => 15000, 'inclusions' => [], 'is_active' => true]);
        $this->getJson($this->url("/templates/{$template->ulid}"))->assertOk()
            ->assertJsonPath('data.defaults.headline', 'Basic')->assertJsonPath('data.defaults.details', []);

        $this->supplier->update(['name' => str_repeat('Long name ', 7)]);
        $hello = $this->template();
        $defaults = $this->getJson($this->url("/templates/{$hello->ulid}"))->assertOk()->assertJsonPath('data.defaults.headline', null)->json('data.defaults');
        $this->postJson($this->url("/templates/{$hello->ulid}/preview"), ['ratio' => 'square', 'content' => $defaults])->assertOk();
    }

    public function test_a_category_with_promo_templates_cannot_be_deleted(): void
    {
        $category = SupplierCategory::query()->firstOrFail();
        $this->template()->categories()->attach($category);
        $this->expectException(QueryException::class);
        $category->delete();
    }
}
