<?php

namespace Tests\Feature\Api;

use App\Enums\ContentLayout;
use App\Enums\ContentType;
use App\Enums\PromoRatio;
use App\Enums\VerificationStatus;
use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\ContentTemplate;
use App\Models\GeneratedContent;
use App\Models\Location;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierService;
use App\Models\User;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\ContentTemplateSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-9.19: posts made from recorded data, with their figures checked against the rows in the database. */
class ContentStudioApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private const API = '/api/v1/admin/content';

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        // 20 January 2027, noon in Manila.
        $this->travelTo(Carbon::parse('2027-01-20 04:00:00', 'UTC'));
        $this->seed([RoleSeeder::class, ConsentTextSeeder::class, ContentTemplateSeeder::class]);
        Storage::fake('local');
        Storage::fake('public');
        $this->admin = User::factory()->create(['name' => 'Ana Admin']);
        $this->admin->assignRole('admin');
        $this->withHeader('Origin', config('app.url'));
        $this->actingAs($this->admin);
    }

    /** The API guard remembers its user within one test. */
    private function as(User $user): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this->actingAs($user->fresh());
    }

    /** @return list<Supplier> published 60 days ago and shown with their owner's agreement */
    private function agreed(int $count, array $attributes = []): array
    {
        return array_map(function () use ($attributes): Supplier {
            $supplier = $this->publicSupplier(true, ['published_at' => now()->subDays(80), 'promo_consent_at' => now(), ...$attributes]);
            $supplier->forceFill(['base_location_id' => Location::query()->where('slug', 'kabankalan-city')->value('id')])->save();

            return $supplier->fresh();
        }, range(1, $count));
    }

    private function views(Supplier $supplier, string $date, int $views, int $featured = 0): void
    {
        DB::table('supplier_daily_stats')->insert(['supplier_id' => $supplier->id, 'stat_date' => $date, 'profile_views' => $views, 'featured_views' => $featured, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function inquiry(Supplier $supplier, array $attributes = []): void
    {
        $consent = ConsentText::query()->where('consent_key', 'inquiry.share_with_supplier')->firstOrFail();
        (new SupplierInquiry)->forceFill($attributes + ['supplier_id' => $supplier->id, 'contact_name' => 'SECRET NAME', 'message' => 'SECRET MESSAGE', 'consent_text_id' => $consent->id, 'consent_given_at' => now()])->save();
    }

    /** A public photo with a real file behind it. */
    private function photo(Supplier $supplier, array $item = []): PortfolioItem
    {
        $photo = $this->publicPhoto($supplier, $item);
        $image = imagecreatetruecolor(800, 600);
        imagefill($image, 0, 0, imagecolorallocate($image, 200, 120, 60));
        ob_start();
        imagewebp($image);
        $bytes = (string) ob_get_clean();
        foreach ($photo->mediaAsset->variants as $variant) {
            Storage::disk('public')->put($variant['path'], $bytes);
        }

        return $photo;
    }

    private function template(string $layout): string
    {
        return ContentTemplate::query()->where('layout', $layout)->orderBy('id')->firstOrFail()->ulid;
    }

    private function data(string $type, array $filters = []): TestResponse
    {
        return $this->postJson(self::API.'/data', ['type' => $type, 'filters' => $filters]);
    }

    private function make(string $type, string $layout, array $filters = [], string $ratio = 'square'): array
    {
        return $this->postJson(self::API.'/posts', ['type' => $type, 'filters' => $filters, 'template' => $this->template($layout), 'ratio' => $ratio])->assertCreated()->json('data');
    }

    private function step(array $post, string $action, array $body = []): TestResponse
    {
        return $this->postJson(self::API."/posts/{$post['id']}/{$action}", $body + ['version' => GeneratedContent::query()->where('ulid', $post['id'])->value('version')]);
    }

    private function slugs(TestResponse $answer): array
    {
        return array_column($answer->assertOk()->json('data.facts.entries'), 'slug');
    }

    public function test_profile_views_are_summed_from_the_daily_counts_without_paid_visits(): void
    {
        [$a, $b, $c, $d, $e] = $this->agreed(5);
        $this->views($a, '2027-01-20', 12);
        $this->views($a, '2027-01-14', 5);
        $this->views($a, '2027-01-13', 500); // the day before the last 7 days
        $this->views($b, '2027-01-19', 40, 35); // 5 without the Featured place
        $this->views($c, '2027-01-18', 9);
        $this->views($d, '2027-01-18', 9);
        $d->forceFill(['published_at' => now()->subDays(90)])->save(); // equal to c, published first
        // Neither of these may appear, however many views they have.
        [$private] = $this->agreed(1, ['promo_consent_at' => null]);
        [$suspended] = $this->agreed(1, ['status' => 'suspended']);
        [$excluded] = $this->agreed(1, ['rankings_excluded_at' => now()]);
        foreach ([$private, $suspended, $excluded] as $hidden) {
            $this->views($hidden, '2027-01-19', 900);
        }

        $answer = $this->data('top_suppliers', ['period' => '7d', 'metric' => 'profile_views']);
        $this->assertSame([$a->slug, $d->slug, $c->slug, $b->slug], $this->slugs($answer));
        $method = $answer->json('data.methodology');
        $this->assertSame([17, 9, 9, 5], array_column($method['record'], 'value'));
        foreach ([$a, $d, $c, $b] as $i => $supplier) {
            $this->assertSame((int) DB::table('supplier_daily_stats')->where('supplier_id', $supplier->id)->whereBetween('stat_date', ['2027-01-14', '2027-01-20'])->sum(DB::raw('profile_views - featured_views')), $method['record'][$i]['value']);
        }
        $this->assertSame(5, $method['compared']);
        $this->assertSame(['from' => '2027-01-14', 'to' => '2027-01-20', 'label' => '14–20 January 2027'], $method['period']);
        foreach (['metric', 'source', 'calculation', 'rules', 'tie_break', 'generated_at'] as $key) {
            $this->assertNotEmpty($method[$key], $key);
        }
        $this->assertStringContainsString('Not a rating', $answer->json('data.facts.basis'));
    }

    public function test_inquiries_count_each_person_once_and_leave_out_spam_and_the_own_team(): void
    {
        [$a, $b, $c, $d, $e] = $this->agreed(5);
        $member = $this->memberOf($a);
        foreach (range(1, 5) as $i) {
            $this->inquiry($a, ['contact_email' => "a{$i}@example.test"]);
        }
        $this->inquiry($a, ['contact_email' => 'A1@example.test']); // same person
        $this->inquiry($a, ['contact_email' => 'x@example.test', 'contact_mobile' => '+639171234567']);
        $this->inquiry($a, ['contact_email' => 'y@example.test', 'contact_mobile' => '0917 123 4567']); // same number
        $this->inquiry($a, ['customer_user_id' => $member->id]);
        $this->inquiry($a, ['contact_email' => 'spam@example.test', 'is_spam_flagged' => true]);
        foreach (range(1, 8) as $i) {
            $this->inquiry($b, ['ip_hash' => str_repeat('b', 64)]); // one guest connection
        }
        foreach (['c1', 'c2', 'c3', 'c4'] as $who) {
            $this->inquiry($c, ['contact_email' => "{$who}@example.test"]);
        }

        $answer = $this->data('most_inquired_suppliers', ['period' => 'month']);
        $this->assertSame([$a->slug, $c->slug, $b->slug], $this->slugs($answer));
        $this->assertSame([6, 4, 1], array_column($answer->json('data.methodology.record'), 'value'));
        $this->assertStringNotContainsString('SECRET', $answer->content());
        $this->assertStringNotContainsString('example.test', $answer->content());
    }

    public function test_town_service_and_dates_change_the_list(): void
    {
        $here = $this->agreed(5);
        $elsewhere = new Location;
        $elsewhere->forceFill(['name' => 'Bacolod City', 'slug' => 'bacolod-city', 'type' => 'city', 'is_active' => true, 'psgc_code' => '9930000000'])->save();
        $there = $this->agreed(5);
        foreach ($there as $supplier) {
            $supplier->serviceAreas()->sync([$elsewhere->id]);
            $this->views($supplier, '2027-01-19', 50);
        }
        foreach ($here as $i => $supplier) {
            $this->views($supplier, '2027-01-19', 10 + $i);
            $this->views($supplier, '2026-12-05', 100 - $i);
        }
        $slugs = array_map(fn (Supplier $supplier) => $supplier->slug, $here);

        $this->assertSame(array_reverse($slugs), $this->slugs($this->data('top_suppliers', ['period' => '30d', 'location' => 'kabankalan-city'])));
        $this->assertSame($slugs, $this->slugs($this->data('top_suppliers', ['period' => 'custom', 'from' => '2026-12-01', 'to' => '2026-12-31', 'location' => 'kabankalan-city'])));
        $this->assertCount(3, $this->slugs($this->data('top_suppliers', ['location' => 'bacolod-city', 'size' => 3])));
        $this->data('top_suppliers', ['category' => 'catering'])->assertStatus(422)->assertJsonPath('error.code', 'CONTENT_NOT_ENOUGH_DATA');
        // Left out by hand: the next one moves up and the reason is on record.
        $answer = $this->data('top_suppliers', ['location' => 'kabankalan-city', 'left_out' => [['supplier' => $there[0]->ulid, 'reason' => 'Asked us to wait']]]);
        $this->assertSame('Asked us to wait', $answer->assertOk()->json('data.methodology.left_out.0.reason'));
        // Dates the counts cannot answer.
        $this->data('top_suppliers', ['period' => 'custom', 'from' => '2027-01-10', 'to' => '2027-02-01'])->assertStatus(422);
        $this->data('popular_services', ['period' => 'custom', 'from' => '2026-08-01', 'to' => '2026-09-01'])->assertStatus(422);
        $this->data('most_viewed_suppliers', ['metric' => 'inquiries'])->assertStatus(422);
    }

    public function test_too_few_records_say_so_and_save_nothing(): void
    {
        $this->agreed(4);
        $this->data('top_suppliers')->assertStatus(422)->assertJsonPath('error.code', 'CONTENT_NOT_ENOUGH_DATA');
        $this->agreed(1);
        $this->data('top_suppliers')->assertStatus(422)->assertJsonPath('error.code', 'CONTENT_NOT_ENOUGH_DATA'); // enough businesses, no views
        $this->postJson(self::API.'/posts', ['type' => 'top_suppliers', 'filters' => [], 'template' => $this->template('editorial_ranking'), 'ratio' => 'square'])->assertStatus(422);
        $this->assertSame(0, GeneratedContent::query()->count());
    }

    public function test_statistics_equal_the_rows_and_small_customer_numbers_stay_hidden(): void
    {
        [$a, $b] = $this->agreed(2, ['promo_consent_at' => null]); // totals name nobody, so no agreement is needed
        $this->publicSupplier(false);
        foreach (['Full day', 'Half day'] as $name) {
            (new SupplierService)->forceFill(['supplier_id' => $a->id, 'supplier_category_id' => $a->categories()->value('supplier_categories.id'), 'name' => $name, 'is_active' => true])->save();
        }
        $a->forceFill(['verification_status' => VerificationStatus::Verified, 'verified_at' => now()->subDay()])->save();
        $this->inquiry($a, ['contact_email' => 'one@example.test']);

        $answer = $this->data('marketplace_statistics', ['period' => 'month'])->assertOk();
        $stats = collect($answer->json('data.facts.stats'))->pluck('value', 'key');
        $this->assertSame(Supplier::query()->publiclyEligible()->count(), $stats['suppliers']);
        $this->assertSame(SupplierService::query()->where('is_active', true)->whereIn('supplier_id', Supplier::query()->publiclyEligible()->select('suppliers.id'))->count(), $stats['services']);
        $this->assertSame(1, $stats['verified']);
        $this->assertSame(3, $stats['registrations']);
        $this->assertArrayNotHasKey('inquiries', $stats->all());
        $this->assertContains('Inquiries sent', array_column($answer->json('data.methodology.hidden'), 'label'));
        foreach ($answer->json('data.methodology.figures') as $figure) {
            $this->assertNotEmpty($figure['definition']);
            $this->assertNotEmpty($figure['source']);
            $this->assertNotEmpty($figure['period']);
            $this->assertNotEmpty($figure['updated_at']);
        }
    }

    public function test_a_spotlight_shows_public_details_only_of_a_business_that_agreed(): void
    {
        [$shown] = $this->agreed(1, ['tagline' => 'The best photographer in town', 'public_phone' => '09171234567', 'address_line' => 'SECRET STREET']);
        [$quiet] = $this->agreed(1, ['promo_consent_at' => null]);
        $photo = $this->photo($shown);
        $other = $this->photo($quiet);

        $this->getJson(self::API.'/suppliers?type=supplier_spotlight')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $shown->ulid);
        $this->data('supplier_spotlight', ['supplier' => $quiet->ulid])->assertStatus(422);
        $post = $this->make('supplier_spotlight', 'supplier_spotlight', ['supplier' => $shown->ulid]);
        $this->assertSame($shown->name, $post['facts']['supplier']['name']);
        $this->assertNull($post['facts']['supplier']['intro'], 'a claim in the profile text is not repeated');
        $this->assertSame($photo->ulid, $post['design']['photos'][0]['id']);
        $this->assertStringEndsWith("/suppliers/{$shown->slug}", $post['public_url']);
        $this->assertStringNotContainsString('SECRET', json_encode($post));
        $this->assertStringNotContainsString('09171234567', json_encode($post));

        // Not another business's photo, not even one that agreed.
        $quiet->forceFill(['promo_consent_at' => now()])->save();
        $this->patchJson(self::API."/posts/{$post['id']}", ['version' => 1, 'design' => ['photos' => [['id' => $other->ulid]]] + $post['design']])->assertStatus(422);
        $this->getJson(self::API."/posts/{$post['id']}/photos")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $photo->ulid);
    }

    public function test_the_whole_way_from_draft_to_published(): void
    {
        [$supplier] = $this->agreed(1);
        $this->photo($supplier);
        $post = $this->make('supplier_spotlight', 'supplier_spotlight', ['supplier' => $supplier->ulid], 'portrait');
        $url = self::API."/posts/{$post['id']}";
        $this->assertSame('generated', $post['status']);

        $this->patchJson($url, ['version' => 1, 'title' => 'January spotlight', 'caption' => 'Meet this supplier.', 'hashtags' => ['#Kabankalan'], 'design' => ['headline' => 'Meet a supplier'] + $post['design']])
            ->assertOk()->assertJsonPath('data.status', 'draft')->assertJsonPath('data.version', 2)->assertJsonPath('data.caption', 'Meet this supplier.');
        $this->patchJson($url, ['version' => 1, 'title' => 'Late'])->assertStatus(409)->assertJsonPath('error.code', 'CONTENT_CHANGED');
        $this->patchJson($url, ['version' => 2, 'caption' => 'The best supplier in Negros'])->assertStatus(422)->assertJsonPath('error.details.caption.0', '"best" is a claim foreventsPh cannot prove. Say what was counted or what people can do instead.');

        $this->step($post, 'approve')->assertStatus(409);
        $this->get("{$url}/images/portrait/1?format=png")->assertNotFound();
        $this->step($post, 'publish', ['published_at' => '2027-01-20T11:00'])->assertStatus(409);
        $this->step($post, 'submit')->assertOk()->assertJsonPath('data.status', 'in_review');
        $this->step($post, 'return', ['note' => 'Shorter please'])->assertOk()->assertJsonPath('data.status', 'draft');
        $this->step($post, 'submit')->assertOk();
        $approved = $this->step($post, 'approve')->assertOk()->assertJsonPath('data.status', 'approved')->assertJsonPath('data.approved_by', 'Ana Admin')->json('data');
        $this->assertCount(4, $approved['files']);

        // Real files at the size of the network, and they are what was approved.
        foreach ($approved['files'] as $file) {
            $png = $this->get("{$url}/images/{$file['ratio']}/1?format=png")->assertOk()->assertHeader('Content-Type', 'image/png');
            $this->assertStringContainsString('attachment', $png->headers->get('Content-Disposition'));
            $this->assertSame([$file['width'], $file['height']], array_slice(getimagesizefromstring($png->getContent()), 0, 2));
            $this->assertSame(PromoRatio::from($file['ratio'])->size(), [$file['width'], $file['height']]);
            $this->assertSame(IMAGETYPE_JPEG, getimagesizefromstring($this->get("{$url}/images/{$file['ratio']}/1?format=jpg")->getContent())[2]);
        }
        $before = Storage::disk('local')->allFiles("content-studio/{$post['id']}");
        $this->assertStringNotContainsString('content-studio/', json_encode($approved), 'file paths stay on the server');

        // Approved is frozen: no edit, no new data, whatever happens to the business.
        $supplier->forceFill(['name' => 'New Name'])->save();
        $this->patchJson($url, ['version' => $approved['version'], 'title' => 'Changed'])->assertStatus(409);
        $this->putJson("{$url}/data", ['version' => $approved['version'], 'filters' => ['supplier' => $supplier->ulid]])->assertStatus(409);
        $this->assertNotSame('New Name', $this->getJson($url)->json('data.facts.supplier.name'));

        $this->step($post, 'schedule', ['scheduled_for' => '2027-01-19T10:00'])->assertStatus(422);
        $this->step($post, 'schedule', ['scheduled_for' => '2027-01-22T10:00'])->assertOk()->assertJsonPath('data.status', 'scheduled')->assertJsonPath('data.scheduled_for', '2027-01-22T02:00:00.000000Z');
        $this->step($post, 'publish', ['published_at' => '2027-01-20T12:00', 'url' => 'https://facebook.com@evil.example/post'])->assertStatus(422);
        $this->step($post, 'publish', ['published_at' => '2027-01-21T12:00'])->assertStatus(422);
        $this->step($post, 'publish', ['published_at' => '2027-01-20T11:00'])->assertStatus(422); // before the approval
        $this->step($post, 'publish', ['published_at' => '2027-01-20T12:00', 'url' => 'https://www.facebook.com/foreventsph/posts/1'])->assertOk()
            ->assertJsonPath('data.status', 'published')->assertJsonPath('data.publications.0.method', 'manual')->assertJsonPath('data.publications.0.by', 'Ana Admin');
        $this->step($post, 'reopen', ['note' => 'Too late'])->assertStatus(409);
        $this->step($post, 'archive')->assertOk()->assertJsonPath('data.status', 'archived');
        $this->step($post, 'restore')->assertOk()->assertJsonPath('data.status', 'published');
        $this->assertSame($before, Storage::disk('local')->allFiles("content-studio/{$post['id']}"));

        $copy = $this->postJson("{$url}/duplicate")->assertCreated()->assertJsonPath('data.status', 'draft')->json('data');
        $this->assertSame($approved['facts'], $copy['facts']);
        foreach (['created', 'updated', 'submitted', 'returned', 'approved', 'downloaded', 'scheduled', 'published', 'archived', 'restored'] as $action) {
            $this->assertTrue(AuditLog::query()->where('action', "content.{$action}")->exists(), $action);
        }
    }

    public function test_a_business_that_withdraws_stops_downloads_and_approval(): void
    {
        [$supplier] = $this->agreed(1);
        $ready = $this->make('supplier_spotlight', 'supplier_spotlight', ['supplier' => $supplier->ulid]);
        $this->step($ready, 'submit')->assertOk();
        $this->step($ready, 'approve')->assertOk();
        $waiting = $this->make('supplier_spotlight', 'supplier_spotlight', ['supplier' => $supplier->ulid]);
        $this->step($waiting, 'submit')->assertOk();

        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $consent = "/api/v1/supplier/businesses/{$supplier->ulid}/promo-consent";
        $this->as($owner)->getJson($consent)->assertOk()->assertJsonPath('data.agreed', true)->assertJsonPath('data.can_change', true);
        $this->putJson($consent, ['agree' => false])->assertOk()->assertJsonPath('data.agreed', false);
        $this->as($this->admin);

        $this->get(self::API."/posts/{$ready['id']}/images/square/1?format=png")->assertStatus(409);
        // The picture without a download format shows the same photo, so it stops too.
        $this->get(self::API."/posts/{$ready['id']}/images/square/1")->assertStatus(409);
        $this->step($ready, 'publish', ['published_at' => '2027-01-20T12:00'])->assertStatus(409)->assertJsonPath('error.code', 'CONTENT_UNAVAILABLE');
        $this->step($waiting, 'approve')->assertStatus(409);
        $this->assertSame([], Storage::disk('local')->allFiles("content-studio/{$waiting['id']}"));
        $this->getJson(self::API.'/overview')->assertOk()->assertJsonPath('data.attention.0.id', $ready['id'])->assertJsonPath('data.counts.ready', 1)->assertJsonPath('data.counts.in_review', 1)->assertJsonPath('data.businesses.agreed', 0);
    }

    public function test_only_the_owner_agrees_and_the_wording_is_kept(): void
    {
        $supplier = $this->publicSupplier();
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $editor = User::factory()->create();
        $editor->assignRole('supplier');
        $supplier->members()->attach($editor->id, ['role' => 'editor', 'accepted_at' => now()]);
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/promo-consent";
        foreach ([[$editor, 403], [$owner, 200]] as [$user, $status]) {
            $this->as($user)->putJson($url, ['agree' => true])->assertStatus($status);
        }
        $supplier->refresh();
        $this->assertSame($owner->id, $supplier->promo_consent_by_user_id);
        $this->assertSame('supplier.promotional_use', ConsentText::query()->findOrFail($supplier->promo_consent_text_id)->consent_key);
        $this->assertTrue(AuditLog::query()->where('action', 'supplier.promo_consent_given')->exists());
    }

    public function test_new_data_keeps_the_admins_own_words(): void
    {
        [$a, $b] = $this->agreed(2);
        $post = $this->make('supplier_spotlight', 'supplier_spotlight', ['supplier' => $a->ulid]);
        $this->patchJson(self::API."/posts/{$post['id']}", ['version' => 1, 'design' => ['subtitle' => 'My own words'] + $post['design']])->assertOk();
        $answer = $this->putJson(self::API."/posts/{$post['id']}/data", ['version' => 2, 'filters' => ['supplier' => $b->ulid]])->assertOk();
        $this->assertSame($b->name, $answer->json('data.facts.supplier.name'));
        $this->assertSame('My own words', $answer->json('data.design.subtitle'));
        $this->assertStringContainsString($b->name, $answer->json('data.caption'));
        $this->assertStringNotContainsString($a->name, $answer->json('data.caption').$answer->json('data.design.headline'));
        $this->assertDatabaseCount('content_data_snapshots', 2);
    }

    public function test_every_kind_of_post_that_needs_no_choice_is_made_and_drawn(): void
    {
        $this->agreed(1);
        foreach (ContentType::cases() as $type) {
            if (! in_array($type->shape(), ['points', 'message'], true) || $type === ContentType::Milestone) {
                continue;
            }
            $layout = collect(ContentLayout::cases())->first(fn (ContentLayout $layout) => in_array($type->shape(), $layout->shapes(), true));
            $post = $this->make($type->value, $layout->value);
            $this->assertNotSame('', $post['title'], $type->value);
            $this->travel(1)->minutes(); // the preview limit
            $picture = $this->post(self::API."/posts/{$post['id']}/preview", ['ratio' => 'square', 'design' => $post['design']], ['Accept' => 'application/json'])->assertOk()->assertHeader('Content-Type', 'image/jpeg');
            $this->assertSame([720, 720], array_slice(getimagesizefromstring($picture->getContent()), 0, 2));
            if (! $type->startsEmpty()) {
                $this->step($post, 'submit')->assertOk();
            } else {
                $this->step($post, 'submit')->assertStatus(422);
            }
        }
        $milestone = $this->make('milestone', 'announcement', ['milestone' => 'suppliers']);
        $this->assertSame(1, $milestone['facts']['figure']['value']);
    }

    public function test_a_carousel_has_one_file_per_slide(): void
    {
        $post = $this->make('planning_tips', 'educational_carousel', [], 'story');
        $this->assertSame('square', $post['ratio']);
        $this->step($post, 'submit')->assertOk();
        $files = $this->step($post, 'approve')->assertOk()->json('data.files');
        $this->assertCount($post['slides'], $files);
        $this->assertSame(range(1, $post['slides']), array_column($files, 'slide'));
        $this->assertSame(['square'], array_values(array_unique(array_column($files, 'ratio'))));
    }

    public function test_albums_and_services_belong_to_the_business(): void
    {
        [$a, $b] = $this->agreed(2);
        $album = new PortfolioAlbum;
        $album->forceFill(['supplier_id' => $a->id, 'title' => 'Garden wedding', 'visibility' => 'visible'])->save();
        $this->photo($a, ['portfolio_album_id' => $album->id]);
        $loose = $this->photo($a);
        $post = $this->make('featured_portfolio', 'featured_portfolio', ['supplier' => $a->ulid, 'album' => $album->ulid]);
        $this->assertSame('Garden wedding', $post['facts']['item']);
        $this->assertNotContains($loose->ulid, array_column($post['design']['photos'], 'id'));
        $this->data('featured_portfolio', ['supplier' => $b->ulid, 'album' => $album->ulid])->assertStatus(422);
        $this->getJson(self::API.'/suppliers?type=featured_portfolio&id='.$a->ulid)->assertOk()->assertJsonPath('data.0.albums.0.title', 'Garden wedding');
    }

    public function test_templates_are_protected_and_can_be_copied(): void
    {
        $url = self::API.'/templates/'.$this->template('announcement');
        $this->patchJson($url, ['name' => 'Mine'])->assertStatus(409);
        $this->deleteJson($url)->assertStatus(409);
        $this->assertSame([480, 480], array_slice(getimagesizefromstring($this->get("{$url}/sample")->assertOk()->getContent()), 0, 2));
        $copy = $this->postJson("{$url}/duplicate")->assertCreated()->assertJsonPath('data.built_in', false)->json('data.id');
        $this->patchJson(self::API."/templates/{$copy}", ['name' => 'Ours', 'palette' => 'teal', 'hidden_sections' => ['url']])->assertOk()->assertJsonPath('data.palette', 'teal');
        $this->patchJson(self::API."/templates/{$copy}", ['palette' => 'rainbow'])->assertStatus(422);
        $post = $this->postJson(self::API.'/posts', ['type' => 'why_join', 'filters' => [], 'template' => $copy, 'ratio' => 'square'])->assertStatus(422); // tips do not fit an announcement
        $post = $this->postJson(self::API.'/posts', ['type' => 'announcement', 'filters' => [], 'template' => $copy, 'ratio' => 'square'])->assertCreated()->assertJsonPath('data.design.palette', 'teal')->json('data');
        $this->deleteJson(self::API."/templates/{$copy}")->assertNoContent();
        $this->getJson(self::API."/posts/{$post['id']}")->assertOk()->assertJsonPath('data.template.deleted', true);
        $this->patchJson(self::API."/posts/{$post['id']}", ['version' => 1, 'template' => $copy, 'design' => ['headline' => 'Hello'] + $post['design']])->assertOk();
    }

    public function test_the_library_filters_and_lists(): void
    {
        $first = $this->make('planning_tips', 'event_tips');
        $this->make('season_weddings', 'announcement');
        $this->step($first, 'archive')->assertOk();
        $this->getJson(self::API.'/posts')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson(self::API.'/posts?status=archived')->assertOk()->assertJsonPath('data.0.id', $first['id']);
        $this->getJson(self::API.'/posts?category=seasonal&q=wedd')->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.author', 'Ana Admin');
        $this->getJson(self::API.'/posts?q=%25')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson(self::API.'/posts?to=2027-01-19')->assertOk()->assertJsonPath('meta.total', 0);
        $this->get(self::API."/posts/{$first['id']}/thumbnail")->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->getJson(self::API.'/options')->assertOk()->assertJsonCount(count(ContentType::cases()), 'data.types')->assertJsonCount(count(ContentLayout::cases()), 'data.layouts');
    }

    public function test_only_admins_with_the_permission_enter(): void
    {
        $post = $this->make('planning_tips', 'event_tips');
        $supplier = User::factory()->create();
        $supplier->assignRole('supplier');
        $this->as($supplier);
        foreach (['/overview', '/posts', "/posts/{$post['id']}", "/posts/{$post['id']}/thumbnail", '/templates'] as $path) {
            $this->getJson(self::API.$path)->assertForbidden();
        }
        $this->get('/admin/content')->assertRedirect();
    }

    public function test_a_suspended_business_can_take_its_agreement_back_but_not_give_it(): void
    {
        [$supplier] = $this->agreed(1);
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $supplier->forceFill(['status' => 'suspended'])->save();
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/promo-consent";
        $this->as($owner)->putJson($url, ['agree' => false])->assertOk()->assertJsonPath('data.agreed', false);
        $this->putJson($url, ['agree' => true])->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->assertNull($supplier->refresh()->promo_consent_at);
    }
}
