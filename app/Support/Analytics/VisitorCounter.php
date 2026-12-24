<?php

namespace App\Support\Analytics;

use App\Models\User;
use App\Support\VisitorAddress;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Shared pieces of the view counters (WP-2.3 photo views, WP-2.8 profile views and Messenger opens):
 * the keyed daily visitor hash (nothing raw is stored) and the supplier_daily_stats increment.
 */
final class VisitorCounter
{
    // Detectable crawlers and preview fetchers (BR-270). shortcut: substring list, upgrade if bot traffic shows up in the numbers.
    private const BOT_PATTERN = '/bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|embedly|preview|headless|lighthouse|curl|wget|python-requests|axios\/|go-http-client/i';

    public static function hash(Request $request, ?User $user, string $day): string
    {
        // Guests by address only: the user agent is chosen by the client, so keying on it let one IP count as many
        // visitors. shortcut: guests behind one shared IP (mobile carrier NAT) count once a day; fine for sorts.
        $visitor = $user ? 'u'.$user->id : 'ip|'.VisitorAddress::of($request);

        return hash('sha256', config('app.key').'|'.$day.'|'.$visitor);
    }

    public static function isBot(Request $request): bool
    {
        $agent = (string) $request->userAgent();

        return $agent === '' || preg_match(self::BOT_PATTERN, $agent) === 1;
    }

    /** Atomic `column = column + 1` on today's row (insert or update; MySQL/MariaDB and SQLite). */
    public static function incrementDaily(int $supplierId, string $column, string $day): void
    {
        $now = now();
        DB::table('supplier_daily_stats')->upsert(
            ['supplier_id' => $supplierId, 'stat_date' => $day, $column => 1, 'created_at' => $now, 'updated_at' => $now],
            ['supplier_id', 'stat_date'],
            [$column => DB::raw($column.' + 1'), 'updated_at' => $now],
        );
    }
}
