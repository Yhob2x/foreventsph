<?php

namespace App\Services\Suppliers;

use App\Enums\InquiryMessageSender;
use App\Enums\InquiryOutcome;
use App\Enums\LeadSource;
use App\Enums\ModerationStatus;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPointEvent;
use App\Models\User;
use App\Support\LocalDate;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Private points and weekly streaks (owner decision 2026-12-24). Shown to the supplier only, earned only from recorded
 * actions, never lost (except work an admin removes), and never read by search, rankings, badges, levels or plans.
 * Awards are derived from existing tables, so running award() again changes nothing (idempotent). BR-343.
 */
final class SupplierPoints
{
    /** Points per kind, the weekly cap (null = none), and the dashboard wording. */
    public const KINDS = [
        'work_published' => ['points' => 5, 'weekly_cap' => 20, 'description' => 'Published new work'],
        'profile_complete' => ['points' => 20, 'weekly_cap' => null, 'description' => 'Profile reached 100%'],
        'verified' => ['points' => 30, 'weekly_cap' => null, 'description' => 'Business verified'],
        // Inquiry awards share one weekly cap: a backstop against inquiries sent from accounts we cannot tie to the business.
        'inquiry_answered_fast' => ['points' => 10, 'weekly_cap' => 50, 'cap_group' => 'inquiry', 'description' => 'Replied to an inquiry within 24 hours'],
        'inquiry_answered' => ['points' => 5, 'weekly_cap' => 50, 'cap_group' => 'inquiry', 'description' => 'Answered an inquiry'],
        'proposal_sent' => ['points' => 5, 'weekly_cap' => null, 'description' => 'Sent a proposal'],
        'offer_updated' => ['points' => 1, 'weekly_cap' => 5, 'description' => 'Updated a service or package'],
    ];

    /**
     * Records every point the supplier has earned and not yet been given. Runs under a lock on the supplier row, so two
     * runs (the dashboard and the nightly command) cannot both pass a weekly cap or a once-only check.
     */
    public function award(Supplier $supplier): void
    {
        DB::transaction(function () use ($supplier) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->first();
            // Suspended businesses earn nothing until they are back.
            if ($locked !== null && $locked->status !== SupplierStatus::Suspended) {
                $this->awardLocked($locked);
            }
        });
    }

    private function awardLocked(Supplier $supplier): void
    {
        $events = SupplierPointEvent::where('supplier_id', $supplier->id);
        // The first run for a supplier may date history truthfully (server timestamps); every later award lands in
        // the current week, so a streak cannot be rebuilt by surfacing old content.
        $backfill = ! (clone $events)->exists();
        // Documented exception to "never lost": work an admin removed gives its points back.
        (clone $events)->where('kind', 'work_published')->whereIn('source_id', PortfolioItem::withTrashed()
            ->where('supplier_id', $supplier->id)->where('moderation_status', ModerationStatus::Removed)->select('id'))->delete();

        $existing = (clone $events)->get(['kind', 'source_type', 'source_id', 'points', 'occurred_at', 'week_start']);
        $thisWeek = self::weekStart(now());
        $seen = [];
        $weekSums = [];
        foreach ($existing as $e) {
            $source = "{$e->source_type}:{$e->source_id}";
            $seen[$source] = true;
            $seen[$source.'@'.$e->week_start->toDateString()] = true;
            $key = self::capGroup($e->kind).'@'.$e->week_start->toDateString();
            $weekSums[$key] = ($weekSums[$key] ?? 0) + $e->points;
        }
        // The same photo or video earns once, even after deleting and uploading it again.
        $seenContent = DB::table('supplier_point_events as p')->join('portfolio_items as i', 'i.id', '=', 'p.source_id')
            ->leftJoin('media_assets as m', 'm.id', '=', 'i.media_asset_id')
            ->where('p.supplier_id', $supplier->id)->where('p.source_type', 'portfolio_item')
            ->selectRaw('COALESCE(m.checksum_sha256, i.external_video_url) AS content')->pluck('content')->filter()->flip()->all();

        $candidates = collect();
        $add = function (string $kind, string $type, int $id, $at, ?string $content = null) use ($candidates, $backfill, $thisWeek) {
            $at = Carbon::parse($at);
            $candidates->push(['kind' => $kind, 'source_type' => $type, 'source_id' => $id, 'content' => $content,
                'occurred_at' => $backfill || self::weekStart($at) >= $thisWeek ? $at : now()]);
        };
        // Capped kinds earn only for something done this week (after the first run): work or an edit cut by a past
        // week's cap is not banked to keep later weeks going.
        $thisWeekOnly = fn (...$times) => $backfill || collect($times)->contains(fn ($t) => self::weekStart($t) >= $thisWeek);

        $works = $supplier->portfolioItems()->publicWork()->with('mediaAsset:id,checksum_sha256')
            ->get(['id', 'created_at', 'updated_at', 'media_asset_id', 'external_video_url']);
        foreach ($works as $item) {
            // updated_at: hidden work shown again (by the supplier or a plan upgrade) counts the week it is shown.
            if ($thisWeekOnly($item->created_at, $item->updated_at)) {
                $add('work_published', 'portfolio_item', $item->id, $item->created_at, $item->mediaAsset?->checksum_sha256 ?? $item->external_video_url);
            }
        }
        if ((int) $supplier->completeness_score >= 100) {
            // No timestamp records when the profile first reached 100%, so the first run that sees it is the moment.
            $add('profile_complete', 'supplier', $supplier->id, now());
        }
        if ($supplier->verification_status === VerificationStatus::Verified) {
            $add('verified', 'supplier_verification', $supplier->id, $supplier->verified_at ?? now());
        }

        // People behind this business, or behind any business sharing a member with it: their inquiries and event
        // requests are the supplier talking to itself and earn nothing.
        $members = DB::table('supplier_users')->where('supplier_id', $supplier->id)->select('user_id');
        $self = DB::table('supplier_users')->whereIn('supplier_id', DB::table('supplier_users')->whereIn('user_id', $members)->select('supplier_id'))
            ->distinct()->pluck('user_id')->all();
        $selfEmails = User::whereIn('id', $self)->pluck('email')->map(fn ($e) => mb_strtolower($e))->all();

        $firstReply = DB::table('inquiry_messages')->where('sender_role', InquiryMessageSender::Supplier->value)->whereNull('deleted_at')
            ->groupBy('supplier_inquiry_id')->selectRaw('supplier_inquiry_id, MIN(created_at) AS first_at');
        SupplierInquiry::query()->where('supplier_inquiries.supplier_id', $supplier->id)
            ->where('is_spam_flagged', false)
            ->where(fn ($q) => $q->whereNull('outcome')->orWhere('outcome', '!=', InquiryOutcome::Spam->value))
            // Without its customer, an inquiry the supplier sent itself can no longer be told apart (retention:purge).
            ->whereNull('anonymized_at')
            // Settled: the 24-hour window has closed, and a self-sent inquiry closed as spam that day never earns.
            ->where('supplier_inquiries.created_at', '<=', now()->subDay())
            ->where(fn ($q) => $q->whereNull('customer_user_id')->orWhereNotIn('customer_user_id', $self))
            ->where(fn ($q) => $q->whereNull('contact_email')->orWhereNotIn(DB::raw('LOWER(contact_email)'), $selfEmails))
            // Only a real message in the thread earns; the "mark responded" button alone earns nothing (integrity audit O-03).
            ->joinSub($firstReply, 'r', 'r.supplier_inquiry_id', '=', 'supplier_inquiries.id')
            ->get(['supplier_inquiries.id', 'supplier_inquiries.created_at', 'r.first_at'])
            ->each(function ($i) use ($add) {
                $reply = Carbon::parse($i->first_at);
                $fast = $reply->lte($i->created_at->copy()->addDay());
                $add($fast ? 'inquiry_answered_fast' : 'inquiry_answered', 'supplier_inquiry', $i->id, $reply);
            });

        // Matched leads only: applying to open jobs is the supplier's own choice (WP-8.1). Once per lead, so send, withdraw and send again cannot earn twice.
        DB::table('supplier_proposals as p')->join('lead_distributions as l', 'l.id', '=', 'p.lead_distribution_id')
            ->join('event_requests as e', 'e.id', '=', 'l.event_request_id')
            ->where('p.supplier_id', $supplier->id)->whereNotNull('p.sent_at')->whereNull('p.deleted_at')->where('l.source', LeadSource::Matched)
            ->whereNotIn('e.customer_user_id', $self)
            ->groupBy('p.lead_distribution_id')->selectRaw('p.lead_distribution_id AS lead_id, MIN(p.sent_at) AS sent_at')->get()
            ->each(fn ($p) => $add('proposal_sent', 'lead_distribution', (int) $p->lead_id, $p->sent_at));

        foreach ([[$supplier->services(), 'supplier_service'], [$supplier->packages(), 'supplier_package']] as [$query, $type]) {
            foreach ($query->get(['id', 'updated_at']) as $offer) {
                if ($thisWeekOnly($offer->updated_at)) {
                    $add('offer_updated', $type, $offer->id, $offer->updated_at);
                }
            }
        }

        $rows = [];
        foreach ($candidates->sortBy('occurred_at') as $c) {
            $week = self::weekStart($c['occurred_at']);
            $source = "{$c['source_type']}:{$c['source_id']}";
            // Offers: once per item per week (an edit made this week). Everything else: once per source, ever.
            if ($c['kind'] === 'offer_updated') {
                if (isset($seen["$source@$week"])) {
                    continue;
                }
            } elseif (isset($seen[$source]) || ($c['content'] !== null && isset($seenContent[$c['content']]))) {
                continue;
            }
            $rule = self::KINDS[$c['kind']];
            $points = $rule['points'];
            if ($rule['weekly_cap'] !== null) {
                $capKey = self::capGroup($c['kind']).'@'.$week;
                $points = min($points, $rule['weekly_cap'] - ($weekSums[$capKey] ?? 0));
                if ($points <= 0) {
                    continue;
                }
                $weekSums[$capKey] = ($weekSums[$capKey] ?? 0) + $points;
            }
            $seen[$source] = $seen["$source@$week"] = true;
            if ($c['content'] !== null) {
                $seenContent[$c['content']] = true;
            }
            $rows[] = ['supplier_id' => $supplier->id, 'kind' => $c['kind'], 'source_type' => $c['source_type'], 'source_id' => $c['source_id'],
                'points' => $points, 'occurred_at' => $c['occurred_at']->copy()->utc(), 'week_start' => $week, 'created_at' => now()];
        }
        if ($rows !== []) {
            SupplierPointEvent::insertOrIgnore($rows);
        }
    }

    /** Kinds that share one weekly cap. */
    private static function capGroup(string $kind): string
    {
        return self::KINDS[$kind]['cap_group'] ?? $kind;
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
