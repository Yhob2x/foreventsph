<?php

namespace Tests\Feature\Api;

use App\Models\EventPlan;
use App\Models\PortfolioAlbum;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPackage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** Full event packages (WP-8.2): the offer, the page that lists them, and the plan a customer starts with the organizer. */
class FullPackagesApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private Supplier $organizer;

    private Supplier $florist;

    private User $boss;

    private PortfolioAlbum $album;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->organizer = $this->supplier('Grand Day Events', ['facebook_url' => 'https://www.facebook.com/granddayevents']);
        $this->boss = $this->member($this->organizer, 'boss@example.test');
        $this->florist = $this->supplier('Rosal Flowers', [], ['event-styling-florists']);
        $this->album = $this->album($this->organizer);
        $this->credit($this->album, $this->florist);
    }

    private function album(Supplier $supplier, int $photos = 1): PortfolioAlbum
    {
        $album = $supplier->portfolioAlbums()->make()->forceFill(['title' => 'Ana and Ben', 'visibility' => 'visible']);
        $album->save();
        for ($i = 0; $i < $photos; $i++) {
            $this->publicPhoto($supplier, ['portfolio_album_id' => $album->id, 'sort_order' => $i]);
        }

        return $album->fresh();
    }

    private function credit(PortfolioAlbum $album, Supplier $supplier, string $status = 'accepted'): void
    {
        $album->collaborators()->make()->forceFill(['supplier_id' => $supplier->id, 'status' => $status])->save();
    }

    private function fullPackage(array $data = [], ?Supplier $supplier = null, ?PortfolioAlbum $album = null, ?User $user = null): TestResponse
    {
        $supplier ??= $this->organizer;

        return $this->actingAs($user ?? $this->boss)->postJson("/api/v1/supplier/businesses/{$supplier->ulid}/packages", $data + [
            'name' => 'Complete garden wedding', 'price_type' => 'fixed', 'price_from' => '180000.00', 'min_guests' => 50, 'max_guests' => 150,
            'inclusions' => ['Venue styling', 'Food for 150 guests'], 'full_event' => 'wedding', 'album' => ($album ?? $this->album)->ulid,
        ]);
    }

    private function ask(array $data = [], ?User $customer = null): SupplierInquiry
    {
        $package = SupplierPackage::query()->where('supplier_id', $this->organizer->id)->sole();
        $id = $this->actingAs($customer ?? $this->customer)->postJson("/api/v1/suppliers/{$this->organizer->slug}/inquiries", $data + [
            'contact_name' => 'Bea Secret', 'contact_email' => 'bea-secret@example.test', 'interest' => $package->name, 'package' => $package->ulid,
            'event_type' => 'wedding', 'event_date' => now('Asia/Manila')->addDays(300)->toDateString(), 'location' => 'kabankalan-city', 'guest_count' => 120, 'consent' => true,
        ])->assertCreated()->json('data.id');

        return SupplierInquiry::query()->where('ulid', $id)->sole();
    }

    private function start(SupplierInquiry $inquiry, ?User $user = null): TestResponse
    {
        return $this->actingAs($user ?? $this->customer)->postJson("/api/v1/me/inquiries/{$inquiry->ulid}/plan");
    }

    public function test_a_full_package_needs_an_open_event_type_and_an_album_of_the_business(): void
    {
        $this->fullPackage(['album' => null])->assertUnprocessable()->assertJsonPath('error.details.album.0', 'Choose the album that shows an event like this.');
        $this->fullPackage(['full_event' => 'no-such-event'])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['full_event']]]);
        $this->fullPackage(['album' => $this->album($this->florist)->ulid])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['album']]]);

        $id = $this->fullPackage()->assertCreated()->assertJsonPath('data.full_event.slug', 'wedding')->assertJsonPath('data.album.title', 'Ana and Ben')
            ->assertJsonPath('data.missing', [])->json('data.id');
        // An edit that does not mention the event keeps it; clearing it makes a normal package again.
        $url = "/api/v1/supplier/businesses/{$this->organizer->ulid}/packages/{$id}";
        $this->patchJson($url, ['name' => 'Garden wedding'])->assertOk()->assertJsonPath('data.full_event.slug', 'wedding')->assertJsonPath('data.album.id', $this->album->ulid);
        $this->patchJson($url, ['full_event' => null])->assertOk()->assertJsonPath('data.full_event', null)->assertJsonPath('data.album', null);
    }

    public function test_the_credited_suppliers_are_told_once_and_the_form_says_what_is_missing(): void
    {
        $florist = $this->member($this->florist, 'florist@example.test');
        $this->organizer->forceFill(['verification_status' => 'pending'])->save();
        $this->album->forceFill(['visibility' => 'hidden'])->save();

        $id = $this->fullPackage()->assertCreated()->assertJsonPath('data.missing', ['the Verified badge', 'a visible album with a photo'])->json('data.id');
        $this->patchJson("/api/v1/supplier/businesses/{$this->organizer->ulid}/packages/{$id}", ['name' => 'New name'])->assertOk();

        $this->assertSame(1, $florist->notifications()->where('data->type', 'collaboration.in_full_package')->count());
    }

    public function test_the_page_lists_only_complete_packages_of_verified_public_businesses(): void
    {
        $this->fullPackage()->assertCreated();
        $list = fn (string $query = '') => $this->getJson("/api/v1/full-packages{$query}")->assertOk();

        $list()->assertJsonCount(1, 'data')->assertJsonPath('data.0.supplier.name', 'Grand Day Events')->assertJsonPath('data.0.team.0.name', 'Rosal Flowers')
            ->assertJsonPath('data.0.event_type.slug', 'wedding')->assertJsonPath('data.0.price_from', '180000.00');

        $package = SupplierPackage::query()->sole();
        $broken = [
            [$this->organizer, ['verification_status' => 'pending'], ['verification_status' => 'verified']],
            [$this->organizer, ['status' => 'suspended'], ['status' => 'active']],
            [$package, ['is_active' => false], ['is_active' => true]],
            [$package, ['full_event_type_id' => null], ['full_event_type_id' => $package->full_event_type_id]],
            [$this->album, ['visibility' => 'hidden'], ['visibility' => 'visible']],
            [$this->album->items()->sole(), ['moderation_status' => 'removed'], ['moderation_status' => 'approved']],
        ];
        $status = $this->organizer->fresh()->status;
        $broken[1][2] = ['status' => $status];
        foreach ($broken as [$model, $change, $back]) {
            $model->forceFill($change)->save();
            $list()->assertJsonCount(0, 'data');
            $model->forceFill($back)->save();
            $list()->assertJsonCount(1, 'data');
        }
    }

    public function test_customers_see_a_whole_event_only_after_every_asked_supplier_answered(): void
    {
        $band = $this->supplier('Sinag Band', [], ['photography']);
        $member = $this->member($band, 'band@example.test');
        $this->credit($this->album, $band, 'pending');
        $id = $this->fullPackage()->assertCreated()->assertJsonPath('data.waiting_for', 1)
            ->assertJsonPath('data.missing', ['an answer from every supplier you asked'])->json('data.id');
        $this->assertSame('You are asked to join a full package', $member->notifications()->sole()->data['title']);

        $seen = fn (int $count) => [
            $this->getJson('/api/v1/full-packages')->assertOk()->assertJsonCount($count, 'data'),
            $this->getJson("/api/v1/suppliers/{$this->organizer->slug}")->assertOk()->assertJsonCount($count, 'data.packages'),
        ];
        $seen(0);

        // Declining is an answer too: the package shows, without them.
        $row = $this->album->collaborators()->where('supplier_id', $band->id)->sole();
        $this->actingAs($member)->postJson("/api/v1/supplier/businesses/{$band->ulid}/collaborations/{$row->ulid}/decline")->assertOk();
        $seen(1);
        $this->getJson('/api/v1/full-packages')->assertJsonCount(1, 'data.0.team')->assertJsonPath('data.0.team.0.name', 'Rosal Flowers');
        $this->actingAs($this->boss)->getJson("/api/v1/supplier/businesses/{$this->organizer->ulid}/packages")->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.waiting_for', 0);
    }

    public function test_a_price_per_person_is_not_taken_for_the_whole_event(): void
    {
        $this->fullPackage(['price_from' => '900.00', 'price_unit' => 'per_head'])->assertCreated();
        $this->getJson('/api/v1/full-packages?max_price=100000&guests=100')->assertJsonCount(1, 'data')->assertJsonPath('data.0.price_basis', 'per head');
        $this->getJson('/api/v1/full-packages?max_price=80000&guests=100')->assertJsonCount(0, 'data');

        $this->start($this->ask())->assertSuccessful();
        $this->assertNull(EventPlan::query()->sole()->budgetItems()->sole()->planned_amount);
    }

    public function test_the_page_filters_and_gives_every_business_a_place(): void
    {
        $this->fullPackage(['name' => 'One'])->assertCreated();
        $other = $this->supplier('Villa Reyes', [], ['photography'], [$this->otherTown->id]);
        $this->fullPackage(['name' => 'Villa party', 'full_event' => 'birthday', 'price_type' => 'on_request', 'price_from' => null, 'min_guests' => null, 'max_guests' => null], $other, $this->album($other), $this->member($other, 'villa@example.test'))->assertCreated();
        $this->fullPackage(['name' => 'Two'])->assertCreated();
        $this->fullPackage(['name' => 'Three'])->assertCreated();
        $names = fn (string $query = '') => array_column($this->getJson("/api/v1/full-packages{$query}")->assertOk()->json('data'), 'name');

        $this->assertSame(['Three', 'Two', 'Villa party', 'One'], $names());
        $this->assertSame(['Villa party'], $names('?event_type=birthday'));
        $this->assertSame(['Villa party'], $names('?location=himamaylan'));
        $this->assertSame([], $names('?max_price=179999'));
        $this->assertSame(['Three', 'Two', 'One'], $names('?max_price=180000'));
        $this->assertSame(['Villa party'], $names('?guests=151'));
        $this->getJson('/api/v1/full-packages?page=0')->assertUnprocessable();
    }

    public function test_the_profile_shows_the_event_and_only_a_visible_album(): void
    {
        $this->fullPackage()->assertCreated();
        $show = fn () => $this->getJson("/api/v1/suppliers/{$this->organizer->slug}")->assertOk()->assertJsonPath('data.packages.0.full_event', 'Wedding');
        $show()->assertJsonPath('data.packages.0.album', $this->album->ulid);
        $this->album->forceFill(['visibility' => 'hidden'])->save();
        $show()->assertJsonPath('data.packages.0.album', null);
    }

    public function test_the_customer_starts_one_plan_that_the_organizer_can_run(): void
    {
        $this->fullPackage()->assertCreated();
        $inquiry = $this->ask();
        $this->getJson('/api/v1/me/inquiries')->assertOk()->assertJsonPath('data.0.full_package', ['name' => 'Complete garden wedding', 'plan' => null, 'can_start' => true]);

        $id = $this->start($inquiry)->assertOk()->json('data.plan');
        $this->start($inquiry)->assertOk()->assertJsonPath('data.plan', $id);
        $plan = EventPlan::query()->sole();
        $this->assertSame($this->customer->id, $plan->owner_user_id);
        $this->assertSame($this->organizer->id, $plan->organizer_supplier_id);
        $this->getJson('/api/v1/me/inquiries')->assertJsonPath('data.0.full_package', ['name' => 'Complete garden wedding', 'plan' => $id, 'can_start' => false]);

        $detail = $this->actingAs($this->boss)->getJson($this->on($plan))->assertOk()
            ->assertJsonPath('data.role', 'administrator')->assertJsonPath('data.title', 'Wedding with Grand Day Events')->assertJsonPath('data.organizer_name', 'Grand Day Events')
            ->assertJsonPath('data.guest_count', 120)->assertJsonPath('data.budget_total', '180000.00')
            ->assertJsonCount(1, 'data.budget.items')->assertJsonPath('data.budget.items.0.planned_amount', '180000.00')
            ->assertJsonCount(1, 'data.inspirations')->json('data');
        $this->assertSame(['Venue styling', 'Food for 150 guests'], array_column(array_values(array_filter($detail['tasks'], fn ($t) => $t['category'] === 'Included in the package')), 'title'));
        $this->assertSame([], array_filter($detail['tasks'], fn ($t) => $t['supplier_category'] !== null), 'the organizer finds the suppliers');
        $this->assertEqualsCanonicalizing([['Grand Day Events', 'selected'], ['Rosal Flowers', 'suggested']], array_map(fn ($s) => [$s['supplier']['name'], $s['status']], $detail['suppliers']));

        $this->assertSame(1, $this->boss->notifications()->where('data->type', 'event_plan.organizer_added')->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'event_plan.organizer_added', 'actor_user_id' => $this->customer->id]);
        // Running it is not owning it.
        $this->deleteJson($this->on($plan))->assertForbidden();
        $this->getJson("/api/v1/supplier/businesses/{$this->organizer->ulid}/inquiries")->assertOk()->assertJsonPath('data.0.full_package', ['name' => 'Complete garden wedding', 'plan' => $id]);
    }

    public function test_an_organizer_can_ask_for_client_events_alone(): void
    {
        $this->fullPackage()->assertCreated();
        $this->boss->assignRole('customer'); // like every account that registers a business after signing in
        $mine = $this->plan(['title' => 'My own party'], $this->boss);
        $id = $this->start($this->ask())->json('data.plan');

        $this->actingAs($this->boss)->getJson('/api/v1/me/event-plans')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.clients', 1);
        $this->assertNotSame($mine->ulid, $id);
        $this->getJson('/api/v1/me/event-plans?clients=1')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.owner_name', 'Bea Secret');
        $this->actingAs($this->customer)->getJson('/api/v1/me/event-plans')->assertJsonCount(1, 'data')->assertJsonPath('meta.clients', 0);
        $this->getJson('/api/v1/me/event-plans?clients=1')->assertJsonCount(0, 'data');
    }

    public function test_an_inquiry_from_a_plan_uses_that_plan_and_only_its_owner_can_let_the_organizer_in(): void
    {
        $this->fullPackage()->assertCreated();
        $plan = $this->plan();
        $tasks = $plan->tasks()->count();
        $this->start($this->ask(['event_plan' => $plan->ulid]))->assertOk()->assertJsonPath('data.plan', $plan->ulid);
        $this->assertSame($tasks, $plan->tasks()->count());
        $this->assertSame('Our garden wedding', $plan->fresh()->title);
        $this->assertSame(1, EventPlan::query()->count());

        $second = $this->plan();
        $editor = $this->planMember($second, 'editor', 'cousin@example.test');
        $inquiry = $this->ask(['event_plan' => $second->ulid, 'contact_email' => 'cousin@example.test'], $editor);
        $this->start($inquiry, $editor)->assertForbidden();
        $this->assertNull($second->fresh()->organizer_supplier_id);
    }

    public function test_nobody_else_can_start_it_and_a_normal_package_or_a_gone_business_cannot_be_started(): void
    {
        $this->fullPackage()->assertCreated();
        $inquiry = $this->ask();
        $this->start($inquiry, $this->user('customer', 'stranger@example.test'))->assertNotFound();
        $this->start($inquiry, $this->boss)->assertNotFound();

        $package = SupplierPackage::query()->sole();
        $event = $package->full_event_type_id;
        $package->forceFill(['full_event_type_id' => null])->save();
        $this->start($inquiry)->assertConflict()->assertJsonPath('error.code', 'NOT_A_FULL_PACKAGE');
        $package->forceFill(['full_event_type_id' => $event])->save();

        $inquiry->forceFill(['is_spam_flagged' => true])->save();
        $this->start($inquiry)->assertConflict();
        $inquiry->forceFill(['is_spam_flagged' => false])->save();

        $this->organizer->forceFill(['status' => 'suspended'])->save();
        $this->start($inquiry)->assertConflict()->assertJsonPath('error.code', 'ORGANIZER_UNAVAILABLE');
        $this->assertSame(0, EventPlan::query()->count());
    }

    public function test_a_plan_has_one_organizer_until_the_owner_removes_them(): void
    {
        $this->fullPackage()->assertCreated();
        $plan = $this->plan();
        $plan->forceFill(['organizer_supplier_id' => $this->florist->id])->save();
        $inquiry = $this->ask(['event_plan' => $plan->ulid]);
        $this->start($inquiry)->assertConflict()->assertJsonPath('error.code', 'PLAN_HAS_ORGANIZER');

        $plan->forceFill(['organizer_supplier_id' => null])->save();
        $this->start($inquiry)->assertOk();
        $member = $plan->members()->where('user_id', $this->boss->id)->sole();
        $this->actingAs($this->customer)->deleteJson($this->on($plan, "/members/{$member->ulid}"))->assertSuccessful();
        $this->assertNull($plan->fresh()->organizer_supplier_id);
        $this->actingAs($this->boss)->getJson($this->on($plan))->assertNotFound();
        $this->getJson("/api/v1/supplier/businesses/{$this->organizer->ulid}/inquiries")->assertJsonPath('data.0.full_package.plan', null);
    }

    public function test_an_open_invite_or_a_lower_role_of_the_organizer_is_used_instead_of_a_second_row(): void
    {
        $this->fullPackage()->assertCreated();
        $plan = $this->plan();
        $plan->members()->make()->forceFill(['email' => 'boss@example.test', 'role' => 'viewer', 'token_hash' => str_repeat('a', 64), 'expires_at' => now()->addDay()])->save();
        $this->start($this->ask(['event_plan' => $plan->ulid]))->assertOk();
        $member = $plan->members()->sole();
        $this->assertSame([$this->boss->id, 'administrator', null], [$member->user_id, $member->role->value, $member->token_hash]);
    }

    public function test_the_exact_package_is_kept_when_names_clash_and_must_belong_to_the_supplier(): void
    {
        $this->organizer->services()->make()->forceFill(['name' => 'Complete garden wedding', 'is_active' => true, 'supplier_category_id' => $this->organizer->categories()->value('supplier_categories.id')])->save();
        $this->fullPackage()->assertCreated();
        $this->assertNotNull($this->ask()->supplier_package_id);
        $this->actingAs($this->customer)->postJson("/api/v1/suppliers/{$this->organizer->slug}/inquiries", [
            'contact_name' => 'Bea', 'interest' => 'Complete garden wedding', 'package' => str_repeat('0', 26), 'consent' => true,
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['interest']]]);
    }

    public function test_the_routes_need_a_sign_in_where_they_are_private(): void
    {
        $this->assertContains('auth:sanctum', Route::getRoutes()->getByName('api.v1.me.inquiries.plan.store')?->gatherMiddleware() ?? Route::getRoutes()->getByName('me.inquiries.plan.store')->gatherMiddleware());
        $this->get('/full-packages')->assertOk()->assertSee('Full event packages | foreventsPh');
    }
}
