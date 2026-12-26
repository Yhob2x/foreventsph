<?php

namespace App\Http\Middleware;

use App\Models\EventGuide;
use App\Models\EventPlanTemplate;
use App\Models\Location;
use App\Models\SupplierPackage;
use App\Services\Support\SupportService;
use Illuminate\Http\Request;
use Inertia\Middleware;

/**
 * Inertia root (ADR-0007). Pages load the signed-in user from GET /api/v1/me (hybrid loading),
 * so no user data is shared as props.
 */
class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    /** What the menus of every public page need: where foreventsPh is open, and which pages have something to show. Without the database the error page still shows. */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'market' => fn () => Location::marketName(),
            'hasGuides' => fn () => rescue(fn () => EventGuide::query()->published()->exists(), false),
            'hasEventPlans' => fn () => rescue(fn () => EventPlanTemplate::query()->listed()->exists(), false),
            // A visitor has no bell, so the Help link says it (WP-9.15). Asks the database only for a browser with a chat.
            'helpAnswered' => fn () => $request->hasCookie(SupportService::COOKIE) && $request->user() === null
                && rescue(fn () => SupportService::threadOf($request)?->messages()->where('from_admin', true)->whereNull('read_at')->exists() ?? false, false),
            'hasFullPackages' => fn () => rescue(fn () => SupplierPackage::query()->listedFullEvent()->exists(), false),
        ];
    }
}
