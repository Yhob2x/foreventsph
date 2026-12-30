<?php

namespace Tests\Feature\Security;

use App\Enums\EventPlanDocumentCategory;
use App\Enums\PromoTemplateStatus;
use App\Models\EventPlan;
use App\Models\FeaturedPlacement;
use App\Models\ModerationAction;
use App\Models\PlatformSetting;
use App\Models\PromoDesign;
use App\Models\PromoTemplate;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierProposal;
use App\Models\SupportAttachment;
use App\Models\SupportThread;
use App\Models\User;
use App\Services\Billing\FeaturedWeekService;
use App\Services\Billing\PaymentFiles;
use App\Services\Billing\SubscriptionService;
use App\Services\EventPlans\EventPlanService;
use App\Services\Suppliers\SupplierVerificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route as Router;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/**
 * Walks every signed-in API route that has an id in its address, taken from the router, so a route added later is
 * checked too. An id this test does not know makes it fail with a request for a fixture.
 *
 * The person who may use the record is called with the same address and body, which proves that a 404 for the
 * outsider is about who they are and not about a wrong address.
 */
class EveryRouteOwnershipTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    /** Addresses that hold a public name or a link token, not somebody's record. Their own tests cover them. */
    private const NOT_OWNED = [
        'api.v1.me.favorites.update', 'api.v1.me.favorites.destroy', 'api.v1.me.appreciations.update', 'api.v1.me.appreciations.destroy',
        'api.v1.event-plans.copy', 'api.v1.supplier-invites.accept', 'api.v1.event-plan-invites.accept',
    ];

    /** Ids inside a business that every business may use. */
    private const SHARED = ['job', 'template'];

    private Supplier $theirs;

    private Supplier $mine;

    private User $owner;

    private User $outsider;

    private EventPlan $plan;

    private EventPlan $myPlan;

    /** @var array<string, string> what each `{name}` is, by the victim's records; `collaborations/…` differs from `albums/…` */
    private array $ids = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2027-01-06 04:00:00');
        $this->withoutMiddleware(ThrottleRequests::class);
        Storage::fake('local');
        Storage::fake('public');
        $this->setUpMatching();
        PlatformSetting::query()->firstOrNew(['setting_key' => SubscriptionService::INSTRUCTIONS_KEY])->forceFill(['value' => 'GCash 0900 000 0000 (test)', 'value_type' => 'string'])->save();
        PlatformSetting::query()->firstOrNew(['setting_key' => PaymentFiles::QR_KEY])->forceFill(['value' => PaymentFiles::keepQr(UploadedFile::fake()->image('qr.png')), 'value_type' => 'string'])->save();
        PlatformSetting::query()->firstOrNew(['setting_key' => FeaturedWeekService::MIN_BUSINESSES_KEY])->forceFill(['value' => 1, 'value_type' => 'integer'])->save();

        $this->theirs = $this->supplier('Their Studio');
        $this->owner = $this->member($this->theirs, 'their-owner@example.test');
        // Serves another town, so matching sends it nothing.
        $this->mine = $this->supplier('My Studio', areas: [$this->otherTown->id]);
        $this->outsider = $this->member($this->mine, 'outsider@example.test');
        $this->outsider->assignRole('customer');
        $admin = $this->user('super_admin', 'root@example.test');
        foreach ([$this->theirs, $this->mine] as $supplier) {
            app(SubscriptionService::class)->grant($supplier, SubscriptionPlan::where('code', 'pro')->sole(), $admin, 60, 'Test plan');
        }
        $this->fillBusiness($admin);
        $this->fillPlan();
    }

    private function fillBusiness(User $admin): void
    {
        $base = $this->business($this->theirs);
        $this->actingAs($this->owner);
        $made = fn (string $path, array $body): string => (string) $this->postJson("{$base}/{$path}", $body)->assertCreated()->json('data.id');

        $this->ids['service'] = $made('services', ['category' => 'photography', 'name' => 'Coverage']);
        $this->ids['package'] = $made('packages', ['name' => 'Gold', 'category' => 'photography', 'price_type' => 'on_request']);
        $this->ids['album'] = $made('albums', ['title' => 'Santos wedding']);
        $this->ids['item'] = $this->publicPhoto($this->theirs)->ulid;
        $this->ids['reply'] = $made('replies', ['title' => 'Prices', 'body' => 'Hello']);
        $this->ids['quotation'] = $made('quotations', $this->body('quotations'));
        $this->ids['invite'] = $made('team/invites', ['email' => 'new@example.test']);
        $this->ids['payment'] = $made('featured-weeks', $this->body('featured-weeks'));
        $this->ids['placement'] = FeaturedPlacement::query()->sole()->ulid;
        $credited = $this->supplier('Credited Studio', areas: [$this->otherTown->id]);
        $creditedOwner = $this->member($credited, 'credited@example.test');
        $this->ids['collaborator'] = $made("albums/{$this->ids['album']}/collaborators", ['supplier' => $credited->ulid]);

        // A credit another business offers to this one.
        $this->actingAs($creditedOwner);
        $album = $this->postJson($this->business($credited).'/albums', ['title' => 'Other wedding'])->assertCreated()->json('data.id');
        $this->ids['collaborations.collaborator'] = $this->postJson($this->business($credited)."/albums/{$album}/collaborators", ['supplier' => $this->theirs->ulid])->assertCreated()->json('data.id');

        $editor = $this->user('supplier', 'their-editor@example.test');
        $this->theirs->members()->attach($editor->id, ['role' => 'editor', 'accepted_at' => now()]);
        $this->ids['member'] = $editor->ulid;

        $decision = new ModerationAction;
        $decision->forceFill(['type' => 'business_suspended', 'supplier_id' => $this->theirs->id, 'reason' => 'Test', 'created_by_user_id' => $admin->id])->save();
        $this->ids['action'] = $decision->ulid;

        $template = new PromoTemplate;
        $template->forceFill([
            'name' => 'Free design', 'description' => 'A test design.', 'tier' => 'free', 'purpose' => 'introduction', 'composition' => 'intro_card',
            'look' => ['paper' => '#FFFFFF', 'ink' => '#20231D', 'muted' => '#5B6057', 'accent' => '#0057FF', 'soft' => '#E8EEFF', 'font' => 'DMSerifDisplay-Regular'],
            'copy' => ['headline' => 'Hello from {name}'], 'ratios' => ['square'], 'formats' => ['png'], 'status' => PromoTemplateStatus::Published,
        ])->save();
        $this->ids['template'] = $template->ulid;
        $design = new PromoDesign(['name' => 'Saved', 'ratio' => 'square', 'content' => ['headline' => 'Saved', 'photos' => []]]);
        $design->supplier()->associate($this->theirs);
        $design->template()->associate($template);
        $design->save();
        $this->ids['design'] = $design->ulid;

        $this->actingAs($this->customer);
        $this->ids['inquiry'] = $this->postJson("/api/v1/suppliers/{$this->theirs->slug}/inquiries", ['contact_name' => 'Bea Secret', 'message' => 'SECRET-MESSAGE', 'consent' => true])->assertCreated()->json('data.id');
        // Held back by the spam check: only such an inquiry can be moved to the inbox.
        $held = SupplierInquiry::query()->where('ulid', $this->ids['inquiry'])->sole()->replicate(['ulid']);
        $held->forceFill(['is_spam_flagged' => true])->save();
        $this->ids['held.inquiry'] = $held->ulid;
        $request = $this->submit(['open_to_applications' => true]);
        $this->ids['job'] = $this->ids['event-requests'] = $request->ulid;
        $lead = $request->leadDistributions()->where('supplier_id', $this->theirs->id)->sole();
        $this->ids['lead'] = $lead->ulid;
        $this->actingAs($this->owner)->putJson("{$base}/leads/{$lead->ulid}/proposal", $this->body('proposal.save'))->assertOk();
        $this->postJson("{$base}/leads/{$lead->ulid}/proposal/send")->assertOk();
        $this->ids['proposals'] = SupplierProposal::query()->sole()->ulid;
        $this->ids['id'] = $this->customer->notifications()->firstOrFail()->id;
        $this->actingAs($this->customer)->post('/api/v1/me/support-tickets', $this->body('support-tickets.store') + ['files' => [UploadedFile::fake()->image('a.png')]], ['Accept' => 'application/json'])->assertCreated();
        $this->ids['ticket'] = SupportThread::query()->sole()->ulid;
        $this->ids['attachment'] = SupportAttachment::query()->sole()->ulid;
    }

    private function fillPlan(): void
    {
        $this->plan = $this->plan();
        $this->myPlan = $this->plan([], $this->outsider);
        $this->actingAs($this->customer);
        foreach (['run-sheet', 'payments', 'inspirations'] as $list) {
            $this->postJson($this->on($this->plan, "/{$list}"), $this->body("items.{$list}"))->assertCreated();
        }
        $this->postJson($this->on($this->plan, '/suppliers'), ['supplier' => $this->theirs->slug])->assertCreated();
        $this->postJson($this->on($this->plan, '/guests'), ['name' => 'SECRET GUEST'])->assertCreated();
        $this->post($this->on($this->plan, '/documents'), ['file' => UploadedFile::fake()->image('contract.png'), 'category' => EventPlanDocumentCategory::cases()[0]->value], ['Accept' => 'application/json'])->assertCreated();
        $this->planMember($this->plan, 'editor', 'plan-editor@example.test');
        $this->ids['plan.supplier'] = $this->plan->planSuppliers()->sole()->ulid;
        $this->ids['guest'] = $this->plan->guests()->sole()->ulid;
        $this->ids['document'] = $this->plan->documents()->sole()->ulid;
        $this->ids['plan.member'] = $this->plan->members()->sole()->ulid;
    }

    private function business(Supplier $supplier): string
    {
        return "/api/v1/supplier/businesses/{$supplier->ulid}";
    }

    /** A body the endpoint accepts, by the end of the route's name, so a refusal is about the caller. @return array<string, mixed> */
    private function body(string $name): array
    {
        $lines = [['description' => 'Photos', 'quantity' => '1', 'unit_price' => '15000']];
        $promo = ['ratio' => 'square', 'content' => ['headline' => 'Hi']];
        $image = ['image' => UploadedFile::fake()->image('work.jpg', 900, 700), 'rights_attested' => true];
        $share = ['visibility' => 'unlisted', 'creator_name' => 'Bea', 'include_budget' => true, 'include_suppliers' => true, 'include_inspiration' => true, 'consent' => true, 'preview_key' => str_repeat('a', 64)];
        $bodies = [
            'items.tasks' => ['title' => 'Taken', 'category' => 'Food'], 'items.budget-items' => ['name' => 'Taken'], 'items.milestones' => ['title' => 'Taken'],
            'items.run-sheet' => ['title' => 'Taken', 'starts_at' => '14:00'], 'items.payments' => ['description' => 'Taken', 'amount' => '10', 'paid_on' => '2026-12-01'],
            'items.inspirations' => ['title' => 'Taken'], 'items.reorder' => ['ids' => ['01ARZ3NDEKTSV4RRFFQ69G5FAV']],
            'event-plans.update' => ['title' => 'Taken'], 'event-plans.suppliers.store' => ['supplier' => 'their-studio'], 'event-plans.suppliers.update' => ['status' => 'selected'],
            'invites.store' => ['email' => 'x@example.test', 'role' => 'editor'], 'members.update' => ['role' => 'viewer'],
            'publication.preview' => $share, 'publication.store' => $share, 'guests.store' => ['name' => 'Taken'], 'guests.update' => ['name' => 'Taken'],
            'guests.import' => ['file' => UploadedFile::fake()->createWithContent('guests.csv', "name\nAna")],
            'documents.store' => ['file' => UploadedFile::fake()->image('a.png'), 'category' => EventPlanDocumentCategory::cases()[0]->value], 'documents.update' => ['name' => 'Taken'],
            'support-tickets.store' => ['category' => 'other', 'subject' => 'SECRET subject', 'body' => 'SECRET question'],
            'share-contact' => ['consent' => true, 'supplier' => 'their-studio'], 'proposals.accept' => ['consent' => true], 'messages.store' => ['body' => 'Hello'],
            'businesses.update' => ['description' => 'Taken over'], 'businesses.destroy' => ['confirm_name' => 'Their Studio'], 'decisions.review' => ['message' => 'Please look at this again.'],
            'businesses.categories' => ['categories' => ['photography']], 'service-areas' => ['service_areas' => ['kabankalan-city']], 'businesses.event-types' => ['event_types' => ['wedding']],
            'promo-consent.update' => ['agree' => true],
            'attributes.update' => ['category' => 'photography', 'values' => []],
            'billing.checkout' => ['plan_code' => 'pro', 'billing_interval' => 'monthly', 'method' => 'gcash_manual', 'payer_reference' => 'REF-123456', 'receipt' => UploadedFile::fake()->image('receipt.png', 60, 120), 'idempotency_key' => (string) Str::uuid()],
            'featured-weeks' => $week = ['category' => 'photography', 'location' => 'kabankalan-city', 'starts_on' => '2027-01-11', 'method' => 'gcash_manual', 'payer_reference' => 'REF-WEEK-1', 'receipt' => UploadedFile::fake()->image('receipt.png', 60, 120), 'idempotency_key' => (string) Str::uuid()],
            'featured-weeks.store' => $week, 'featured-weeks.options' => ['category' => 'photography', 'location' => 'kabankalan-city'], 'featured-weeks.move' => ['starts_on' => '2027-01-18'],
            'inquiries.update' => ['status' => 'viewed'], 'jobs.apply' => ['category' => 'photography'],
            'proposal.save' => ['title' => 'Offer', 'valid_until' => '2027-01-20', 'items' => $lines],
            'templates.preview' => $promo, 'templates.events' => ['type' => 'view'], 'designs.store' => $promo + ['template' => $this->ids['template'] ?? ''], 'designs.update' => $promo, 'designs.export' => ['format' => 'png'],
            'replies.store' => ['title' => 'Taken', 'body' => 'Taken'], 'replies.update' => ['title' => 'Taken', 'body' => 'Taken'],
            'quotations' => ['lines' => $lines], 'quotations.store' => ['lines' => $lines], 'quotations.draft' => ['lines' => $lines], 'quotations.update' => ['lines' => $lines],
            'services.store' => ['category' => 'photography', 'name' => 'Taken'], 'services.update' => ['name' => 'Taken'],
            'packages.store' => ['name' => 'Taken', 'category' => 'photography', 'price_type' => 'on_request'], 'packages.update' => ['name' => 'Taken'],
            'businesses.logo' => $image, 'businesses.cover' => $image, 'portfolio.store' => $image, 'portfolio.videos.store' => ['url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'rights_attested' => true],
            'portfolio.update' => ['caption' => 'Taken'], 'portfolio.reorder' => ['items' => [$this->ids['item'] ?? '']],
            'albums.store' => ['title' => 'Taken'], 'albums.update' => ['title' => 'Taken'], 'albums.reorder' => ['albums' => [$this->ids['album'] ?? '']],
            'collaborators.store' => ['supplier' => $this->mine->ulid], 'team.invites.store' => ['email' => 'x@example.test'],
            'team.transfer' => ['user' => $this->ids['member'] ?? '', 'confirm_name' => 'Their Studio'], 'verification.store' => ['evidence' => [['type' => 'business_page', 'url' => 'https://example.test/page']]],
        ];
        $match = collect($bodies)->filter(fn ($body, string $end) => str_ends_with(".{$name}", ".{$end}"))->sortBy(fn ($body, string $end) => -strlen($end));

        return $match->first() ?? [];
    }

    /** @return list<array{Route, string}> each route once, and once per list where one route serves the plan's lists */
    private function routes(): array
    {
        $routes = collect(Router::getRoutes()->getRoutes())->filter(fn (Route $route): bool => str_starts_with($route->uri(), 'api/v1/')
            && ! str_starts_with($route->uri(), 'api/v1/admin/') && $route->parameterNames() !== []
            && collect($route->gatherMiddleware())->contains(fn ($m) => is_string($m) && str_starts_with($m, 'auth'))
            && ! in_array($route->getName(), self::NOT_OWNED, true));
        $this->assertGreaterThan(120, $routes->count());

        return $routes->flatMap(fn (Route $route) => in_array('list', $route->parameterNames(), true)
            ? array_map(fn (string $list) => [$route, $list], array_keys(EventPlanService::LISTS)) : [[$route, '']])->values()->all();
    }

    /** @param array<string, string> $replace ids to use instead of the victim's */
    private function address(Route $route, string $list, array $replace = []): string
    {
        $inPlan = str_starts_with($route->uri(), 'api/v1/me/event-plans/');
        $path = preg_replace_callback('/\{(\w+)(?::\w+)?\??\}/', function (array $m) use ($route, $list, $replace, $inPlan): string {
            $name = $m[1];
            $uri = $route->uri();

            return $replace[$name] ?? match (true) {
                $name === 'list' => $list,
                $name === 'plan' => $this->plan->ulid,
                $name === 'supplier' && ! $inPlan => $this->theirs->ulid,
                $inPlan && $name === 'item' => $this->plan->{EventPlanService::LISTS[$list]['relation']}()->firstOrFail()->ulid,
                $inPlan && isset($this->ids["plan.{$name}"]) => $this->ids["plan.{$name}"],
                $name === 'action' && str_contains($uri, '/collaborations/') => 'accept',
                $name === 'collaborator' && str_contains($uri, '/collaborations/') => $this->ids['collaborations.collaborator'],
                $name === 'inquiry' && str_ends_with($uri, '/inbox') => $this->ids['held.inquiry'],
                $name === 'ulid' => $this->ids[explode('/', $uri)[3]] ?? $this->fail("Add a fixture for {ulid} of {$uri} to ".self::class),
                default => $this->ids[$name] ?? $this->fail("Add a fixture for {{$name}} of {$uri} to ".self::class),
            };
        }, $route->uri());

        return '/'.$path;
    }

    /** Runs the call and takes back what it wrote, so the calls do not depend on each other. @param array<string, mixed> $body */
    private function callAs(User $as, Route $route, string $address, array $body): TestResponse
    {
        DB::beginTransaction();
        try {
            $this->app['auth']->forgetGuards();
            $this->app['session']->flush(); // the last caller's session would end this one
            $files = array_filter($body, fn ($value) => $value instanceof UploadedFile);
            $method = $route->methods()[0];
            if ($method === 'GET' && $body !== []) {
                $address .= '?'.http_build_query($body);
            }

            return $files === [] ? $this->actingAs($as)->json($method, $address, $body) : $this->actingAs($as)->call($method, $address, array_diff_key($body, $files), [], $files, $this->transformHeadersToServerVars(['Accept' => 'application/json']));
        } finally {
            DB::rollBack();
        }
    }

    private function bodyOf(Route $route, string $list): array
    {
        return $this->body($list !== '' && ! str_ends_with($route->getName(), 'reorder') ? "items.{$list}" : (string) $route->getName());
    }

    private function label(Route $route, string $list): string
    {
        return $route->methods()[0].' '.$route->uri().($list === '' ? '' : " [{$list}]");
    }

    /** The person whose record it is. */
    private function rightful(Route $route): User
    {
        return str_starts_with($route->uri(), 'api/v1/supplier/') ? $this->owner : $this->customer;
    }

    public function test_the_rightful_person_reaches_every_address(): void
    {
        $wrong = [];
        foreach ($this->routes() as [$route, $list]) {
            $status = $this->callAs($this->rightful($route), $route, $this->address($route, $list), $this->bodyOf($route, $list))->getStatusCode();
            // 409 and 422 come after the record was found; a business that is reviewed or full may answer so.
            if (! in_array($status, [200, 201, 204, 409, 422], true)) {
                $wrong[] = "{$status} ".$this->label($route, $list);
            }
        }
        $this->assertSame([], $wrong);
    }

    public function test_an_outsider_gets_a_404_from_every_address(): void
    {
        $open = [];
        foreach ($this->routes() as [$route, $list]) {
            $response = $this->callAs($this->outsider, $route, $this->address($route, $list), $this->bodyOf($route, $list));
            if ($response->getStatusCode() !== 404 || str_contains((string) $response->getContent(), 'SECRET')) {
                $open[] = $response->getStatusCode().' '.$this->label($route, $list);
            }
        }
        $this->assertSame([], $open);
    }

    /** An invalid body must not get another answer than an id that does not exist: that would tell which ids are real. */
    public function test_an_invalid_request_does_not_tell_an_outsider_that_the_record_exists(): void
    {
        $told = [];
        foreach ($this->routes() as [$route, $list]) {
            $first = $route->parameterNames()[0];
            $madeUp = $first === 'id' ? (string) Str::uuid() : strtolower((string) Str::ulid());
            // Nothing at all, and every field of the wrong type.
            $answers = fn (string $address): array => array_map(fn (array $body) => $this->callAs($this->outsider, $route, $address, $body)->getStatusCode(),
                [[], array_fill_keys(array_keys($this->bodyOf($route, $list)), ['wrong' => ['type']])]);
            $real = implode(' and ', $answers($this->address($route, $list)));
            $none = implode(' and ', $answers($this->address($route, $list, [$first => $madeUp])));
            if ($real !== $none) {
                $told[] = "{$real} instead of {$none} ".$this->label($route, $list);
            }
        }
        $this->assertSame([], $told);
    }

    public function test_a_record_of_another_business_or_plan_is_not_reached_through_your_own(): void
    {
        $open = [];
        $checked = 0;
        foreach ($this->routes() as [$route, $list]) {
            $names = $route->parameterNames();
            $inPlan = $names[0] === 'plan';
            $nested = array_diff(array_slice($names, 1), self::SHARED, ['list']);
            if (! in_array($names[0], ['plan', 'supplier'], true) || $nested === []) {
                continue;
            }
            $checked++;
            $address = $this->address($route, $list, [$names[0] => $inPlan ? $this->myPlan->ulid : $this->mine->ulid]);
            $response = $this->callAs($this->outsider, $route, $address, $this->bodyOf($route, $list));
            if ($response->getStatusCode() !== 404 || str_contains((string) $response->getContent(), 'SECRET')) {
                $open[] = $response->getStatusCode().' '.$this->label($route, $list);
            }
        }
        $this->assertGreaterThan(50, $checked);
        $this->assertSame([], $open);
    }

    /** Invited but not accepted, removed, and a member of the deleted business: none of them is on the team. */
    public function test_someone_who_is_not_yet_or_no_longer_on_the_team_is_an_outsider(): void
    {
        $pending = $this->user('supplier', 'pending@example.test');
        $this->theirs->members()->attach($pending->id, ['role' => 'owner', 'accepted_at' => null]);
        $former = $this->user('supplier', 'former@example.test');
        $this->theirs->members()->attach($former->id, ['role' => 'editor', 'accepted_at' => now()]);
        $this->actingAs($this->owner)->deleteJson($this->business($this->theirs)."/team/members/{$former->ulid}")->assertNoContent();

        $open = [];
        foreach ($this->routes() as [$route, $list]) {
            if (! str_starts_with($route->uri(), 'api/v1/supplier/')) {
                continue;
            }
            foreach (['pending' => $pending, 'former' => $former] as $who => $user) {
                $status = $this->callAs($user, $route, $this->address($route, $list), $this->bodyOf($route, $list))->getStatusCode();
                if ($status !== 404) {
                    $open[] = "{$who} {$status} ".$this->label($route, $list);
                }
            }
        }
        $this->assertSame([], $open);
        $this->theirs->delete();
        $this->callAs($this->owner, Router::getRoutes()->getByName('api.v1.supplier.businesses.show'), $this->business($this->theirs), [])->assertNotFound();
    }

    public function test_guests_and_the_wrong_role_are_refused_before_any_lookup(): void
    {
        $customerOnly = $this->user('customer', 'only-customer@example.test');
        $open = [];
        foreach ($this->routes() as [$route, $list]) {
            $address = $this->address($route, $list);
            $this->app['auth']->forgetGuards();
            $status = $this->json($route->methods()[0], $address)->getStatusCode();
            if ($status !== 401) {
                $open[] = "guest {$status} ".$this->label($route, $list);
            }
            if (str_starts_with($route->uri(), 'api/v1/supplier/')) {
                $status = $this->callAs($customerOnly, $route, $address, $this->bodyOf($route, $list))->getStatusCode();
                if ($status !== 403) {
                    $open[] = "customer {$status} ".$this->label($route, $list);
                }
            }
        }
        $this->assertSame([], $open);
    }

    /** The parts of a business that only its owner may use. A route added below one of these is owner-only too. */
    public function test_an_editor_cannot_pay_manage_the_team_or_verify(): void
    {
        $editor = User::query()->where('email', 'their-editor@example.test')->sole();
        $ownerOnly = '#/(billing/|featured-weeks|team/(?!leave)|decisions/|verification$|submit-for-review$)#';
        $open = [];
        $checked = 0;
        foreach ($this->routes() as [$route, $list]) {
            $isWrite = $route->methods()[0] !== 'GET' || str_ends_with($route->uri(), 'team/activity');
            if (! $isWrite || (! preg_match($ownerOnly, $route->uri()) && $route->getName() !== 'api.v1.supplier.businesses.destroy')) {
                continue;
            }
            $checked++;
            $status = $this->callAs($editor, $route, $this->address($route, $list), $this->bodyOf($route, $list))->getStatusCode();
            if (! in_array($status, [403, 404], true)) {
                $open[] = "{$status} ".$this->label($route, $list);
            }
        }
        $this->assertGreaterThan(14, $checked);
        $this->assertSame([], $open);
    }

    /**
     * What a suspended business may still do: take things back, look at pictures, run its team, answer credits (not shown while
     * it is suspended), keep private replies and ask for a review. `jobs.apply` gives back the lead it already had.
     */
    public function test_a_suspended_business_changes_nothing_else(): void
    {
        $this->theirs->forceFill(['status' => 'suspended'])->save();
        $done = [];
        foreach ($this->routes() as [$route, $list]) {
            if (! str_starts_with($route->uri(), 'api/v1/supplier/') || $route->methods()[0] === 'GET') {
                continue;
            }
            $response = $this->callAs($this->owner, $route, $this->address($route, $list), $this->bodyOf($route, $list));
            if ($response->isSuccessful()) {
                $done[] = Str::after((string) $route->getName(), 'api.v1.supplier.businesses.');
            }
        }
        $this->assertSame([
            'destroy', 'decisions.review', 'billing.withdraw', 'billing.pro-window', 'jobs.apply', 'leads.proposal.withdraw',
            'promo.templates.preview', 'promo.templates.events', 'promo.designs.destroy', 'replies.store', 'replies.update', 'replies.destroy',
            'quotations.draft', 'quotations.destroy', 'albums.collaborators.destroy', 'team.invites.store', 'team.invites.destroy',
            'team.members.destroy', 'collaborations.respond',
        ], $done);
    }

    public function test_a_business_that_is_not_public_is_a_404_on_every_public_address(): void
    {
        $routes = collect(Router::getRoutes()->getRoutes())->filter(fn (Route $route): bool => (bool) preg_match('#^(api/v1/)?(share/)?suppliers/\{#', $route->uri()));
        $this->assertGreaterThan(7, $routes->count());
        $shown = [];
        foreach (['published' => 200, 'suspended' => 404, 'draft' => 404] as $state => $expected) {
            $this->theirs->forceFill(['status' => $state])->save();
            foreach ($routes as $route) {
                $this->app['auth']->forgetGuards();
                $address = '/'.preg_replace('/\{[^}]+\}/', $this->theirs->slug, $route->uri());
                $status = $this->json($route->methods()[0], $address, ['contact_name' => 'Ana', 'consent' => true] + (str_ends_with($route->uri(), 'share-visits') ? ['ref' => 'share-rank'] : []))->getStatusCode();
                if ($expected === 200 ? $status === 404 : $status !== 404) {
                    $shown[] = "{$state} {$status} {$route->methods()[0]} {$route->uri()}";
                }
            }
        }
        $this->assertSame([], $shown);
    }

    /** Both ids are real and one of them is yours. */
    public function test_a_credit_is_not_reached_through_another_album(): void
    {
        $album = $this->actingAs($this->outsider)->postJson($this->business($this->mine).'/albums', ['title' => 'Mine'])->assertCreated()->json('data.id');
        $this->deleteJson($this->business($this->mine)."/albums/{$album}/collaborators/{$this->ids['collaborator']}")->assertNotFound();
        // Nor can the one who asks accept in the name of the credited business.
        $this->postJson($this->business($this->mine)."/collaborations/{$this->ids['collaborator']}/accept")->assertNotFound();
        $this->actingAs($this->owner)->postJson($this->business($this->theirs)."/collaborations/{$this->ids['collaborator']}/accept")->assertNotFound();
        $this->assertDatabaseHas('portfolio_album_collaborators', ['ulid' => $this->ids['collaborator'], 'status' => 'pending']);
    }

    public function test_records_of_someone_else_cannot_be_named_in_a_body(): void
    {
        $theirTask = $this->plan->tasks()->firstOrFail()->ulid;
        $theirBudgetItem = $this->plan->budgetItems()->firstOrFail()->ulid;
        $this->actingAs($this->outsider);
        $file = fn (): array => ['file' => UploadedFile::fake()->image('a.png'), 'category' => EventPlanDocumentCategory::cases()[0]->value];
        $upload = fn (array $more) => $this->post($this->on($this->myPlan, '/documents'), $file() + $more, ['Accept' => 'application/json']);
        $upload(['task' => $theirTask])->assertUnprocessable();
        $upload(['budget_item' => $theirBudgetItem])->assertUnprocessable();
        $this->assertSame(0, $this->myPlan->documents()->count());
        $this->postJson($this->on($this->myPlan, '/suppliers'), ['supplier' => $this->mine->slug, 'replaces' => $this->ids['plan.supplier']])->assertNotFound();
        $this->putJson($this->on($this->myPlan, '/tasks/order'), ['ids' => $this->plan->tasks()->pluck('ulid')->all()])->assertConflict();

        $this->postJson("/api/v1/me/event-requests/{$this->ids['event-requests']}/share-contact", ['consent' => true, 'supplier' => $this->theirs->slug])->assertNotFound();
        $this->getJson("/api/v1/me/event-requests?plan={$this->plan->ulid}")->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/me/inquiries?inquiry={$this->ids['inquiry']}")->assertOk()->assertJsonCount(0, 'data');

        $base = $this->business($this->mine);
        $this->getJson("{$base}/inquiries?inquiry={$this->ids['inquiry']}")->assertOk()->assertJsonCount(0, 'data');
        $this->patchJson("{$base}/portfolio/reorder", ['items' => [$this->ids['item']]])->assertUnprocessable();
        $this->patchJson("{$base}/albums/reorder", ['albums' => [$this->ids['album']]])->assertUnprocessable();
        $this->postJson("{$base}/team/transfer", ['user' => $this->owner->ulid, 'confirm_name' => 'My Studio'])->assertUnprocessable();
        $this->assertTrue($this->mine->members()->whereKey($this->outsider->id)->wherePivot('role', 'owner')->exists());
    }

    /** Removing an administrator already closes the links they made; taking the right away must do the same. */
    public function test_links_made_by_an_administrator_stop_working_when_they_lose_the_right(): void
    {
        $manager = $this->planMember($this->plan, 'administrator', 'manager@example.test');
        $friend = $this->user('customer', 'friend@example.test');
        $url = $this->actingAs($manager)->postJson($this->on($this->plan, '/invites'), ['email' => $friend->email, 'role' => 'editor'])->assertCreated()->json('invite_url');
        $member = $this->plan->members()->where('user_id', $manager->id)->sole();
        $this->actingAs($this->customer)->patchJson($this->on($this->plan, "/members/{$member->ulid}"), ['role' => 'viewer'])->assertOk();

        $this->actingAs($friend)->postJson('/api/v1/event-plan-invites/'.Str::afterLast($url, '/').'/accept')->assertStatus(410);
        $this->getJson($this->on($this->plan, '/guests'))->assertNotFound();
    }

    /** Deleting a suspended business and starting again must not hide the suspension from the admin who reviews the new one. */
    public function test_a_suspended_business_cannot_lose_its_history_by_being_deleted_and_made_again(): void
    {
        $page = 'https://www.facebook.com/their.studio.kabankalan';
        $this->theirs->forceFill(['status' => 'suspended', 'facebook_url' => $page])->save();
        $this->actingAs($this->owner)->deleteJson($this->business($this->theirs), ['confirm_name' => 'Their Studio']);
        $again = $this->postJson('/api/v1/supplier/businesses', ['name' => 'Their Studio', 'facebook_url' => $page])->assertCreated()->json('data.id');

        $hints = app(SupplierVerificationService::class)->sharedContacts(Supplier::query()->where('ulid', $again)->sole());
        $this->assertContains($this->theirs->ulid, array_column($hints, 'id'));
    }
}
