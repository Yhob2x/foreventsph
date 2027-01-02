<?php

namespace App\Http\Controllers;

use App\Enums\CategoryPresentation;
use App\Enums\EventPlanVisibility;
use App\Enums\PortfolioItemType;
use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Http\Controllers\Api\Taxonomy\CategoryController;
use App\Http\Controllers\Api\Taxonomy\LocationController;
use App\Models\EventGuide;
use App\Models\EventPlanTemplate;
use App\Models\EventType;
use App\Models\Location;
use App\Models\MonthlyRanking;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierSlugRedirect;
use App\Services\Discovery\HomeHero;
use App\Services\Discovery\LandingPages;
use App\Services\EventPlans\EventPlanSnapshot;
use App\Services\Rankings\MonthlyRankingService;
use App\Services\Rankings\SupplierRankingService;
use App\Services\Suppliers\ShareCardService;
use App\Support\Media\ImageSrcset;
use App\Support\ShareCards\CardCanvas;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Public and signed-in pages (ADR-0007). Pages load their data from /api/v1 in the browser (hybrid loading);
 * these actions only check that the page exists and render its meta tags for search engines and link previews.
 * The public pages reuse the API's show actions, so they 404 exactly when the API does.
 * `preload` names the API requests a page starts with, written exactly as the page asks for them (resources/js/lib),
 * so the browser sends them while the scripts still load.
 */
class PageController extends Controller
{
    /** An old profile address leads to the current one (BR-007), with its query (`?photo=`). */
    public static function movedSupplier(Request $request): RedirectResponse
    {
        $supplier = Supplier::query()->publiclyEligible()
            ->whereIn('id', SupplierSlugRedirect::query()->where('old_slug', (string) $request->route('supplier'))->select('supplier_id'))->first();
        abort_if($supplier === null, 404);

        return redirect()->route((string) $request->route()->getName(), ['supplier' => $supplier->slug, ...$request->query()], 301);
    }

    public function home(Request $request, SupplierRankingService $rankings, HomeHero $hero): Response
    {
        // Last month's "Best of the month" link, only once it is published.
        $ranking = MonthlyRanking::query()->where('month', MonthlyRankingService::previousMonth())->whereNotNull('published_at')->first(['month', 'title']);

        // The first photo of "Best of foreventsPh", by the feed's own rule: the row's place is held only when there is one.
        $pick = PortfolioItem::query()->whereNotNull('curated_at')->where('item_type', PortfolioItemType::Image)->publiclyVisible()
            ->with('mediaAsset')->orderByDesc('curated_at')->orderByDesc('id')->first();
        $hasPicks = $pick !== null;
        // A filter or another view starts with other requests.
        $plain = $request->query() === [];
        $market = Location::marketName();

        return Inertia::render('home', ['heroSlides' => auth()->check() ? [] : array_values(array_filter($hero->slides(), fn (array $slide) => $slide['enabled'])),
            'heroPhotos' => auth()->check() ? [] : array_slice(array_column($hero->photos(), 'url'), 0, HomeHero::MAX_PHOTOS),
            'bestOfMonth' => $ranking?->only(['month', 'title']), 'signedIn' => auth()->check(), 'hasPicks' => $hasPicks, 'hasRankings' => $rankings->hub()['lists'] !== [],
            // A row of one or two would look like an empty shop.
            'hasNew' => Supplier::query()->publiclyEligible()->where('published_at', '>=', now()->subDays(60))->count() >= 4])->withViewData('meta', [
                'title' => "foreventsPh | Event suppliers in {$market}",
                'description' => "Discover event suppliers, portfolios, services and packages in {$market}.",
                'url' => url('/'),
            ])->withViewData('firstPhoto', $plain ? ImageSrcset::from($pick?->mediaAsset?->variants) : null)->withViewData('preload', ! $plain ? [] : array_values(array_filter([
                $hasPicks ? '/api/v1/portfolio?curated=1&per_page=12' : null,
                // A signed-in visitor's feed waits for their topics.
                auth()->check() ? null : '/api/v1/portfolio?per_page=24',
                '/api/v1/categories',
            ])));
    }

    public function about(): Response
    {
        return Inertia::render('about')->withViewData('meta', [
            'title' => 'About | foreventsPh',
            'description' => 'foreventsPh helps people planning events find local event suppliers in '.Location::marketName().', see their work and contact them directly.',
            'url' => url('/about'),
        ]);
    }

    /** Pages whose text never changes: the component, the title the page itself sets (usePageTitle), and the description for search results and shared links. */
    public function fixed(Request $request): Response
    {
        $market = Location::marketName();
        [$component, $title, $description, $public] = match ($request->route()?->getName()) {
            'contact' => ['contact', 'Contact', 'Ask foreventsPh a question, report a problem or send us a suggestion.', true],
            'help' => ['help', 'Help', 'Answers for people planning an event and for event suppliers on foreventsPh, and a way to ask us.', true],
            'terms' => ['terms', 'Terms of Use', 'The rules for using foreventsPh, for customers and event suppliers.', true],
            'privacy' => ['privacy', 'Privacy Notice', 'What personal data foreventsPh collects, why, who sees it and how long it is kept.', true],
            'sign-in' => ['auth/sign-in', 'Sign in', "Save suppliers, ask for offers and plan your event in {$market}.", false],
            'supplier.login' => ['supplier/login', 'Supplier sign in', 'Sign in to your business on foreventsPh.', false],
            'supplier.register' => ['supplier/login', 'List your business', "Show your work to people planning events in {$market} and get their inquiries. Listing your business is free.", false],
        };

        // Only a page with an address may be found in search engines (app.blade.php).
        return Inertia::render($component)->withViewData('meta', [
            'title' => "{$title} | foreventsPh", 'description' => $description, ...($public ? ['url' => $request->url()] : []),
        ]);
    }

    public function fullPackages(): Response
    {
        return Inertia::render('public/full-packages')->withViewData('meta', [
            'title' => 'Full event packages | foreventsPh',
            'description' => 'Hire one organizer for your whole event in Negros. One price, one person in charge of all suppliers.',
            'url' => url('/full-packages'),
        ]);
    }

    public function eventPlanner(): Response
    {
        return Inertia::render('public/event-planner')->withViewData('meta', [
            'title' => 'Event planner | foreventsPh',
            'description' => 'Plan your event in one place: a checklist, a budget, a timeline and suppliers that serve your town in Negros.',
            'url' => url('/event-planner'),
        ]);
    }

    public function eventPlans(): Response
    {
        return Inertia::render('public/event-plans')->withViewData('meta', [
            'title' => 'Discover event plans | foreventsPh',
            'description' => 'Browse event plans other people shared, and use one as the start of your own.',
            'url' => url('/event-plans'),
        ]);
    }

    /** 404s exactly when the API does. An unlisted plan is for people with the link, so search engines are told to skip it. */
    public function eventPlan(string $slug): \Symfony\Component\HttpFoundation\Response
    {
        $plan = EventPlanTemplate::query()->viewable()->where('slug', $slug)->with(['eventType', 'location'])->firstOrFail();
        $cover = $plan->cover_portfolio_item_id === null ? null : EventPlanSnapshot::photos([$plan->cover_portfolio_item_id])->first();
        $where = $plan->location === null ? '' : " in {$plan->location->name}";

        $response = Inertia::render('public/event-plan', ['slug' => $plan->slug])->withViewData('meta', [
            'title' => "{$plan->title} | Event plan | foreventsPh",
            'description' => "{$plan->eventType->name} plan{$where}, shared by {$plan->creator_name}. Use it as the start of your own plan.",
            'url' => url('/event-plans/'.rawurlencode($plan->slug)),
        ] + ($cover === null ? [] : ['image' => url($cover['url']), 'image_alt' => $cover['alt_text'] ?: "Cover photo of {$plan->title}"]))->toResponse(request());
        if ($plan->visibility === EventPlanVisibility::Unlisted) {
            $response->headers->set('X-Robots-Tag', 'noindex');
        }

        return $response;
    }

    public function newEventPlan(): Response
    {
        return Inertia::render('account-plan-new', [
            'eventTypes' => EventType::query()->active()->orderBy('sort_order')->orderBy('name')->get(['slug', 'name'])->map->only(['slug', 'name'])->all(),
        ]);
    }

    public function category(Request $request, SupplierCategory $category): Response
    {
        $data = app(CategoryController::class)->show($category)->resolve($request);

        return Inertia::render('public/category', ['slug' => $category->slug, 'category' => $data])->withViewData('meta', [
            'title' => "{$data['name']} event suppliers | foreventsPh",
            'description' => 'Browse published '.mb_strtolower($data['name']).' suppliers and portfolios in '.Location::marketName().'.',
            'url' => url('/categories/'.rawurlencode($category->slug)),
            // Menu and catalog categories open on Suppliers, not on the photos (category.tsx).
        ])->withViewData('preload', $request->query() !== [] || in_array($category->presentation, [CategoryPresentation::Menu, CategoryPresentation::Catalog], true)
            ? [] : ['/api/v1/portfolio?category='.rawurlencode($category->slug).'&per_page=24']);
    }

    public function location(Request $request, Location $location): Response
    {
        $data = app(LocationController::class)->show($location)->resolve($request);

        return Inertia::render('public/location', ['slug' => $location->slug, 'location' => $data, 'services' => $location->isTown() ? LandingPages::services($location) : []])->withViewData('meta', [
            'title' => "Event suppliers in {$data['name']} | foreventsPh",
            'description' => "Browse published event suppliers serving {$data['name']}.",
            'url' => url('/locations/'.rawurlencode($location->slug)),
            'noindex' => LandingPages::businesses($location) === 0,
        ])->withViewData('preload', $request->query() !== [] ? [] : ['/api/v1/suppliers?location='.rawurlencode($location->slug).'&page=1&per_page=12']);
    }

    /** One service in one town (WP-5.2). It opens for every open town and active category; search engines get it from LandingPages::minimum(). */
    public function townService(Request $request, Location $location, SupplierCategory $category): Response
    {
        abort_unless($location->is_active && $location->isTown() && $category->is_active, 404);
        $businesses = LandingPages::services($location)->firstWhere('slug', $category->slug)['businesses'] ?? 0;
        $service = mb_strtolower($category->name);
        $address = '/locations/'.rawurlencode($location->slug).'/'.rawurlencode($category->slug);

        return Inertia::render('public/town-service', [
            'location' => $location->only(['slug', 'name']),
            'category' => ['slug' => $category->slug, 'name' => $category->name, 'presentation' => $category->presentation->value],
        ])->withViewData('meta', [
            'title' => "{$category->name} in {$location->name} | foreventsPh",
            'description' => "See the work, packages and prices of {$service} suppliers that serve {$location->name}, and contact them directly.",
            'url' => url($address),
            'noindex' => $businesses < LandingPages::minimum(),
        ])->withViewData('preload', $request->query() !== [] || in_array($category->presentation, [CategoryPresentation::Menu, CategoryPresentation::Catalog], true)
            ? [] : ['/api/v1/portfolio?category='.rawurlencode($category->slug).'&location='.rawurlencode($location->slug).'&per_page=24']);
    }

    /** shortcut: all guides on one page, add paging before there are hundreds. */
    public function guides(): Response
    {
        $guides = EventGuide::query()->published()->with(['eventType', 'category', 'location'])->orderByDesc('published_at')->orderByDesc('id')->get();

        return Inertia::render('public/guides', ['guides' => $guides->map(self::guideCard(...))])->withViewData('meta', [
            'title' => 'Event guides | foreventsPh',
            'description' => 'Guides for planning an event in Negros, with suppliers that can help.',
            'url' => url('/guides'),
            'noindex' => $guides->isEmpty(),
        ]);
    }

    public function guide(Request $request, string $slug): Response
    {
        $guide = EventGuide::query()->published()->with(['eventType', 'category', 'location'])->where('slug', $slug)->firstOrFail();
        $card = self::guideCard($guide);
        $suppliers = app(SupplierDiscoveryController::class)->shown(array_filter([
            'category' => $card['category']['slug'] ?? null, 'location' => $card['location']['slug'] ?? null, 'event' => $card['event_type']['slug'] ?? null, 'per_page' => 3,
        ]))->toResponse($request)->getData(true);

        return Inertia::render('public/guide', ['guide' => $card + ['body' => $guide->body], 'suppliers' => ['data' => $suppliers['data'], 'total' => $suppliers['meta']['total']]])->withViewData('meta', [
            'title' => "{$guide->title} | foreventsPh",
            'description' => $guide->summary,
            'url' => url('/guides/'.rawurlencode($guide->slug)),
        ])->withViewData('facts', [
            '@context' => 'https://schema.org', '@type' => 'Article', 'headline' => $guide->title, 'description' => $guide->summary,
            'datePublished' => $guide->published_at->toIso8601String(), 'dateModified' => max($guide->published_at, $guide->updated_at)->toIso8601String(),
            'publisher' => ['@type' => 'Organization', 'name' => 'foreventsPh', 'url' => url('/')],
        ]);
    }

    /** @return array<string, mixed> */
    private static function guideCard(EventGuide $guide): array
    {
        // A category, town or event type that was closed later is left out: its page is gone.
        $link = fn ($item) => $item?->is_active ? $item->only(['slug', 'name']) : null;

        return [
            ...$guide->only(['slug', 'title', 'summary']),
            'event_type' => $link($guide->eventType), 'category' => $link($guide->category), 'location' => $link($guide->location),
            'updated_at' => max($guide->published_at, $guide->updated_at)->toIso8601String(),
        ];
    }

    public function supplier(Request $request, Supplier $supplier, ShareCardService $cards, SupplierRankingService $rankings): Response
    {
        $data = app(SupplierDiscoveryController::class)->show($supplier)->resolve($request);

        // Opened from a shared link: keep the visitor with more suppliers from the same ranking list (owner request 2026-12-24).
        $more = null;
        if (RankingController::shareRef($request) !== null) {
            $list = $request->query('list');
            $list = is_string($list) && isset(SupplierRankingService::LISTS[$list]) ? $list : null;
            $category = $list !== null && is_string($request->query('category'))
                ? SupplierCategory::query()->active()->where('slug', $request->query('category'))->first() : null;
            $town = $list !== null && is_string($request->query('town')) ? SupplierRankingService::town($request->query('town')) : null;
            $more = $rankings->moreLike($supplier, $list, $category, $town);
        }

        $town = $supplier->baseLocation?->name;

        return Inertia::render('public/supplier', ['slug' => $data['slug'], 'more' => $more])->withViewData('meta', [
            'title' => "{$data['name']} | Event supplier".($town === null ? '' : " in {$town}").' | foreventsPh',
            'description' => Str::limit(trim((string) ($data['tagline'] ?: $data['description'] ?: "View {$data['name']}'s public services, packages and portfolio.")), 200),
            'url' => url('/suppliers/'.rawurlencode($data['slug'])),
            'image' => $cards->imageUrl($supplier, $cards->card($supplier)),
            'image_width' => CardCanvas::WIDTH,
            'image_height' => CardCanvas::HEIGHT,
            'image_alt' => "{$data['name']} on foreventsPh",
        ])->withViewData('facts', self::facts($data, $cards->imageUrl($supplier, $cards->card($supplier))))->withViewData('preload', ['/api/v1/suppliers/'.rawurlencode($data['slug'])])
            // The cover, at the width the page shows it (profile-layout.tsx).
            ->withViewData('firstPhoto', $data['cover_srcset'])->withViewData('firstPhotoSizes', '100vw');
    }

    /**
     * The business in schema.org terms. Without ratings (BR-263: only from real reviews), and without phone or email, which
     * the page shows but this would hand to address collectors.
     *
     * @param  array<string, mixed>  $data  the public profile
     * @return array<string, mixed>
     */
    private static function facts(array $data, string $image): array
    {
        $town = $data['base_location'];

        return array_filter([
            '@context' => 'https://schema.org',
            '@type' => 'LocalBusiness',
            'name' => $data['name'],
            'url' => url('/suppliers/'.rawurlencode($data['slug'])),
            'description' => $data['tagline'] ?: $data['description'],
            'image' => $image,
            'logo' => $data['logo_url'] === null ? null : url($data['logo_url']),
            'keywords' => collect($data['categories'])->pluck('name')->implode(', '),
            'address' => $town === null ? null : array_filter([
                '@type' => 'PostalAddress', 'addressLocality' => $town['name'], 'addressRegion' => $town['parent']['name'] ?? null, 'addressCountry' => 'PH',
            ]),
            'areaServed' => collect($data['service_areas'])->pluck('name')->all(),
            'sameAs' => array_values(array_filter(Arr::only($data['contact'], ['facebook', 'instagram', 'tiktok', 'website']))),
        ]);
    }

    /** The supplier's own profile. A bookmark with an older link name leads to the same business, not to their first one. */
    public function business(Request $request, string $slug, ?string $tab = null): Response|RedirectResponse
    {
        $businesses = $request->user()->suppliers;
        if (! $businesses->contains('slug', $slug)) {
            $moved = $businesses->firstWhere('id', SupplierSlugRedirect::query()->where('old_slug', $slug)->value('supplier_id'));
            if ($moved !== null) {
                return redirect()->route('supplier.business', ['slug' => $moved->slug, 'tab' => $tab, ...$request->query()]);
            }
        }

        if ($tab === 'preview') {
            return Inertia::render('public/supplier', ['slug' => $slug, 'preview' => ($businesses->firstWhere('slug', $slug) ?? abort(404))->ulid]);
        }

        return Inertia::render('supplier/profile', ['slug' => $slug, 'tab' => $tab]);
    }

    /** Older supplier addresses (/supplier, /supplier/inquiries, …) open that tab of the supplier's own profile. */
    public function supplierTab(Request $request, string $tab): RedirectResponse
    {
        $businesses = $request->user()->suppliers;
        $active = $businesses->firstWhere('ulid', $request->query('business')) ?? $businesses->first();

        if ($active === null) {
            return redirect('/supplier/profile');
        }

        $query = $request->getQueryString();

        return redirect("/supplier/{$active->slug}/{$tab}".($query ? "?{$query}" : ''));
    }
}
