<?php

namespace App\Services\Analytics;

use App\Enums\EventRequestStatus;
use App\Enums\InquiryOutcome;
use App\Enums\UserStatus;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Supplier response rate (BR-275, WP-3.5; integrity audit O-03): (inquiries with a supplier reply in Messages + leads with a
 * sent proposal) / (non-spam inquiries that could be answered in Messages + leads delivered), over the trailing window.
 * "Mark as responded" is the supplier's own note and never counts: nothing on foreventsPh shows that a reply was sent.
 * Shown or ranked only once the sample reaches MIN_SAMPLE.
 */
final class ResponseRate
{
    /** Owner approved 2026-12-23 (BR-275, OD-21). */
    public const WINDOW_DAYS = 90;

    /** Owner approved 2026-12-23 (BR-275, OD-21): inquiries + leads. */
    public const MIN_SAMPLE = 5;

    /** @return array<int, array{responded: int, sample: int}> keyed by supplier id; suppliers with no sample are absent */
    public static function bySupplier(Carbon $since, ?Carbon $until = null): array
    {
        $rows = [];
        foreach ([self::inquiries($since, $until), self::leads($since, $until)] as $query) {
            foreach ($query->groupBy('supplier_id')->selectRaw('supplier_id, COUNT(*) AS sample, SUM(responded) AS responded')->get() as $row) {
                $rows[$row->supplier_id]['sample'] = ($rows[$row->supplier_id]['sample'] ?? 0) + (int) $row->sample;
                $rows[$row->supplier_id]['responded'] = ($rows[$row->supplier_id]['responded'] ?? 0) + (int) $row->responded;
            }
        }

        return $rows;
    }

    /** Platform-wide totals for the admin KPI report. @return array{responded: int, sample: int} */
    public static function platform(Carbon $since, ?Carbon $until = null): array
    {
        $total = ['responded' => 0, 'sample' => 0];
        foreach ([self::inquiries($since, $until), self::leads($since, $until)] as $query) {
            $row = $query->selectRaw('COUNT(*) AS sample, COALESCE(SUM(responded), 0) AS responded')->first();
            $total['sample'] += (int) $row->sample;
            $total['responded'] += (int) $row->responded;
        }

        return $total;
    }

    /** The rate, or null below the minimum sample. */
    public static function rate(int $responded, int $sample): ?float
    {
        return $sample >= self::MIN_SAMPLE ? round($responded / $sample, 4) : null;
    }

    private static function inquiries(Carbon $since, ?Carbon $until)
    {
        // A reply an admin removed still counts here (quality audit Q-6, waiting for the owner); points leave it out.
        $reply = "EXISTS (SELECT 1 FROM inquiry_messages m WHERE m.supplier_inquiry_id = supplier_inquiries.id AND m.sender_role = 'supplier')";

        // Spam excluded like the dashboard and KPIs (BR-273).
        return DB::query()->fromSub(DB::table('supplier_inquiries')
            ->whereNull('deleted_at')
            ->where('is_spam_flagged', false)
            ->where(fn ($q) => $q->whereNull('outcome')->orWhere('outcome', '!=', InquiryOutcome::Spam->value))
            ->where('created_at', '>=', $since)
            ->when($until, fn ($q) => $q->where('created_at', '<=', $until))
            // Guests, and accounts closed or suspended before a reply, cannot be answered in Messages: left out, not held against the supplier.
            ->where(fn ($q) => $q->whereRaw($reply)->orWhereIn('customer_user_id', DB::table('users')->select('id')
                ->where('status', UserStatus::Active->value)->whereNull('deleted_at')))
            ->selectRaw("supplier_id, CASE WHEN {$reply} THEN 1 ELSE 0 END AS responded"), 'i');
    }

    private static function leads(Carbon $since, ?Carbon $until)
    {
        // A withdrawn proposal was still sent: the supplier did respond. Leads from a request an admin marked
        // spam are left out, and so are leads the customer cancelled before any answer (the supplier can no longer
        // answer those), so fake requests cannot lower a rival's rate.
        $proposal = 'EXISTS (SELECT 1 FROM supplier_proposals p WHERE p.lead_distribution_id = lead_distributions.id'
            .' AND p.sent_at IS NOT NULL AND p.deleted_at IS NULL)';

        return DB::query()->fromSub(DB::table('lead_distributions')
            ->whereNotIn('event_request_id', DB::table('event_requests')->select('id')->where('status', EventRequestStatus::RejectedSpam->value))
            ->where(fn ($q) => $q->whereNotNull('declined_at')->orWhereRaw($proposal)
                ->orWhereNotIn('event_request_id', DB::table('event_requests')->select('id')->where('status', EventRequestStatus::Cancelled->value)))
            ->where('distributed_at', '>=', $since)
            ->when($until, fn ($q) => $q->where('distributed_at', '<=', $until))
            ->selectRaw("supplier_id, CASE WHEN {$proposal} THEN 1 ELSE 0 END AS responded"), 'l');
    }
}
