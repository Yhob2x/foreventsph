<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\EventPlanMilestoneKind;
use App\Http\Controllers\Controller;
use App\Models\EventPlanStarterList;
use App\Models\EventType;
use App\Services\EventPlans\EventPlanStarter;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** The checklist, dates and budget lines a new plan starts with, per event type (WP-6.7). Plans already made stay as they are. */
class EventPlanStarterController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function show(EventType $eventType): JsonResponse
    {
        $saved = EventPlanStarterList::query()->where('event_type_id', $eventType->id)->with('editor')->first();

        return response()->json(['data' => EventPlanStarter::toLists(EventPlanStarter::for($eventType->slug)) + [
            'event_type' => ['slug' => $eventType->slug, 'name' => $eventType->name],
            'is_default' => $saved === null,
            'updated_by' => $saved?->editor?->name,
            'updated_at' => $saved?->updated_at?->toIso8601String(),
        ]]);
    }

    public function update(Request $request, EventType $eventType): JsonResponse
    {
        $category = ['present', 'nullable', 'string', Rule::exists('supplier_categories', 'slug')];
        $days = ['required', 'integer', 'min:0', 'max:1000'];
        $data = $request->validate([
            'tasks' => ['present', 'list', 'max:60'],
            'tasks.*.group' => ['required', 'string', 'max:60'],
            'tasks.*.title' => ['required', 'string', 'max:150'],
            'tasks.*.days_before' => $days,
            'tasks.*.supplier_category' => $category,
            'milestones' => ['present', 'list', 'max:30'],
            'milestones.*.kind' => ['required', Rule::enum(EventPlanMilestoneKind::class)],
            'milestones.*.title' => ['required', 'string', 'max:150'],
            'milestones.*.days_before' => $days,
            'budget' => ['present', 'list', 'max:40'],
            'budget.*.name' => ['required', 'string', 'max:100'],
            'budget.*.supplier_category' => $category,
        ], [
            '*.*.title' => 'Row :position: write a title.',
            '*.*.name' => 'Row :position: write a name.',
            '*.*.group' => 'Row :position: write a group.',
            '*.*.days_before' => 'Row :position: enter the days before the event, from 0 to 1,000.',
            '*.*.supplier_category' => 'Row :position: choose a service from the list.',
        ]);

        DB::transaction(function () use ($request, $eventType, $data): void {
            EventType::query()->whereKey($eventType->id)->lockForUpdate()->firstOrFail(); // two first saves at once
            $list = EventPlanStarterList::query()->where('event_type_id', $eventType->id)->first() ?? new EventPlanStarterList;
            $list->forceFill(['event_type_id' => $eventType->id, 'content' => $data, 'updated_by_user_id' => $request->user()->id])->save();
            $this->audit->record('event_plan.starter_changed', $request->user(), $eventType, changes: array_map(count(...), $data));
        });

        return $this->show($eventType);
    }

    /** Back to the standard lists. */
    public function destroy(Request $request, EventType $eventType): JsonResponse
    {
        DB::transaction(function () use ($request, $eventType): void {
            if (EventPlanStarterList::query()->where('event_type_id', $eventType->id)->delete() > 0) {
                $this->audit->record('event_plan.starter_reset', $request->user(), $eventType);
            }
        });

        return $this->show($eventType);
    }
}
