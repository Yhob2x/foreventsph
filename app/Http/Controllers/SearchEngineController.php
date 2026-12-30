<?php

namespace App\Http\Controllers;

use App\Models\EventGuide;
use App\Models\EventPlanTemplate;
use App\Models\Location;
use App\Models\MonthlyRanking;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPackage;
use App\Services\Discovery\LandingPages;
use App\Services\Rankings\SupplierRankingService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Response;

/** What search engines read (WP-9.5). `app.search_engines` opens this and the robots tag of the pages (app.blade.php) together. */
class SearchEngineController extends Controller
{
    public function robots(): Response
    {
        $lines = config('app.search_engines')
            // Nothing is closed here: pages load their content from /api, and private pages carry noindex, which must be readable.
            ? ['User-agent: *', 'Disallow:', '', 'Sitemap: '.url('/sitemap.xml')]
            : ['# foreventsPh is not launched yet, so only Facebook may read pages, for link previews (docs/DEPLOYMENT.md, launch checklist).', 'User-agent: facebookexternalhit', 'Disallow:', '', 'User-agent: *', 'Disallow: /'];

        return response(implode("\n", $lines)."\n", 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    /**
     * Public pages only, by the rules of the pages themselves (BR-001, BR-004): businesses anyone can see, categories and
     * places with at least one of them, a service in a town with enough of them, listed event plans, guides and published months.
     * shortcut: one file holds 50,000 addresses, split it into a sitemap index before that many businesses and plans exist.
     */
    public function sitemap(SupplierRankingService $rankings): Response
    {
        $eligible = fn (Builder $q) => $q->publiclyEligible();
        $slugs = fn (string $path, Builder $query) => $query->orderBy('id')->pluck('slug')->map(fn (string $slug) => $path.rawurlencode($slug));

        // Asked per open place, so by the rule of the page itself.
        $places = Location::query()->active()->orderBy('id')->get()->map(fn (Location $place) => [$place, LandingPages::services($place)])->filter(fn (array $row) => $row[1]->isNotEmpty());
        $minimum = LandingPages::minimum();
        $plans = $slugs('/event-plans/', EventPlanTemplate::query()->listed());
        $guides = $slugs('/guides/', EventGuide::query()->published());

        $paths = collect(['/', '/about', '/contact', '/help', '/event-planner', '/terms', '/privacy'])
            ->concat($plans->isEmpty() ? [] : $plans->prepend('/event-plans'))
            ->concat(SupplierPackage::query()->listedFullEvent()->exists() ? ['/full-packages'] : [])
            ->concat($rankings->hub()['lists'] === [] ? [] : ['/rankings'])
            ->concat($slugs('/categories/', SupplierCategory::query()->active()->whereHas('suppliers', $eligible)))
            ->concat($places->map(fn (array $row) => '/locations/'.rawurlencode($row[0]->slug)))
            ->concat($places->filter(fn (array $row) => $row[0]->isTown())->flatMap(fn (array $row) => $row[1]->where('businesses', '>=', $minimum)
                ->map(fn (array $service) => '/locations/'.rawurlencode($row[0]->slug).'/'.rawurlencode($service['slug']))))
            ->concat($guides->isEmpty() ? [] : $guides->prepend('/guides'))
            ->concat($slugs('/suppliers/', Supplier::query()->publiclyEligible()))
            ->concat(MonthlyRanking::query()->whereNotNull('published_at')->orderBy('month')->pluck('month')->map(fn (string $month) => "/best-of/{$month}"));

        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n".'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n"
            .$paths->map(fn (string $path) => '<url><loc>'.e(url($path)).'</loc></url>')->implode("\n")."\n</urlset>\n";

        return response($xml, 200, ['Content-Type' => 'application/xml; charset=UTF-8']);
    }
}
