<?php

namespace App\Console\Commands;

use App\Enums\InquiryStatus;
use App\Enums\SupplierStatus;
use App\Models\Supplier;
use App\Notifications\InAppNotice;
use App\Support\LocalDate;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Asks a supplier in the app, from the day after the event, whether it was hired (WP-9.16, BR-115): one notice per
 * business and day, and each open inquiry once. A closed inquiry cannot change any more, so it is left out.
 */
class RemindInquiryOutcomes extends Command
{
    /** Catches up after days without the scheduler, without asking about old events on the first run. */
    public const DAYS_BACK = 7;

    protected $signature = 'inquiries:remind-outcomes';

    protected $description = 'Ask suppliers in the app to record whether they were hired, after the event date';

    public function handle(): int
    {
        // Compared as dates: SQLite keeps a time part in date columns.
        $due = fn (Builder $q) => $q->where('status', '!=', InquiryStatus::Closed)->where('is_spam_flagged', false)->whereNull('outcome_reminded_at')
            ->whereDate('event_date', '<', LocalDate::today())->whereDate('event_date', '>=', LocalDate::now()->subDays(self::DAYS_BACK)->toDateString());
        $sent = 0;

        // A suspended business cannot record a result.
        Supplier::query()->where('status', '!=', SupplierStatus::Suspended)->whereHas('inquiries', $due)
            ->chunkById(100, function ($suppliers) use ($due, &$sent): void {
                foreach ($suppliers as $supplier) {
                    DB::transaction(function () use ($supplier, $due, &$sent): void {
                        $inquiries = $supplier->inquiries()->where($due)->lockForUpdate()->get();
                        if ($inquiries->isEmpty()) {
                            return;
                        }
                        $only = $inquiries->count() === 1 ? $inquiries->first() : null;
                        InAppNotice::toSupplier($supplier, 'inquiry.outcome_due', 'Were you hired?',
                            $only
                                ? "The event on {$only->event_date->format('F j')} has passed. Open the inquiry and record whether {$supplier->name} was hired."
                                : "{$inquiries->count()} events have passed. Open the inquiries marked \"Event passed\" and record whether {$supplier->name} was hired.",
                            'inquiries', $only ? ['inquiry' => $only->ulid] : []);
                        $inquiries->each(fn ($inquiry) => $inquiry->forceFill(['outcome_reminded_at' => now()])->save());
                        $sent++;
                    });
                }
            });
        $this->info("Sent {$sent} reminder(s).");

        return self::SUCCESS;
    }
}
