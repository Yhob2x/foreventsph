<?php

namespace App\Services\Analytics;

use App\Enums\LocationType;
use App\Models\Location;
use App\Services\Discovery\LandingPages;
use App\Support\Discovery\SearchText;
use App\Support\LocalDate;
use Illuminate\Support\Facades\DB;

/**
 * Whether another Negros town may open (WP-5.5, BR-046, MASTER_BLUEPRINT §20.4), from recorded figures. The order of
 * towns stays the owner's decision (OD-19). Not recorded, so not judged here: costs, time to review suppliers, and how
 * many businesses there were in earlier months.
 */
final class TownReadiness
{
    /** The first town; its own reopening needs no gate. */
    public const HOME = 'kabankalan-city';

    private const BUSINESSES = 30;

    private const SERVICES = 6;

    private const INQUIRIES = 100;

    private const RESPONSE_RATE = 0.5;

    private const MONTHS = 3;

    /** @return array{met: bool, businesses: array<string, mixed>, services: array<string, mixed>, months: list<array<string, mixed>>, inquiries_needed: int, response_rate_needed: float} */
    public static function gate(): array
    {
        $home = Location::query()->active()->where('slug', self::HOME)->first();
        $businesses = $home === null ? 0 : LandingPages::businesses($home);
        $services = $home === null ? 0 : LandingPages::services($home)->count();

        // shortcut: inquiries and answers count for all open towns together, split them by town when a second town's figures matter.
        $months = [];
        for ($back = self::MONTHS; $back >= 1; $back--) {
            $start = LocalDate::now()->startOfMonth()->subMonthsNoOverflow($back);
            $end = $start->copy()->addMonthNoOverflow();
            $inquiries = MarketReport::inquiries($start->copy()->utc(), $end->copy()->utc())->count();
            $answers = ResponseRate::platform($start->copy()->utc(), $end->copy()->subSecond()->utc());
            $rate = ResponseRate::rate($answers['responded'], $answers['sample']);
            $months[] = [
                'month' => $start->format('Y-m'), 'inquiries' => $inquiries, 'response_rate' => $rate,
                'met' => $inquiries >= self::INQUIRIES && $rate !== null && $rate >= self::RESPONSE_RATE,
            ];
        }
        $checks = [
            'businesses' => ['value' => $businesses, 'needed' => self::BUSINESSES, 'met' => $businesses >= self::BUSINESSES],
            'services' => ['value' => $services, 'needed' => self::SERVICES, 'met' => $services >= self::SERVICES],
        ];

        return [
            'met' => $checks['businesses']['met'] && $checks['services']['met'] && collect($months)->every('met', true),
            ...$checks, 'months' => $months, 'inquiries_needed' => self::INQUIRIES, 'response_rate_needed' => self::RESPONSE_RATE,
        ];
    }

    /** Closed towns whose name visitors typed in the search, most often first. @return list<array{slug: string, name: string, searches: int}> */
    public static function demand(): array
    {
        // As typed: the spelling help knows only open places, so it could turn a closed town's name into another word.
        $terms = DB::table('search_logs')->whereNotNull('term')->where('searched_on', '>=', LocalDate::now()->subDays(89)->toDateString())
            ->groupBy('term')->selectRaw('term, COUNT(*) AS searches')->get()
            ->map(fn ($row) => [' '.SearchText::key($row->term).' ', (int) $row->searches]);

        return Location::query()->where('is_active', false)->whereIn('type', [LocationType::City, LocationType::Municipality])->orderBy('name')->get()
            ->map(function (Location $town) use ($terms): array {
                $name = ' '.SearchText::key((string) preg_replace('/^City of | City$/i', '', $town->name)).' ';

                return ['slug' => $town->slug, 'name' => $town->name, 'searches' => $terms->filter(fn (array $row) => str_contains($row[0], $name))->sum(1)];
            })->where('searches', '>', 0)->sortByDesc('searches')->values()->all();
    }
}
