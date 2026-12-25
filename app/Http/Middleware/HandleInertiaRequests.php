<?php

namespace App\Http\Middleware;

use App\Models\EventGuide;
use App\Models\Location;
use Illuminate\Http\Request;
use Inertia\Middleware;

/**
 * Inertia root (ADR-0007). Pages load the signed-in user from GET /api/v1/me (hybrid loading),
 * so no user data is shared as props.
 */
class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    /** Two facts every public page needs: where foreventsPh is open, and whether there are guides to link to. Without the database the error page still shows. */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'market' => fn () => Location::marketName(),
            'hasGuides' => fn () => rescue(fn () => EventGuide::query()->published()->exists(), false),
        ];
    }
}
