<?php

namespace App\Console\Commands;

use App\Enums\InquiryStatus;
use App\Enums\SupplierStatus;
use App\Models\Supplier;
use App\Notifications\InAppNotice;
use App\Support\EachRow;
use App\Support\LocalDate;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Tells a supplier that inquiries nobody opened are waiting (WP-9.35, BR-384): one notice per business and day, and each
 * inquiry once. The app cannot see answers in Messenger, so the notice asks instead of blaming.
 */
class RemindUnansweredInquiries extends Command
{
    public const AFTER_DAYS = 2;

    /** Older ones are left alone, so the first run does not write about old inquiries. */
    public const UNTIL_DAYS = 7;

    protected $signature = 'inquiries:remind-unanswered';

    protected $description = 'Remind suppliers once of inquiries that nobody opened for two days';

    public function handle(): int
    {
        $due = fn (Builder $q) => $q->where('status', InquiryStatus::New)->where('is_spam_flagged', false)->whereNull('reply_reminded_at')
            ->whereBetween('created_at', [now()->subDays(self::UNTIL_DAYS), now()->subDays(self::AFTER_DAYS)])
            ->where(fn (Builder $event) => $event->whereNull('event_date')->orWhereDate('event_date', '>=', LocalDate::today()));
        $sent = 0;
        $rows = new EachRow;

        // A suspended business cannot answer.
        Supplier::query()->where('status', '!=', SupplierStatus::Suspended)->whereHas('inquiries', $due)
            ->chunkById(100, function ($suppliers) use ($due, $rows, &$sent): void {
                foreach ($suppliers as $supplier) {
                    $sent += $rows->run(fn () => DB::transaction(function () use ($supplier, $due): int {
                        $inquiries = $supplier->inquiries()->where($due)->lockForUpdate()->get();
                        if ($inquiries->isEmpty()) {
                            return 0;
                        }
                        $count = $inquiries->count();
                        InAppNotice::toSupplier($supplier, 'inquiry.waiting', $count === 1 ? 'A customer is waiting for your answer' : "{$count} customers are waiting for your answer",
                            'You have not opened '.($count === 1 ? 'an inquiry' : "{$count} inquiries")." sent to {$supplier->name} more than two days ago. Already answered in Messenger? Then mark it as responded.",
                            'inquiries', $count === 1 ? ['inquiry' => $inquiries->first()->ulid] : []);
                        $inquiries->each(fn ($inquiry) => $inquiry->forceFill(['reply_reminded_at' => now()])->save());

                        return 1;
                    }));
                }
            });
        $this->info("Sent {$sent} reminder(s).");

        return $rows->exitCode();
    }
}
