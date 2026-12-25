<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Services\Analytics\MarketReport;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Market report (WP-5.4). A download is recorded in the audit log. */
class MarketReportController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => MarketReport::build(self::days($request))]);
    }

    public function csv(Request $request, AuditLogger $audit): StreamedResponse
    {
        $days = self::days($request);
        $rows = MarketReport::rows($days);
        $audit->record('market_report.exported', $request->user(), changes: ['days' => $days]);

        return response()->streamDownload(function () use ($rows): void {
            $out = fopen('php://output', 'w');
            foreach ($rows as $row) {
                fputcsv($out, $row, escape: '');
            }
            fclose($out);
        }, 'foreventsph-market-'.LocalDate::today().'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private static function days(Request $request): int
    {
        return (int) ($request->validate(['days' => ['sometimes', 'integer', Rule::in([30, 90])]])['days'] ?? 30);
    }
}
