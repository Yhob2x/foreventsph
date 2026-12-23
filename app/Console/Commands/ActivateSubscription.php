<?php

namespace App\Console\Commands;

use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Services\Subscriptions\SubscriptionService;
use App\Support\LocalDate;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

/** Turns on a plan for one supplier after the operator confirmed it outside the app (BR-232). Audited. */
class ActivateSubscription extends Command
{
    protected $signature = 'subscriptions:activate {supplier : The supplier\'s link name (slug)} {plan : Plan code} {--until= : Last day, YYYY-MM-DD (Philippine date)} {--reason= : Why, for the audit log}';

    protected $description = 'Give a supplier a plan until a date';

    public function handle(SubscriptionService $subscriptions): int
    {
        $supplier = Supplier::query()->where('slug', $this->argument('supplier'))->first();
        $plan = SubscriptionPlan::query()->where('code', $this->argument('plan'))->where('is_active', true)->first();
        $date = (string) $this->option('until');
        $until = Carbon::hasFormat($date, 'Y-m-d') ? Carbon::createFromFormat('Y-m-d', $date, LocalDate::TIMEZONE)->endOfDay() : null;
        $reason = trim((string) $this->option('reason'));

        $problem = match (true) {
            $supplier === null => 'No supplier has this link name.',
            $plan === null => 'No active plan has this code.',
            $plan->is_default => 'Every supplier already has the default plan.',
            $until === null || $until->isPast() => 'Give the last day with --until=YYYY-MM-DD, today or later.',
            $reason === '' => 'Give the reason with --reason, for example the payment reference.',
            default => null,
        };
        if ($problem !== null) {
            $this->error($problem);

            return self::FAILURE;
        }

        $subscriptions->activate($supplier, $plan, $until->utc(), reason: $reason);
        $this->info("{$supplier->name} has {$plan->name} until {$date}.");

        return self::SUCCESS;
    }
}
