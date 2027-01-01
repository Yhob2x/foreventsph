<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanSupplierStatus;
use App\Enums\PortfolioItemType;
use App\Exceptions\ApiException;
use App\Models\EventPlan;
use App\Models\EventPlanTemplate;
use App\Models\Location;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;

/**
 * "Use this plan" (WP-6.1): turns the live snapshot of a published plan into a new, independent plan. It reads the
 * snapshot only, never the creator's private plan, so nothing private can come along. All or nothing, and one
 * request key makes one plan (EventPlanService::once).
 */
class CopyEventPlanTemplateService
{
    public function __construct(private readonly EventPlanService $plans, private readonly AuditLogger $audit) {}

    /** @param  array{request_key: string, title: string, event_date?: ?string, event_time?: ?string, location?: ?string, guest_count?: ?int, budget_total?: string|int|float|null}  $data */
    public function copy(string $slug, User $user, array $data): EventPlan
    {
        $plan = $this->plans->once($user, $data['request_key'], function () use ($slug, $user, $data): EventPlan {
            // Locked, so unpublishing, a new version and the copy count cannot change under this copy.
            $template = EventPlanTemplate::query()->viewable()->where('slug', $slug)->lockForUpdate()->first();
            abort_if($template === null, 404);
            // A locking read: a plain one could miss a version published while this copy waited for the line above.
            $version = $template->liveVersion()->sharedLock()->firstOrFail();
            $snapshot = $version->snapshot;
            $isFirst = $template->owner_user_id !== $user->id
                && ! EventPlan::withTrashed()->where('owner_user_id', $user->id)->where('source_template_id', $template->id)->exists();

            $plan = new EventPlan;
            $plan->forceFill([
                'owner_user_id' => $user->id,
                'request_key' => $data['request_key'],
                'event_type_id' => $snapshot['event_type_id'],
                'title' => $data['title'],
                'theme' => $snapshot['theme'],
                'style' => $snapshot['style'] ?? null,
                'setting' => $snapshot['setting'] ?? null,
                'colors' => $snapshot['colors'] ?? null,
                'description' => $snapshot['description'],
                'event_date' => $data['event_date'] ?? null,
                'event_time' => $data['event_time'] ?? null,
                'location_id' => isset($data['location']) ? Location::query()->where('slug', $data['location'])->value('id') : null,
                'guest_count' => $data['guest_count'] ?? null,
                'budget_total' => $data['budget_total'] ?? null,
                'currency' => $snapshot['currency'],
                'source_template_id' => $template->id,
                'source_version' => $version->version,
                'source_title' => $snapshot['title'],
                'source_creator_name' => $snapshot['creator_name'],
                'source_creator_id' => $template->owner_user_id,
            ])->save();
            $this->fill($plan, $snapshot, $user);

            // shortcut: a copy its owner deleted counts again once the purge erased it after 30 days, keep a row per person if that is ever used.
            // One count per person, so nobody can push a plan up by copying it again and again.
            if ($isFirst) {
                EventPlanTemplate::query()->whereKey($template->id)->toBase()->increment('copies_count'); // toBase: a copy is not the creator's own update
            }
            $this->plans->log($plan, $user, 'plan.copied', $snapshot['title']);
            $this->audit->record('event_plan.copied', $user, $plan, changes: ['template_id' => $template->id, 'version' => $version->version]);

            return $plan;
        });
        // The key belongs to one copy of one plan; reused for another plan it would open the wrong one.
        if (! $plan->wasRecentlyCreated && $plan->sourceTemplate()->value('slug') !== $slug) {
            throw new ApiException(409, 'REQUEST_KEY_USED', 'This request was already used for another plan. Refresh the page and try again.');
        }

        return $plan;
    }

    /** @param  array<string, mixed>  $snapshot */
    private function fill(EventPlan $plan, array $snapshot, User $user): void
    {
        $categories = SupplierCategory::query()->pluck('id', 'slug');
        $today = LocalDate::now();
        foreach ($snapshot['tasks'] as $i => $task) {
            $plan->tasks()->make()->forceFill([
                'category' => $task['category'], 'title' => $task['title'], 'supplier_category_id' => $categories[$task['supplier_category']] ?? null,
                'days_before' => $task['days_before'], 'due_date' => $plan->dateBefore($task['days_before'], $today), 'sort_order' => $i,
            ])->save();
        }
        foreach ($snapshot['milestones'] as $i => $date) {
            $plan->milestones()->make()->forceFill([
                'kind' => $date['kind'], 'title' => $date['title'],
                'days_before' => $date['days_before'], 'due_date' => $plan->dateBefore($date['days_before'], $today), 'sort_order' => $i,
            ])->save();
        }
        foreach ($snapshot['run_sheet'] ?? [] as $i => $entry) {
            $plan->runSheetItems()->make()->forceFill([
                'starts_at' => "{$entry['starts_at']}:00", 'is_next_day' => $entry['is_next_day'], 'title' => $entry['title'], 'sort_order' => $i,
            ])->save();
        }
        foreach ($snapshot['budget_items'] as $i => $item) {
            $plan->budgetItems()->make()->forceFill([
                'name' => $item['name'], 'planned_amount' => $item['planned_amount'],
                'supplier_category_id' => $categories[$item['supplier_category']] ?? null, 'sort_order' => $i,
            ])->save();
        }

        // A supplier that is no longer public comes along marked unavailable, so the planner can look for another.
        $ids = array_column($snapshot['suppliers'], 'supplier_id');
        $known = Supplier::withTrashed()->whereKey($ids)->whereDoesntHave('members', fn ($q) => $q->whereKey($user->id))->pluck('id')->flip();
        $public = Supplier::query()->publiclyEligible()->whereKey($ids)->pluck('id')->flip();
        foreach ($snapshot['suppliers'] as $row) {
            if ($known->has($row['supplier_id'])) {
                $plan->planSuppliers()->make()->forceFill([
                    'supplier_id' => $row['supplier_id'], 'supplier_category_id' => $categories[$row['supplier_category']] ?? null, 'is_from_copy' => true,
                    'status' => $public->has($row['supplier_id']) ? EventPlanSupplierStatus::Suggested : EventPlanSupplierStatus::Unavailable,
                ])->save();
            }
        }

        $photos = PortfolioItem::query()->publiclyVisible()->where('item_type', PortfolioItemType::Image)->whereKey(array_filter(array_column($snapshot['inspirations'], 'portfolio_item_id')))->pluck('id')->flip();
        foreach ($snapshot['inspirations'] as $i => $entry) {
            if ($entry['portfolio_item_id'] === null || $photos->has($entry['portfolio_item_id'])) {
                $plan->inspirations()->make()->forceFill([
                    'portfolio_item_id' => $entry['portfolio_item_id'], 'title' => $entry['title'], 'group_name' => $entry['group'], 'sort_order' => $i,
                ])->save();
            }
        }
    }
}
