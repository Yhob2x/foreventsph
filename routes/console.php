<?php

use App\Models\Supplier;
use App\Services\Suppliers\ProfileCompleteness;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Prunable models, e.g. PortfolioView de-duplication rows (WP-2.3). Runs once hosting has a scheduler.
Schedule::command('model:prune')->daily()->withoutOverlapping();

// Recomputes every stored completeness score after its rules change (subscription audit R4, 2026-12-24).
Artisan::command('suppliers:refresh-completeness', function (ProfileCompleteness $completeness) {
    // Not refresh(): that also marks the supplier active, and a rule change is not supplier activity.
    Supplier::query()->each(fn (Supplier $supplier) => $supplier
        ->forceFill(['completeness_score' => $completeness->evaluate($supplier)['score']])->saveQuietly());
    $this->info('Completeness scores recomputed.');
})->purpose('Recompute every supplier completeness score');
