<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanMilestoneKind;
use App\Enums\EventPlanSupplierStatus;
use App\Enums\PortfolioItemType;
use App\Exceptions\ApiException;
use App\Models\EventPlan;
use App\Models\EventPlanSupplier;
use App\Models\EventType;
use App\Models\Location;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Everything the owner and editors change in a private plan (WP-6.1). Each change locks the plan row, so list
 * limits and dates that follow the event date hold when two members work at once, and leaves one line in the
 * plan's activity. Callers check EventPlanPolicy first.
 */
class EventPlanService
{
    public const MAX_PLANS = 20;

    /** The plan's own lists: relation, most rows, and the column that names a row in the activity. */
    public const LISTS = [
        'tasks' => ['relation' => 'tasks', 'max' => 200, 'name' => 'title', 'noun' => 'task'],
        'budget-items' => ['relation' => 'budgetItems', 'max' => 60, 'name' => 'name', 'noun' => 'budget item'],
        'milestones' => ['relation' => 'milestones', 'max' => 100, 'name' => 'title', 'noun' => 'timeline date'],
        'run-sheet' => ['relation' => 'runSheetItems', 'max' => 150, 'name' => 'title', 'noun' => 'event day entry'],
        'payments' => ['relation' => 'payments', 'max' => 200, 'name' => 'description', 'noun' => 'payment'],
        'inspirations' => ['relation' => 'inspirations', 'max' => 100, 'name' => 'title', 'noun' => 'inspiration'],
    ];

    public const MAX_ACTIVITIES = 200;

    public const MAX_SUPPLIERS = 60;

    /**
     * Makes a plan with the event type's starter lists. The same request key gives the plan already made.
     *
     * @param  array<string, mixed>  $data  validated by SaveEventPlanRequest
     */
    public function create(User $owner, array $data): EventPlan
    {
        return $this->once($owner, $data['request_key'], function () use ($owner, $data): EventPlan {
            $plan = new EventPlan;
            $plan->forceFill(['owner_user_id' => $owner->id, 'request_key' => $data['request_key']] + $this->columns($data))->save();

            $starter = $this->starter($data);
            $categories = SupplierCategory::query()->pluck('id', 'slug');
            $today = LocalDate::now();
            foreach ($starter['tasks'] as $i => [$group, $title, $days, $category]) {
                $plan->tasks()->make()->forceFill([
                    'category' => $group, 'title' => $title, 'days_before' => $days, 'due_date' => $plan->dateBefore($days, $today),
                    'supplier_category_id' => $categories[$category] ?? null, 'sort_order' => $i,
                ])->save();
            }
            foreach ($starter['milestones'] as $i => [$kind, $title, $days]) {
                $plan->milestones()->make()->forceFill([
                    'kind' => $kind, 'title' => $title, 'days_before' => $days, 'due_date' => $plan->dateBefore($days, $today), 'sort_order' => $i,
                ])->save();
            }
            foreach ($starter['budget'] as $i => [$name, $category]) {
                $plan->budgetItems()->make()->forceFill([
                    'name' => $name, 'supplier_category_id' => $categories[$category] ?? null, 'sort_order' => $i,
                ])->save();
            }
            $this->log($plan, $owner, 'plan.created');

            return $plan;
        });
    }

    /**
     * The starter lists as chosen, plus a task and a budget line for each picked service the lists do not mention.
     *
     * @param  array<string, mixed>  $data
     * @return array{tasks: list<array{string, string, int, ?string}>, milestones: list<array{EventPlanMilestoneKind, string, int}>, budget: list<array{string, ?string}>}
     */
    private function starter(array $data): array
    {
        $checklist = $data['checklist'] ?? 'full';
        $starter = EventPlanStarter::chosen($data['event_type'], $checklist, $data['services'] ?? null);
        if ($checklist !== 'empty') {
            $missing = array_diff($data['services'] ?? [], array_column($starter['tasks'], 3));
            foreach (SupplierCategory::query()->whereIn('slug', $missing)->orderBy('sort_order')->get() as $category) {
                $starter['tasks'][] = ['Other services', "Look for a supplier: {$category->name}", 60, $category->slug];
                if (! in_array($category->slug, array_column($starter['budget'], 1), true)) {
                    $starter['budget'][] = [$category->name, $category->slug];
                }
            }
        }

        return $starter;
    }

    /**
     * Runs $make once per owner and request key, under the owner's row lock, so a double click or a retried
     * request can never leave two plans, nor pass the plan limit. The plans themselves are read without a lock:
     * a change to one of them holds the plan first and the person second, so locking both here could deadlock.
     *
     * @param  callable(): EventPlan  $make
     */
    public function once(User $owner, string $key, callable $make): EventPlan
    {
        return DB::transaction(function () use ($owner, $key, $make): EventPlan {
            User::query()->whereKey($owner->id)->lockForUpdate()->firstOrFail();
            $existing = EventPlan::withTrashed()->where('owner_user_id', $owner->id)->where('request_key', $key)->first();
            if ($existing !== null) {
                return $existing->trashed() ? throw new ApiException(409, 'PLAN_DELETED', 'You already made this plan and deleted it. Start again from the first step.') : $existing;
            }
            if (EventPlan::query()->where('owner_user_id', $owner->id)->count() >= self::MAX_PLANS) {
                throw new ApiException(409, 'PLAN_LIMIT_REACHED', 'You can have up to '.self::MAX_PLANS.' plans. Delete one you no longer need first.', ['max' => self::MAX_PLANS]);
            }

            return $make();
        });
    }

    /** @param  array<string, mixed>  $data */
    public function update(EventPlan $plan, User $actor, array $data): void
    {
        $this->change($plan, function (EventPlan $plan) use ($actor, $data): void {
            $plan->forceFill($this->columns($data));
            $moved = $plan->isDirty('event_date');
            if (! $plan->isDirty()) {
                return;
            }
            $plan->save();
            if ($moved) {
                $this->followEventDate($plan);
            }
            $this->log($plan, $actor, $moved ? 'plan.date_changed' : 'plan.updated');
        });
    }

    /** Also takes the published version down; copies others made stay theirs. */
    public function delete(EventPlan $plan, User $owner, EventPlanPublicationService $publications): void
    {
        DB::transaction(function () use ($plan, $owner, $publications): void {
            EventPlan::query()->whereKey($plan->id)->lockForUpdate()->firstOrFail();
            $publications->unpublish($plan, $owner);
            foreach ($plan->members()->accepted()->with('user')->get() as $member) {
                InAppNotice::toUser($member->user, 'event_plan.deleted', 'A shared plan was deleted', "The owner deleted \"{$plan->title}\", so you can no longer open it.", '/account/plans');
            }
            $plan->delete();
        });
    }

    /**
     * @param  key-of<self::LISTS>  $list
     * @param  array<string, mixed>  $data
     */
    public function addItem(EventPlan $plan, User $actor, string $list, array $data): void
    {
        $this->change($plan, function (EventPlan $plan) use ($actor, $list, $data): void {
            ['relation' => $relation, 'max' => $max, 'noun' => $noun] = self::LISTS[$list];
            if ($max <= $plan->{$relation}()->count()) {
                throw new ApiException(409, 'PLAN_LIST_FULL', "A plan can have up to {$max} ".str($noun)->plural().'.', ['max' => $max]);
            }
            $columns = $this->itemColumns($plan, $list, $data);
            if (($columns['portfolio_item_id'] ?? null) !== null && $plan->inspirations()->where('portfolio_item_id', $columns['portfolio_item_id'])->exists()) {
                return; // Saving the same photo twice changes nothing.
            }
            $item = $plan->{$relation}()->make();
            $this->assertClock($list, $columns);
            $item->forceFill($columns + ['sort_order' => (int) $plan->{$relation}()->max('sort_order') + 1])->save();
            $this->log($plan, $actor, "{$list}.added", $this->nameOf($list, $item));
        });
    }

    /** @param  array<string, mixed>  $data */
    public function updateItem(EventPlan $plan, User $actor, string $list, string $ulid, array $data): void
    {
        $this->change($plan, function (EventPlan $plan) use ($actor, $list, $ulid, $data): void {
            $item = $this->item($plan, $list, $ulid);
            $item->forceFill($this->itemColumns($plan, $list, $data, $item));
            if ($item->isDirty(['starts_at', 'ends_at'])) {
                $this->assertClock($list, $item->getAttributes());
            }
            $action = 'updated';
            if (array_key_exists('completed', $data) && $data['completed'] !== ($item->completed_at !== null)) {
                $action = $data['completed'] ? 'completed' : 'reopened';
                $item->forceFill(['completed_at' => $data['completed'] ? now() : null]
                    + ($list === 'tasks' ? ['completed_by_user_id' => $data['completed'] ? $actor->id : null] : []));
            }
            if (! $item->isDirty()) {
                return;
            }
            if ($item->isDirty('due_date')) {
                $item->forceFill(['reminded_at' => null]);
            }
            $item->save();
            $this->log($plan, $actor, "{$list}.{$action}", $this->nameOf($list, $item));
        });
    }

    public function removeItem(EventPlan $plan, User $actor, string $list, string $ulid): void
    {
        $this->change($plan, function (EventPlan $plan) use ($actor, $list, $ulid): void {
            $item = $this->item($plan, $list, $ulid);
            $item->delete();
            $this->log($plan, $actor, "{$list}.removed", $this->nameOf($list, $item));
        });
    }

    /** @param  list<string>  $ulids  every row of the list, in its new order */
    public function reorder(EventPlan $plan, string $list, array $ulids): void
    {
        $this->change($plan, function (EventPlan $plan) use ($list, $ulids): void {
            $relation = self::LISTS[$list]['relation'];
            $current = $plan->{$relation}()->pluck('ulid');
            if ($current->count() !== count($ulids) || $current->diff($ulids)->isNotEmpty()) {
                throw new ApiException(409, 'PLAN_LIST_CHANGED', 'This list changed in the meantime. Check the new order and try again.');
            }
            foreach ($ulids as $i => $ulid) {
                $plan->{$relation}()->reorder()->where('ulid', $ulid)->update(['sort_order' => $i]);
            }
        });
    }

    /** Adds a public supplier, or gives back the row when the plan already has it. */
    public function addSupplier(EventPlan $plan, User $actor, string $slug, ?string $categorySlug, ?string $replaces = null): void
    {
        $supplier = Supplier::query()->publiclyEligible()->where('slug', $slug)->with('categories')->first()
            ?? throw ValidationException::withMessages(['supplier' => 'This supplier is not available on foreventsPh right now.']);
        $category = $categorySlug === null
            ? $supplier->categories->sortByDesc('pivot.is_primary')->first()
            : $supplier->categories->firstWhere('slug', $categorySlug);
        if ($category === null) {
            throw ValidationException::withMessages(['category' => 'This supplier does not offer that service.']);
        }

        $this->change($plan, function (EventPlan $plan) use ($actor, $supplier, $category, $replaces): void {
            $old = $replaces === null ? null : $this->supplier($plan, $replaces);
            if ($plan->planSuppliers()->where('supplier_id', $supplier->id)->exists()) {
                if ($old === null) {
                    return;
                }
                throw ValidationException::withMessages(['supplier' => 'This supplier is already in your plan.']);
            }
            if ($plan->planSuppliers()->count() >= self::MAX_SUPPLIERS) {
                throw new ApiException(409, 'PLAN_LIST_FULL', 'A plan can have up to '.self::MAX_SUPPLIERS.' suppliers.', ['max' => self::MAX_SUPPLIERS]);
            }
            $plan->planSuppliers()->make()->forceFill([
                'supplier_id' => $supplier->id, 'supplier_category_id' => $category->id, 'status' => EventPlanSupplierStatus::Shortlisted,
            ])->save();
            // The replaced supplier stays in the plan with its notes, out of the running.
            if ($old !== null && ! in_array($old->status, EventPlanSupplierStatus::CLOSED, true)) {
                $stillPublic = Supplier::query()->publiclyEligible()->whereKey($old->supplier_id)->exists();
                $old->forceFill(['status' => $stillPublic ? EventPlanSupplierStatus::Rejected : EventPlanSupplierStatus::Unavailable])->save();
            }
            $this->log($plan, $actor, $old === null ? 'suppliers.added' : 'suppliers.replaced', $supplier->name);
        });
    }

    /** @param  array{status?: string, notes?: ?string}  $data */
    public function updateSupplier(EventPlan $plan, User $actor, string $ulid, array $data): void
    {
        $this->change($plan, function (EventPlan $plan) use ($actor, $ulid, $data): void {
            $row = $this->supplier($plan, $ulid);
            $row->forceFill(Arr::only($data, ['status', 'notes']));
            if ($row->isDirty()) {
                $status = $row->isDirty('status');
                $row->save();
                $this->log($plan, $actor, $status ? "suppliers.{$row->status->value}" : 'suppliers.updated', $row->knownName());
            }
        });
    }

    public function removeSupplier(EventPlan $plan, User $actor, string $ulid): void
    {
        $this->change($plan, function (EventPlan $plan) use ($actor, $ulid): void {
            $row = $this->supplier($plan, $ulid);
            $name = $row->knownName();
            $row->delete();
            $this->log($plan, $actor, 'suppliers.removed', $name);
        });
    }

    /** The customer sent this supplier an inquiry from the plan. Called inside the inquiry's transaction. */
    public function supplierContacted(EventPlan $plan, User $actor, Supplier $supplier): void
    {
        $this->change($plan, function (EventPlan $plan) use ($actor, $supplier): void {
            $row = $plan->planSuppliers()->where('supplier_id', $supplier->id)->first();
            if ($row === null && $plan->planSuppliers()->count() < self::MAX_SUPPLIERS) {
                $row = new EventPlanSupplier;
                $row->forceFill([
                    'event_plan_id' => $plan->id, 'supplier_id' => $supplier->id,
                    'supplier_category_id' => $supplier->categories()->where('supplier_categories.is_active', true)->orderByDesc('supplier_category_assignments.is_primary')->value('supplier_categories.id'),
                ]);
            }
            if ($row !== null && (! $row->exists || in_array($row->status, [EventPlanSupplierStatus::Suggested, EventPlanSupplierStatus::Shortlisted], true))) {
                $row->forceFill(['status' => EventPlanSupplierStatus::Contacted])->save();
            }
            $this->log($plan, $actor, 'suppliers.contacted', $supplier->name);
        });
    }

    /** Runs a change under the plan's row lock and marks the plan as updated. */
    public function change(EventPlan $plan, callable $change): void
    {
        DB::transaction(function () use ($plan, $change): void {
            $locked = EventPlan::query()->whereKey($plan->id)->lockForUpdate()->firstOrFail();
            $change($locked);
            $locked->touch();
        });
    }

    public function log(EventPlan $plan, ?User $actor, string $action, ?string $subject = null): void
    {
        $plan->activities()->make()->forceFill([
            'user_id' => $actor?->id, 'action' => $action, 'subject' => $subject === null ? null : mb_substr($subject, 0, 150),
        ])->save();
        // Only the newest are ever shown; ticking a task on and off must not fill the table.
        $oldest = $plan->activities()->skip(self::MAX_ACTIVITIES)->value('id');
        if ($oldest !== null) {
            $plan->activities()->reorder()->where('id', '<=', $oldest)->delete();
        }
    }

    /** Open entries that still count back from the event move with it; confirmed and hand-picked dates stay. */
    private function followEventDate(EventPlan $plan): void
    {
        $today = LocalDate::now();
        $plan->tasks()->whereNotNull('days_before')->whereNull('completed_at')->get()
            ->each(fn (Model $task) => $task->forceFill(['due_date' => $plan->dateBefore($task->days_before, $today), 'reminded_at' => null])->save());
        $plan->milestones()->whereNotNull('days_before')->whereNull('completed_at')->where('is_confirmed', false)->get()
            ->each(fn (Model $date) => $date->forceFill(['due_date' => $plan->dateBefore($date->days_before, $today), 'reminded_at' => null])->save());
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function columns(array $data): array
    {
        $columns = Arr::only($data, ['title', 'theme', 'style', 'setting', 'colors', 'description', 'event_date', 'event_time', 'is_date_confirmed', 'venue_name', 'guest_count', 'budget_total', 'is_budget_flexible']);
        if (array_key_exists('event_date', $data) && $data['event_date'] === null) {
            $columns['is_date_confirmed'] = false;
        }
        if (array_key_exists('event_type', $data)) {
            $columns['event_type_id'] = EventType::query()->where('slug', $data['event_type'])->value('id');
        }
        if (array_key_exists('location', $data)) {
            $columns['location_id'] = $data['location'] === null ? null : Location::query()->where('slug', $data['location'])->value('id');
        }

        return $columns;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function itemColumns(EventPlan $plan, string $list, array $data, ?Model $item = null): array
    {
        $columns = Arr::except($data, ['completed', 'supplier_category', 'assignee', 'photo', 'group', 'budget_item']);
        if (array_key_exists('supplier_category', $data)) {
            $columns['supplier_category_id'] = $data['supplier_category'] === null ? null : SupplierCategory::query()->where('slug', $data['supplier_category'])->value('id');
        }
        if (array_key_exists('group', $data)) {
            $columns['group_name'] = $data['group'];
        }
        if (array_key_exists('due_date', $data) && $data['due_date'] !== $item?->due_date?->toDateString()) {
            $columns['days_before'] = null; // Picked by hand: it no longer follows the event date.
        }
        if (array_key_exists('assignee', $data)) {
            $columns['assigned_user_id'] = $data['assignee'] === null ? null : $this->memberId($plan, $data['assignee']);
        }
        if (array_key_exists('budget_item', $data)) {
            $columns['event_plan_budget_item_id'] = $data['budget_item'] === null ? null : ($plan->budgetItems()->where('ulid', $data['budget_item'])->value('id')
                ?? throw ValidationException::withMessages(['budget_item' => 'This budget item is no longer in your plan.']));
        }
        foreach (['starts_at', 'ends_at'] as $time) {
            if (isset($data[$time])) {
                $columns[$time] = "{$data[$time]}:00"; // as the database gives it back, so an unchanged time is no change
            }
        }
        if ($list === 'inspirations' && isset($data['photo'])) {
            $columns['portfolio_item_id'] = PortfolioItem::query()->publiclyVisible()->where('item_type', PortfolioItemType::Image)->where('ulid', $data['photo'])->value('id')
                ?? throw ValidationException::withMessages(['photo' => 'This photo is no longer public.']);
        }

        return $columns;
    }

    /** An entry may run past midnight, but an end that would make it longer than half a day is a mistake. @param array<string, mixed> $columns */
    private function assertClock(string $list, array $columns): void
    {
        if ($list !== 'run-sheet' || empty($columns['ends_at']) || $columns['ends_at'] >= $columns['starts_at']) {
            return;
        }
        if (strtotime("1970-01-02 {$columns['ends_at']} UTC") - strtotime("1970-01-01 {$columns['starts_at']} UTC") > 12 * 3600) {
            throw ValidationException::withMessages(['ends_at' => 'The end time is before the start time.']);
        }
    }

    private function memberId(EventPlan $plan, string $ulid): int
    {
        $user = User::query()->where('ulid', $ulid)->first();
        if ($user === null || $plan->roleOf($user) === null) {
            throw ValidationException::withMessages(['assignee' => 'Choose someone in this plan.']);
        }

        return $user->id;
    }

    private function item(EventPlan $plan, string $list, string $ulid): Model
    {
        return $plan->{self::LISTS[$list]['relation']}()->where('ulid', $ulid)->firstOrFail();
    }

    private function supplier(EventPlan $plan, string $ulid): EventPlanSupplier
    {
        return $plan->planSuppliers()->where('ulid', $ulid)->with('supplier')->firstOrFail();
    }

    private function nameOf(string $list, Model $item): ?string
    {
        return $item->{self::LISTS[$list]['name']}; // null for a photo without a title
    }
}
