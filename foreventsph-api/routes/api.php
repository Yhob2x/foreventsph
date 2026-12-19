<?php

use App\Http\Controllers\Api\HealthController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| foreventsPh REST API
|--------------------------------------------------------------------------
|
| Every route is versioned under /api/v1. Breaking changes require a new
| version prefix and an entry in documentation/api-documentation.md.
|
*/

Route::prefix('v1')
    ->name('api.v1.')
    ->middleware('throttle:api')
    ->group(function () {
        Route::get('/health', HealthController::class)->name('health');
    });
