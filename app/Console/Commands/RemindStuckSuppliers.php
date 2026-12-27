<?php

namespace App\Console\Commands;

use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\Supplier;
use App\Notifications\InAppNotice;
use Carbon\CarbonInterface;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Tells a business once when its next step waits for its owner (WP-9.20): a profile that was never sent or needs changes,
 * and evidence an admin asked for. Nobody has to chase them by hand. One reminder per step, never a series.
 */
class RemindStuckSuppliers extends Command
{
    public const AFTER_DAYS = 3;

    /** Older ones are left alone, so the first run does not write to everybody who ever tried. */
    public const UNTIL_DAYS = 30;

    protected $signature = 'suppliers:remind-next-step';

    protected $description = 'Remind owners once of an unfinished profile or of evidence they were asked for';

    public function handle(): int
    {
        $sent = 0;
        $failed = false;
        Supplier::query()->where(fn ($q) => $q->whereIn('status', [SupplierStatus::Draft, SupplierStatus::Rejected])
            ->orWhere(fn ($w) => $w->where('status', '!=', SupplierStatus::Suspended)->whereIn('verification_status', [VerificationStatus::NeedsInfo, VerificationStatus::Rejected])))
            ->chunkById(100, function ($suppliers) use (&$sent, &$failed): void {
                foreach ($suppliers as $supplier) {
                    try {
                        $sent += $this->remind($supplier);
                    } catch (Throwable $e) {
                        report($e);
                        $failed = true;
                    }
                }
            });
        $this->info("Sent {$sent} reminder(s).");

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    private function remind(Supplier $supplier): int
    {
        if (in_array($supplier->status, [SupplierStatus::Draft, SupplierStatus::Rejected], true)) {
            // Still working on it: every edit moves last_activity_at.
            $since = collect([$supplier->created_at, $supplier->submitted_at, $supplier->last_activity_at])->filter()->max();

            return $this->once($supplier, $since, $supplier->submitted_at ?? $supplier->created_at, 'supplier.reminder_go_live', 'Your profile is not online yet',
                $supplier->status === SupplierStatus::Draft
                    ? "Customers cannot find {$supplier->name} yet. Open Go live to see the steps that are left. What you filled in is saved."
                    : "{$supplier->name} still needs the changes an admin asked for. Read the reason on your dashboard, then send it again.", 'dashboard');
        }
        $reviewed = $supplier->verifications()->latest('id')->value('reviewed_at');

        return $this->once($supplier, $reviewed, $reviewed, 'verification.reminder', 'Your verification waits for you',
            "Read the feedback for {$supplier->name} and send new evidence. No government ID is needed.", 'verification');
    }

    /** @param  ?CarbonInterface  $step  when this step began: an earlier reminder belonged to an earlier step */
    private function once(Supplier $supplier, ?CarbonInterface $since, ?CarbonInterface $step, string $type, string $title, string $body, string $tab): int
    {
        if ($since === null || $since->isAfter(now()->subDays(self::AFTER_DAYS)) || $since->isBefore(now()->subDays(self::UNTIL_DAYS))) {
            return 0;
        }
        $link = "/supplier/{$tab}?".http_build_query(['business' => $supplier->ulid]);
        if (DB::table('notifications')->where('data->type', $type)->where('data->link', $link)->where('created_at', '>=', $step)->exists()) {
            return 0;
        }
        InAppNotice::toSupplier($supplier, $type, $title, $body, $tab);

        return 1;
    }
}
