<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Prunable models, e.g. PortfolioView de-duplication rows (WP-2.3). Runs once hosting has a scheduler.
Schedule::command('model:prune')->daily()->withoutOverlapping();
