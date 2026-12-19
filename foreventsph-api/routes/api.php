<?php

use App\Http\Controllers\Api\Auth\EmailVerificationController;
use App\Http\Controllers\Api\Auth\PasswordResetController;
use App\Http\Controllers\Api\Auth\RegisterController;
use App\Http\Controllers\Api\Auth\SessionController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\MeController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| foreventsPh REST API
|--------------------------------------------------------------------------
|
| Every route is versioned under /api/v1. Breaking changes require a new
| version prefix and an entry in docs/API_DOCUMENTATION.md.
|
*/

Route::prefix('v1')
    ->name('api.v1.')
    ->middleware('throttle:api')
    ->group(function () {
        Route::get('/health', HealthController::class)->name('health');

        Route::prefix('auth')->name('auth.')->group(function () {
            Route::post('/register', RegisterController::class)->middleware('throttle:register')->name('register');
            Route::post('/login', [SessionController::class, 'store'])->middleware('throttle:login')->name('login');
            Route::post('/forgot-password', [PasswordResetController::class, 'forgot'])->middleware('throttle:password-reset')->name('password.forgot');
            Route::post('/reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:password-reset')->name('password.reset');
            Route::get('/email/verify/{user}/{hash}', [EmailVerificationController::class, 'verify'])
                ->middleware(['signed', 'throttle:verification-resend'])->name('verification.verify');

            Route::middleware(['auth:sanctum', 'active'])->group(function () {
                Route::post('/logout', [SessionController::class, 'destroy'])->name('logout');
                Route::post('/email/verification-notification', [EmailVerificationController::class, 'resend'])
                    ->middleware('throttle:verification-resend')->name('verification.send');
            });
        });

        Route::middleware(['auth:sanctum', 'active'])->group(function () {
            Route::get('/me', MeController::class)->name('me');
        });
    });
