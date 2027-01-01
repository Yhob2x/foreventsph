<?php

namespace App\Http\Resources\EventPlans;

use App\Enums\EventPlanMilestoneKind;
use App\Enums\EventPlanPaymentStatus;
use App\Enums\EventPlanRole;
use App\Enums\EventPlanVersionStatus;
use App\Enums\InquiryStatus;
use App\Models\EventPlan;
use App\Models\EventPlanActivity;
use App\Models\EventPlanBudgetItem;
use App\Models\EventPlanDocument;
use App\Models\EventPlanInspiration;
use App\Models\EventPlanMember;
use App\Models\EventPlanMilestone;
use App\Models\EventPlanPayment;
use App\Models\EventPlanRunSheetItem;
use App\Models\EventPlanSupplier;
use App\Models\EventPlanTask;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Services\EventPlans\EventPlanDocumentService;
use App\Services\EventPlans\EventPlanGuestService;
use App\Services\EventPlans\EventPlanSnapshot;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * A whole plan as one of its people sees it. Viewers get the plan without what the planners spent, payment dates,
 * quote notes, documents, notes on suppliers and the state of inquiries. Email addresses of open invites are for the people who manage the plan.
 *
 * @mixin EventPlan
 */
class EventPlanResource extends JsonResource
{
    public const WITH = [
        'eventType', 'location', 'owner', 'organizer', 'members.user', 'tasks.supplierCategory', 'tasks.assignee', 'budgetItems.supplierCategory',
        'milestones', 'runSheetItems', 'payments', 'documents.uploader', 'planSuppliers.supplierCategory', 'inspirations.supplierCategory', 'template', 'sourceTemplate',
    ];

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var EventPlan $plan */
        $plan = $this->resource;
        $role = $plan->roleOf($request->user());
        $canEdit = $role->canEdit();

        return self::summary($plan, $role) + [
            'description' => $plan->description,
            'style' => $plan->style,
            'setting' => $plan->setting?->value,
            'venue_name' => $plan->venue_name,
            'is_budget_flexible' => $plan->is_budget_flexible,
            'tasks' => $plan->tasks->map(fn (EventPlanTask $task) => [
                'id' => $task->ulid,
                'category' => $task->category,
                'supplier_category' => self::category($task->supplierCategory),
                'title' => $task->title,
                'priority' => $task->priority->value,
                'notes' => $task->notes,
                'due_date' => $task->due_date?->toDateString(),
                'follows_event_date' => $task->days_before !== null,
                'assignee' => $task->assignee === null ? null : ['id' => $task->assignee->ulid, 'name' => $task->assignee->name],
                'completed_at' => $task->completed_at?->toIso8601String(),
            ])->all(),
            'milestones' => $plan->milestones->when(! $canEdit, fn ($all) => $all->where('kind', '!=', EventPlanMilestoneKind::Payment)->values())->map(fn (EventPlanMilestone $date) => [
                'id' => $date->ulid,
                'kind' => $date->kind->value,
                'title' => $date->title,
                'notes' => $date->notes,
                'due_date' => $date->due_date?->toDateString(),
                'follows_event_date' => $date->days_before !== null && ! $date->is_confirmed,
                'is_confirmed' => $date->is_confirmed,
                'completed_at' => $date->completed_at?->toIso8601String(),
            ])->all(),
            'run_sheet' => $plan->runSheetItems->map(fn (EventPlanRunSheetItem $entry) => [
                'id' => $entry->ulid,
                'starts_at' => EventPlanRunSheetItem::clock($entry->starts_at),
                'ends_at' => EventPlanRunSheetItem::clock($entry->ends_at),
                'is_next_day' => $entry->is_next_day,
                'title' => $entry->title,
                'responsible' => $entry->responsible,
                'location' => $entry->location,
                'notes' => $entry->notes,
                'status' => $entry->status->value,
            ])->all(),
            'budget' => self::budget($plan, $canEdit),
            // Totals only: names and food needs are other people's data (EventPlanGuestController).
            'guests' => EventPlanGuestService::totals($plan),
            'suppliers' => self::suppliers($plan, $canEdit, $request),
            'inspirations' => self::inspirations($plan),
            'people' => self::people($plan, $role),
            'activities' => $plan->activities()->with('user')
                // Spending, payments and inquiries are for the people who plan.
                ->when(! $canEdit, fn ($q) => $q->where('action', '!=', 'suppliers.contacted')->where('action', 'not like', 'budget-items.%')->where('action', 'not like', 'payments.%')->where('action', 'not like', 'guests.%')->where('action', 'not like', 'documents.%')->where('action', 'not like', 'milestones.%'))
                ->limit(20)->get()->map(fn (EventPlanActivity $entry) => [
                    'action' => $entry->action,
                    'subject' => $entry->subject,
                    'by' => $entry->user?->name,
                    'at' => $entry->created_at->toIso8601String(),
                ])->all(),
            'source' => $plan->source_version === null ? null : [
                'title' => $plan->source_title,
                'creator_name' => $plan->source_creator_name,
                // A link only while the original can still be opened.
                'slug' => $plan->sourceTemplate !== null && $plan->sourceTemplate->newQuery()->viewable()->whereKey($plan->source_template_id)->exists() ? $plan->sourceTemplate->slug : null,
            ],
        ] + ($canEdit ? ['documents' => $plan->documents->map(fn (EventPlanDocument $file) => [
            'id' => $file->ulid,
            'name' => $file->name,
            'file_name' => $file->fileName(),
            'category' => $file->category->value,
            'size_bytes' => $file->size_bytes,
            'task' => $plan->tasks->firstWhere('id', $file->event_plan_task_id)?->ulid,
            'budget_item' => $plan->budgetItems->firstWhere('id', $file->event_plan_budget_item_id)?->ulid,
            'uploaded_by' => $file->uploader?->name,
            'uploaded_at' => $file->created_at->toIso8601String(),
            'can_delete' => EventPlanDocumentService::mayDelete($role, $file, $request->user()),
        ])->all()] : []);
    }

    /**
     * What a plan card shows. Needs eventType, location, owner, organizer, members, tasks and template.
     *
     * @return array<string, mixed>
     */
    public static function summary(EventPlan $plan, EventPlanRole $role): array
    {
        $done = $plan->tasks->whereNotNull('completed_at')->count();
        $total = $plan->tasks->count();
        $next = $plan->tasks->whereNull('completed_at')->whereNotNull('due_date')->sortBy('due_date')->first();

        return [
            'id' => $plan->ulid,
            'title' => $plan->title,
            'role' => $role->value,
            'owner_name' => $plan->owner?->name,
            'organizer_name' => $plan->organizer?->name,
            'next_task' => $next === null ? null : ['title' => $next->title, 'due_date' => $next->due_date->toDateString()],
            'event_type' => ['slug' => $plan->eventType->slug, 'name' => $plan->eventType->name],
            'theme' => $plan->theme,
            'colors' => $plan->colors ?? [],
            'event_date' => $plan->event_date?->toDateString(),
            'event_time' => $plan->event_time,
            'is_date_confirmed' => $plan->is_date_confirmed,
            'days_left' => $plan->event_date === null ? null : (int) LocalDate::now()->startOfDay()->diffInDays($plan->event_date->copy()->shiftTimezone(LocalDate::TIMEZONE)),
            'location' => $plan->location === null ? null : ['slug' => $plan->location->slug, 'name' => $plan->location->name],
            'guest_count' => $plan->guest_count,
            'budget_total' => $plan->budget_total,
            'currency' => $plan->currency,
            'progress' => ['done' => $done, 'total' => $total, 'percent' => $total === 0 ? 0 : intdiv($done * 100, $total)],
            'publication' => ['state' => $plan->template === null ? 'private' : ($plan->template->hidden_at !== null ? 'hidden' : $plan->template->visibility->value)],
            'updated_at' => $plan->updated_at->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> the owner's view of what is published, waiting or refused */
    public static function publication(EventPlan $plan): array
    {
        $template = $plan->template()->with('liveVersion')->first();
        $latest = $template?->versions()->first();

        return [
            'state' => $template === null ? 'private' : ($template->hidden_at !== null ? 'hidden' : $template->visibility->value),
            'hidden_reason' => $template?->hidden_reason,
            'slug' => $template?->live_version_id === null ? null : $template->slug,
            'live_version' => $template?->liveVersion?->version,
            'published_at' => $template?->liveVersion?->consented_at->toIso8601String(),
            'review' => $latest === null || $latest->status === EventPlanVersionStatus::Unreviewed ? null : [
                'version' => $latest->version,
                'status' => $latest->status->value,
                'submitted_at' => $latest->consented_at->toIso8601String(),
                'reason' => $latest->status === EventPlanVersionStatus::Rejected ? $latest->review_reason : null,
            ],
            'copies' => $template?->copies_count ?? 0,
            'views' => $template?->views_count ?? 0,
            'suspended' => $plan->owner->plan_publishing_suspended_at !== null,
        ];
    }

    /** @return array{slug: string, name: string}|null */
    public static function category(?SupplierCategory $category): ?array
    {
        return $category === null ? null : ['slug' => $category->slug, 'name' => $category->name];
    }

    /**
     * Totals are exact decimals, added without floats. What an item costs so far is its actual cost, or what was paid
     * for it when that is more, so a payment written down without an actual cost still counts.
     *
     * @return array<string, mixed>
     */
    private static function budget(EventPlan $plan, bool $canEdit): array
    {
        $add = fn (Collection $rows, string $column): string => $rows->reduce(fn (string $sum, Model $row) => bcadd($sum, $row->{$column} ?? '0', 2), '0.00');
        $paid = $canEdit ? $plan->payments->groupBy('event_plan_budget_item_id')->map(fn (Collection $rows) => $add($rows, 'amount')) : collect();
        $cost = fn (EventPlanBudgetItem $item): ?string => match (true) {
            ! $paid->has($item->id) => $item->actual_amount,
            $item->actual_amount !== null && bccomp($item->actual_amount, $paid[$item->id], 2) > 0 => $item->actual_amount,
            default => $paid[$item->id],
        };
        $planned = $add($plan->budgetItems, 'planned_amount');
        $total = $plan->budget_total;
        $budget = [
            'items' => $plan->budgetItems->map(fn (EventPlanBudgetItem $item) => [
                'id' => $item->ulid,
                'name' => $item->name,
                'supplier_category' => self::category($item->supplierCategory),
                'planned_amount' => $item->planned_amount,
            ] + ($canEdit ? [
                'quoted_amount' => $item->quoted_amount,
                'actual_amount' => $item->actual_amount,
                'paid_amount' => $paid->get($item->id),
                // Below zero: it costs more than planned.
                'difference' => $cost($item) === null || $item->planned_amount === null ? null : bcsub($item->planned_amount, $cost($item), 2),
                'payment_status' => self::paymentStatus($item, $paid->get($item->id))->value,
                'quote_notes' => $item->quote_notes,
                'is_over' => $cost($item) !== null && $item->planned_amount !== null && bccomp($cost($item), $item->planned_amount, 2) > 0,
            ] : []))->all(),
            'planned' => $planned,
            'unplanned' => $total === null ? null : bcsub($total, $planned, 2),
            'is_overplanned' => $total !== null && bccomp($planned, $total, 2) > 0,
        ];
        if ($canEdit) {
            // Payments without a budget item are under the key ''.
            $actual = $plan->budgetItems->reduce(fn (string $sum, EventPlanBudgetItem $item) => bcadd($sum, $cost($item) ?? '0', 2), $paid->get('', '0.00'));
            $allPaid = $add($plan->payments, 'amount');
            // A quote is owed once a part of it was paid; before that it is only an offer.
            $toPay = $plan->budgetItems->reduce(function (string $sum, EventPlanBudgetItem $item) use ($paid): string {
                $part = $paid->get($item->id);
                $left = bcsub($item->actual_amount ?? ($part === null ? '0' : $item->quoted_amount) ?? '0', $part ?? '0', 2);

                return bccomp($left, '0', 2) > 0 ? bcadd($sum, $left, 2) : $sum;
            }, '0.00');
            $budget += [
                'payments' => $plan->payments->map(fn (EventPlanPayment $payment) => [
                    'id' => $payment->ulid,
                    'description' => $payment->description,
                    'amount' => $payment->amount,
                    'paid_on' => $payment->paid_on->toDateString(),
                    'budget_item' => $plan->budgetItems->firstWhere('id', $payment->event_plan_budget_item_id)?->ulid,
                    'notes' => $payment->notes,
                ])->all(),
                'quoted' => $add($plan->budgetItems, 'quoted_amount'),
                'paid_total' => $allPaid,
                'to_pay' => $toPay,
                'used_percent' => $total === null || bccomp($total, '0', 2) === 0 ? null : (int) bcdiv(bcmul($actual, '100', 2), $total, 0),
                'actual' => $actual,
                'remaining' => $total === null ? null : bcsub($total, $actual, 2),
                'is_overspent' => $total !== null && bccomp($actual, $total, 2) > 0,
            ];
        }

        return $budget;
    }

    /** Written-down payments decide; without any, the planners' own mark. */
    private static function paymentStatus(EventPlanBudgetItem $item, ?string $paid): EventPlanPaymentStatus
    {
        $price = $item->actual_amount ?? $item->quoted_amount;

        return match (true) {
            $paid === null => $item->payment_status,
            $price !== null && bccomp($paid, $price, 2) >= 0 => EventPlanPaymentStatus::Paid,
            $price === null && $item->payment_status === EventPlanPaymentStatus::Paid => EventPlanPaymentStatus::Paid,
            default => EventPlanPaymentStatus::Partial,
        };
    }

    /** @return list<array<string, mixed>> */
    private static function suppliers(EventPlan $plan, bool $canEdit, Request $request): array
    {
        $ids = $plan->planSuppliers->pluck('supplier_id');
        $cards = EventPlanSnapshot::supplierCards($ids->all(), $request);
        $covering = $plan->location === null ? null : Supplier::query()->whereKey($ids)->matchingDiscovery(['location' => $plan->location->slug])->pluck('id');
        // The latest inquiry sent from this plan, per supplier.
        $inquiries = $canEdit ? $plan->inquiries()->whereIn('supplier_id', $ids)->orderBy('id')->get(['id', 'supplier_id', 'status', 'is_spam_flagged', 'created_at'])->keyBy('supplier_id') : collect();

        return $plan->planSuppliers->map(function (EventPlanSupplier $row) use ($cards, $covering, $inquiries, $canEdit): array {
            $inquiry = $inquiries->get($row->supplier_id);

            return [
                'id' => $row->ulid,
                'category' => self::category($row->supplierCategory),
                'status' => $row->status->value,
                'is_from_copy' => $row->is_from_copy,
                'available' => $cards->has($row->supplier_id),
                'supplier' => $cards->get($row->supplier_id),
                'serves_location' => $covering?->contains($row->supplier_id),
            ] + ($canEdit ? ['notes' => $row->notes, 'inquiry' => $inquiry === null ? null : self::inquiry($inquiry)] : []);
        })->all();
    }

    /** @return array{sent_at: string, status: string} */
    private static function inquiry(SupplierInquiry $inquiry): array
    {
        return [
            'sent_at' => $inquiry->created_at->toIso8601String(),
            // Same rule as the customer's inquiry list: a flagged inquiry reads as just sent.
            'status' => ($inquiry->is_spam_flagged ? InquiryStatus::New : $inquiry->status)->value,
        ];
    }

    /** @return list<array<string, mixed>> */
    private static function inspirations(EventPlan $plan): array
    {
        /** @var Collection<int, array<string, mixed>> $photos */
        $photos = EventPlanSnapshot::photos($plan->inspirations->pluck('portfolio_item_id')->filter()->all());

        return $plan->inspirations->map(fn (EventPlanInspiration $entry) => [
            'id' => $entry->ulid,
            'title' => $entry->title,
            'group' => $entry->group_name,
            'notes' => $entry->notes,
            'link_url' => $entry->link_url,
            'supplier_category' => self::category($entry->supplierCategory),
            'is_photo' => $entry->portfolio_item_id !== null,
            'photo' => $photos->get($entry->portfolio_item_id), // null when the photo is no longer public
        ])->all();
    }

    /** @return list<array<string, mixed>> the owner first, then members; open invites for those who manage the plan only */
    private static function people(EventPlan $plan, EventPlanRole $role): array
    {
        $manages = $role->canManage();

        return [
            ['id' => null, 'user' => $plan->owner?->ulid, 'name' => $plan->owner?->name, 'role' => EventPlanRole::Owner->value, 'pending' => false],
            ...$plan->members->filter(fn (EventPlanMember $m) => $m->user_id !== null || $manages)->map(fn (EventPlanMember $m) => [
                'id' => $m->ulid,
                'user' => $m->user?->ulid,
                'name' => $m->user?->name,
                'role' => $m->role->value,
                'pending' => $m->user_id === null,
            ] + ($manages && $m->user_id === null ? ['email' => $m->email, 'expired' => ! $m->isPending(), 'expires_at' => $m->expires_at?->toIso8601String()] : []))->values(),
        ];
    }
}
