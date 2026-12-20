<?php

use App\Http\Controllers\SharePreviewController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web routes
|--------------------------------------------------------------------------
|
| foreventsPh's user interface is the separate React application
| (foreventsph-frontend). This Laravel app exposes no Blade pages; the
| root URL only identifies the service.
|
*/

Route::get('/', fn () => response()->json([
    'service' => 'foreventsPh API',
    'api' => url('/api/v1'),
]));

// Link previews for social sharing: Open Graph tags for crawlers, then a redirect to the React page.
Route::get('/share/suppliers/{supplier:slug}', [SharePreviewController::class, 'supplier'])
    ->middleware('throttle:60,1')
    ->name('share.supplier');
