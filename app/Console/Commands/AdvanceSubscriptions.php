<?php

namespace App\Console\Commands;

use App\Services\Billing\FeaturedWeekService;
use App\Services\Billing\SubscriptionService;
use Illuminate\Console\Command;

class AdvanceSubscriptions extends Command
{
    protected $signature = 'subscriptions:advance';

    protected $description = 'Move subscriptions past their period end to past due, cancelled or expired (MASTER_BLUEPRINT §10.4), and send the notices of featured weeks';

    public function handle(SubscriptionService $billing, FeaturedWeekService $weeks): int
    {
        $this->info($billing->advance().' subscription(s) changed.');
        $failures = $weeks->notices();

        return $billing->failures + $failures === 0 ? self::SUCCESS : self::FAILURE;
    }
}
