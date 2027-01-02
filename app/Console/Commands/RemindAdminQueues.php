<?php

namespace App\Console\Commands;

use App\Enums\EventRequestStatus;
use App\Enums\PaymentStatus;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Enums\VerificationStatus;
use App\Models\ContentReport;
use App\Models\EventRequest;
use App\Models\ModerationAction;
use App\Models\SubscriptionPayment;
use App\Models\Supplier;
use App\Models\SupportThread;
use App\Models\User;
use App\Notifications\NoticeMail;
use App\Services\Moderation\ContentReportService;
use App\Support\EachRow;
use Illuminate\Console\Command;

/** One email a day to each admin with what waits for them, and none when nothing waits (WP-9.33). Counts only, no names. */
class RemindAdminQueues extends Command
{
    protected $signature = 'admin:remind-queues';

    protected $description = 'Email each admin what is waiting for a decision';

    public function handle(): int
    {
        // Permission, one, several, and how many wait.
        $queues = [
            ['payments.manage', 'payment', 'payments', SubscriptionPayment::query()->where('status', PaymentStatus::Pending)->count()],
            ['payments.manage', 'refund request', 'refund requests', SubscriptionPayment::query()->refundAsked()->count()],
            ['suppliers.verify', 'verification', 'verifications', Supplier::query()->where('verification_status', VerificationStatus::Pending)->count()],
            ['suppliers.moderate', 'profile to publish', 'profiles to publish', Supplier::query()->where('status', SupplierStatus::PendingReview)->count()],
            ['reports.manage', 'report', 'reports', ContentReport::query()->whereIn('status', ContentReportService::UNRESOLVED)->count()],
            ['reports.manage', 'review request', 'review requests', ModerationAction::query()->inForce()->whereNotNull('appealed_at')->whereNull('answered_at')->whereNull('user_id')->count()],
            ['support.manage', 'support question', 'support questions', SupportThread::query()->needsAnswer()->count()],
            ['event-requests.moderate', 'event request without a match', 'event requests without a match', EventRequest::query()->where('status', EventRequestStatus::Submitted)->count()],
        ];
        $sent = 0;
        $rows = new EachRow;
        foreach (User::role(['admin', 'super_admin'])->where('status', UserStatus::Active)->get() as $admin) {
            $lines = [];
            foreach ($queues as [$permission, $one, $several, $count]) {
                if ($count > 0 && $admin->can($permission)) {
                    $lines[] = $count.' '.($count === 1 ? $one : $several);
                }
            }
            if ($lines !== []) {
                $sent += $rows->run(function () use ($admin, $lines): int {
                    $admin->notify(new NoticeMail('Work is waiting for you', "Waiting for a decision:\n".implode("\n", $lines), '/admin'));

                    return 1;
                });
            }
        }
        $this->info("Emailed {$sent} admin(s).");

        return $rows->exitCode();
    }
}
