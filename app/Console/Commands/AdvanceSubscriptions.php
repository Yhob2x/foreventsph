<?php

namespace App\Console\Commands;

use App\Services\Billing\SubscriptionService;
use Illuminate\Console\Command;

class AdvanceSubscriptions extends Command
{
    protected $signature = 'subscriptions:advance';

    protected $description = 'Move subscriptions past their period end to past due, cancelled or expired (MASTER_BLUEPRINT §10.4)';

    public function handle(SubscriptionService $billing): int
    {
        $this->info($billing->advance().' subscription(s) changed.');

        return self::SUCCESS;
    }
}
