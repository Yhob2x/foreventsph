<?php

namespace App\Http\Controllers;

use App\Enums\LocationType;
use App\Models\EventPlanTemplate;
use App\Models\Location;
use App\Models\MonthlyRanking;
use App\Models\Supplier;
use App\Models\SupplierCategory;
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
            : ['# foreventsPh is not launched yet, so nothing may be crawled (docs/DEPLOYMENT.md, launch checklist).', 'User-agent: *', 'Disallow: /'];

        return response(implode("\n", $lines)."\n", 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    /**
     * Public pages only, by the rules of the pages themselves (BR-001, BR-004): businesses anyone can see, categories and
     * places with at least one of them, listed event plans and published months.
     * shortcut: one file holds 50,000 addresses, split it into a sitemap index before that many businesses and plans exist.
     */
    public function sitemap(): Response
    {
        $eligible = fn (Builder $q) => $q->publiclyEligible();
        $slugs = fn (string $path, Builder $query) => $query->orderBy('id')->pluck('slug')->map(fn (string $slug) => $path.rawurlencode($slug));

        $paths = collect(['/', '/about', '/contact', '/event-planner', '/event-plans', '/full-packages', '/rankings', '/terms', '/privacy'])
            ->concat($slugs('/categories/', SupplierCategory::query()->active()->whereHas('suppliers', $eligible)))
            // A province page also shows the businesses of its towns.
            ->concat($slugs('/locations/', Location::query()->active()->where(fn (Builder $q) => $q->whereHas('suppliers', $eligible)
                ->orWhere(fn (Builder $p) => $p->where('type', LocationType::Province)
                    ->whereHas('children', fn (Builder $c) => $c->active()->whereHas('suppliers', $eligible))))))
            ->concat($slugs('/suppliers/', Supplier::query()->publiclyEligible()))
            ->concat($slugs('/event-plans/', EventPlanTemplate::query()->listed()))
            ->concat(MonthlyRanking::query()->whereNotNull('published_at')->orderBy('month')->pluck('month')->map(fn (string $month) => "/best-of/{$month}"));

        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n".'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n"
            .$paths->map(fn (string $path) => '<url><loc>'.e(url($path)).'</loc></url>')->implode("\n")."\n</urlset>\n";

        return response($xml, 200, ['Content-Type' => 'application/xml; charset=UTF-8']);
    }
}
