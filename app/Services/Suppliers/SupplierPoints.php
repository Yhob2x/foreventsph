<?php

namespace App\Services\Suppliers;

use App\Enums\VerificationStatus;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPointEvent;
use App\Models\SupplierProposal;
use App\Support\LocalDate;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Private points and weekly streaks (owner decision 2026-12-24). Shown to the supplier only, earned only from recorded
 * actions, never lost, and never read by search, rankings, badges, levels or plans. Awards are derived from existing
 * tables, so running award() again changes nothing (idempotent).
 */
final class SupplierPoints
{
    /** Points per kind, the weekly cap (null = none), and the dashboard wording. */
    public const KINDS = [
        'work_published' => ['points' => 5, 'weekly_cap' => 20, 'description' => 'Published new work'],
        'profile_complete' => ['points' => 20, 'weekly_cap' => null, 'description' => 'Profile reached 100%'],
        'verified' => ['points' => 30, 'weekly_cap' => null, 'description' => 'Business verified'],
        'inquiry_answered_fast' => ['points' => 10, 'weekly_cap' => null, 'description' => 'Answered an inquiry within 24 hours'],
        'inquiry_answered' => ['points' => 5, 'weekly_cap' => null, 'description' => 'Answered an inquiry'],
        'proposal_sent' => ['points' => 5, 'weekly_cap' => null, 'description' => 'Sent a proposal'],
        'offer_updated' => ['points' => 2, 'weekly_cap' => 5, 'description' => 'Updated a service or package'],
    ];

    /** Records every point the supplier has earned and not yet been given. */
    public function award(Supplier $supplier): void
    {
        $existing = SupplierPointEvent::where('supplier_id', $supplier->id)->get(['kind', 'source_type', 'source_id', 'points', 'week_start']);
        // Once per source, whichever week (an inquiry is either fast or not; content re-saved later cannot re-earn).
        $seen = $existing->mapWithKeys(fn ($e) => ["{$e->source_type}:{$e->source_id}" => true])->all();
        $weekSums = [];
        foreach ($existing as $e) {
            $key = $e->kind.'@'.$e->week_start->toDateString();
            $weekSums[$key] = ($weekSums[$key] ?? 0) + $e->points;
        }

        $candidates = collect();
        $add = function (string $kind, string $type, int $id, $at) use ($candidates) {
            $candidates->push(['kind' => $kind, 'source_type' => $type, 'source_id' => $id, 'occurred_at' => Carbon::parse($at)]);
        };

        foreach ($supplier->portfolioItems()->publicWork()->get(['id', 'created_at']) as $item) {
            $add('work_published', 'portfolio_item', $item->id, $item->created_at);
        }
        if ((int) $supplier->completeness_score >= 100) {
            // No timestamp records when the profile first reached 100%, so the first run that sees it is the moment.
            $add('profile_complete', 'supplier', $supplier->id, now());
        }
        if ($supplier->verification_status === VerificationStatus::Verified) {
            $add('verified', 'supplier_verification', $supplier->id, $supplier->verified_at ?? now());
        }
        SupplierInquiry::where('supplier_id', $supplier->id)->whereNotNull('responded_at')->where('is_spam_flagged', false)
            ->get(['id', 'created_at', 'responded_at'])
            ->each(fn ($i) => $add($i->responded_at->lte($i->created_at->copy()->addDay()) ? 'inquiry_answered_fast' : 'inquiry_answered',
                'supplier_inquiry', $i->id, $i->responded_at));
        SupplierProposal::where('supplier_id', $supplier->id)->whereNotNull('sent_at')->get(['id', 'sent_at'])
            ->each(fn ($p) => $add('proposal_sent', 'supplier_proposal', $p->id, $p->sent_at));
        foreach ([[$supplier->services(), 'supplier_service'], [$supplier->packages(), 'supplier_package']] as [$query, $type]) {
            foreach ($query->get(['id', 'updated_at']) as $offer) {
                $add('offer_updated', $type, $offer->id, $offer->updated_at);
            }
        }

        $rows = [];
        foreach ($candidates->sortBy('occurred_at') as $c) {
            $week = self::weekStart($c['occurred_at']);
            $source = "{$c['source_type']}:{$c['source_id']}";
            // Offers may earn again in a later week (a real new edit); everything else earns once per source.
            $sourceKey = $c['kind'] === 'offer_updated' ? "$source@$week" : $source;
            if (isset($seen[$sourceKey])) {
                continue;
            }
            $rule = self::KINDS[$c['kind']];
            $points = $rule['points'];
            if ($rule['weekly_cap'] !== null) {
                $points = min($points, $rule['weekly_cap'] - ($weekSums[$c['kind'].'@'.$week] ?? 0));
                if ($points <= 0) {
                    continue;
                }
                $weekSums[$c['kind'].'@'.$week] = ($weekSums[$c['kind'].'@'.$week] ?? 0) + $points;
            }
            $seen[$sourceKey] = true;
            $rows[] = ['supplier_id' => $supplier->id, 'kind' => $c['kind'], 'source_type' => $c['source_type'], 'source_id' => $c['source_id'],
                'points' => $points, 'occurred_at' => $c['occurred_at']->copy()->utc(), 'week_start' => $week, 'created_at' => now()];
        }
        if ($rows !== []) {
            SupplierPointEvent::insertOrIgnore($rows);
        }
    }

    /**
     * Totals, weekly streaks and the latest awards, for the supplier's own dashboard only.
     *
     * @return array{total: int, this_week: int, current_streak: int, best_streak: int, recent: list<array{kind: string, description: string, points: int, occurred_at: string}>}
     */
    public function summary(Supplier $supplier): array
    {
        $events = SupplierPointEvent::where('supplier_id', $supplier->id)->get(['kind', 'points', 'occurred_at', 'week_start']);
        $thisWeek = self::weekStart(LocalDate::now());
        [$current, $best] = self::streaks($events->map(fn ($e) => $e->week_start->toDateString()), $thisWeek);

        return [
            'total' => (int) $events->sum('points'),
            'this_week' => (int) $events->filter(fn ($e) => $e->week_start->toDateString() === $thisWeek)->sum('points'),
            'current_streak' => $current,
            'best_streak' => $best,
            'recent' => $events->sortByDesc('occurred_at')->take(5)->values()->map(fn ($e) => [
                'kind' => $e->kind, 'description' => self::KINDS[$e->kind]['description'] ?? $e->kind,
                'points' => $e->points, 'occurred_at' => $e->occurred_at->toIso8601String(),
            ])->all(),
        ];
    }

    /** Manila Monday of the week an instant falls in, Y-m-d. */
    public static function weekStart(Carbon $at): string
    {
        return $at->copy()->timezone(LocalDate::TIMEZONE)->startOfWeek(Carbon::MONDAY)->toDateString();
    }

    /**
     * Current and best run of consecutive weeks with points. This week without points yet does not break the run;
     * a whole missed week does, quietly.
     *
     * @param  Collection<int, string>  $weeks
     * @return array{0: int, 1: int}
     */
    private static function streaks(Collection $weeks, string $thisWeek): array
    {
        $set = $weeks->unique()->flip();
        $best = 0;
        foreach ($set->keys()->sort() as $week) {
            $previous = Carbon::parse($week)->subWeek()->toDateString();
            if ($set->has($previous)) {
                continue;
            }
            $run = 0;
            for ($w = Carbon::parse($week); $set->has($w->toDateString()); $w->addWeek()) {
                $run++;
            }
            $best = max($best, $run);
        }

        $w = Carbon::parse($thisWeek);
        if (! $set->has($thisWeek)) {
            $w->subWeek();
        }
        $current = 0;
        for (; $set->has($w->toDateString()); $w->subWeek()) {
            $current++;
        }

        return [$current, $best];
    }
}
