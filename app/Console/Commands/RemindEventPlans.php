<?php

namespace App\Console\Commands;

use App\Enums\UserStatus;
use App\Models\EventPlan;
use App\Models\EventPlanMilestone;
use App\Models\EventPlanTask;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\EachRow;
use App\Support\LocalDate;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Tells planners in the app what is due in the next days (WP-6.1): one notice per person and plan, and each entry
 * once unless its date changes. An assigned task goes to that person, the rest to the plan's owner. The owner also gets
 * what is assigned to someone whose account is suspended or closed.
 */
class RemindEventPlans extends Command
{
    public const DAYS_AHEAD = 3;

    protected $signature = 'event-plans:remind';

    protected $description = 'Send in-app reminders for event plan tasks and dates that are due soon';

    public function handle(): int
    {
        $window = [LocalDate::today(), LocalDate::now()->addDays(self::DAYS_AHEAD)->toDateString()];
        // Compared as dates: SQLite keeps a time part in date columns.
        $due = fn (Builder $q) => $q->whereNull('completed_at')->whereNull('reminded_at')
            ->whereDate('due_date', '>=', $window[0])->whereDate('due_date', '<=', $window[1]);
        $sent = 0;
        $rows = new EachRow;

        EventPlan::query()->where(fn (Builder $q) => $q->whereHas('tasks', $due)->orWhereHas('milestones', $due))
            ->chunkById(100, function ($plans) use ($due, $rows, &$sent): void {
                foreach ($plans as $plan) {
                    $sent += $rows->run(fn () => DB::transaction(function () use ($plan, $due): int {
                        $told = 0;
                        $entries = $plan->tasks()->tap($due)->lockForUpdate()->get()->toBase()->merge($plan->milestones()->tap($due)->lockForUpdate()->get());
                        $reachable = User::query()->whereKey($entries->pluck('assigned_user_id')->filter())->where('status', UserStatus::Active)->pluck('id');
                        foreach ($entries->groupBy(fn ($entry) => $entry instanceof EventPlanTask && $reachable->contains($entry->assigned_user_id) ? $entry->assigned_user_id : $plan->owner_user_id) as $userId => $mine) {
                            $first = $mine->sortBy('due_date')->first();
                            $rest = $mine->count() - 1;
                            InAppNotice::toUser(User::find($userId), 'event_plan.due_soon', 'Due soon in your plan',
                                "\"{$first->title}\" is due {$first->due_date->format('F j')}".($rest > 0 ? " and {$rest} more in \"{$plan->title}\" soon." : " in \"{$plan->title}\"."),
                                "/account/plans/{$plan->ulid}/".($first instanceof EventPlanMilestone ? 'timeline' : 'checklist'));
                            $told++;
                        }
                        $entries->each(fn ($entry) => $entry->forceFill(['reminded_at' => now()])->save());

                        return $told;
                    }));
                }
            });
        $this->info("Sent {$sent} reminder(s).");

        return $rows->exitCode();
    }
}
