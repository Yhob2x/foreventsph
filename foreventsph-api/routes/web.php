<?php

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
