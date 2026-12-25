<?php

namespace App\Console\Commands;

use App\Services\Analytics\ResponseRate;
use App\Support\LocalDate;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Nightly (WP-3.5): `suppliers.views_30d` = profile views over the trailing 30 days (Asia/Manila; BR-096/BR-271,
 * "Most viewed"), and the response rate over the trailing 90 days with its sample (BR-275). Never touches
 * `updated_at` or `last_activity_at`.
 */
class RefreshSupplierViews extends Command
{
    protected $signature = 'suppliers:refresh-views';

    protected $description = 'Refresh each supplier\'s 30-day profile views and 90-day response rate';

    public function handle(): int
    {
        $today = LocalDate::now()->startOfDay();
        $views = DB::table('supplier_daily_stats')
            ->whereBetween('stat_date', [$today->copy()->subDays(29)->toDateString(), $today->toDateString()])
            ->groupBy('supplier_id')
            ->selectRaw('supplier_id, SUM(profile_views) - SUM(featured_views) AS total')
            ->pluck('total', 'supplier_id');
        $rates = ResponseRate::bySupplier(now()->subDays(ResponseRate::WINDOW_DAYS));

        $changed = 0;
        DB::table('suppliers')->whereNull('deleted_at')->select(['id', 'views_30d', 'response_rate', 'response_sample'])
            ->chunkById(500, function ($suppliers) use ($views, $rates, &$changed) {
                foreach ($suppliers as $supplier) {
                    $sample = $rates[$supplier->id]['sample'] ?? 0;
                    $next = [
                        'views_30d' => (int) ($views[$supplier->id] ?? 0),
                        'response_rate' => ResponseRate::rate($rates[$supplier->id]['responded'] ?? 0, $sample),
                        'response_sample' => $sample,
                    ];
                    $current = [
                        'views_30d' => (int) $supplier->views_30d,
                        'response_rate' => $supplier->response_rate === null ? null : round((float) $supplier->response_rate, 4),
                        'response_sample' => (int) $supplier->response_sample,
                    ];
                    if ($next !== $current) {
                        DB::table('suppliers')->where('id', $supplier->id)->update($next);
                        $changed++;
                    }
                }
            });

        $this->info("Refreshed {$changed} supplier(s).");

        return self::SUCCESS;
    }
}
