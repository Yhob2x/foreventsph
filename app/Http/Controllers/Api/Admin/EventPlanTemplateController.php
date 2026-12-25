<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\EventPlanVersionStatus;
use App\Enums\EventPlanVisibility;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicEventPlanResource;
use App\Models\AuditLog;
use App\Models\EventPlanTemplate;
use App\Models\EventPlanTemplateVersion;
use App\Services\EventPlans\EventPlanPublicationService;
use App\Services\EventPlans\EventPlanSnapshot;
use App\Services\Moderation\ContentReportService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Admin: published event plans (WP-6.1). Admins read published snapshots only; no endpoint opens the private plan
 * behind one. Every decision needs a reason and is audited by EventPlanPublicationService.
 */
class EventPlanTemplateController extends Controller
{
    private const STATUSES = ['pending', 'published', 'unlisted', 'hidden', 'reported', 'rejected'];

    public function __construct(private readonly EventPlanPublicationService $publications) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['status' => ['nullable', Rule::in(self::STATUSES)], 'page' => ['nullable', 'integer', 'min:1']]);
        $status = $data['status'] ?? 'pending';
        $query = $this->query($status);
        // Whoever waits longest comes first. Shared plans: the newest version first, because admins check them after they
        // are live, and a view or a copy must not move them. Everything else newest first.
        $page = (match ($status) {
            'pending' => $query->orderBy('updated_at')->orderBy('id'),
            'published', 'unlisted' => $query->orderByDesc('live_version_id'),
            default => $query->orderByDesc('updated_at')->orderByDesc('id'),
        })
            ->with(['eventType', 'location', 'owner'])->withCount(['reports as open_reports' => fn (Builder $q) => $q->whereIn('status', ContentReportService::UNRESOLVED)])
            ->paginate(20);
        $cards = PublicEventPlanResource::cards($page->getCollection());

        return response()->json([
            'data' => $page->getCollection()->values()->map(fn (EventPlanTemplate $template, int $i) => $this->summary($template) + $cards[$i])->all(),
            'counts' => ['pending' => $this->query('pending')->count(), 'reported' => $this->query('reported')->count()],
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    /** The version waiting for a decision, else the live one, else the newest. */
    public function show(Request $request, EventPlanTemplate $template, EventPlanSnapshot $snapshots): JsonResponse
    {
        $template->load(['eventType', 'location', 'owner', 'versions.reviewer'])
            ->loadCount(['reports as open_reports' => fn (Builder $q) => $q->whereIn('status', ContentReportService::UNRESOLVED)]);
        $shown = $template->versions->firstWhere('status', EventPlanVersionStatus::Pending)
            ?? $template->versions->firstWhere('id', $template->live_version_id) ?? $template->versions->first();

        return response()->json(['data' => $this->summary($template) + [
            'version' => ['number' => $shown->version, 'status' => $shown->status->value, 'is_live' => $shown->id === $template->live_version_id],
            'content' => ['title' => $shown->snapshot['title'], 'creator_name' => $shown->snapshot['creator_name']] + $snapshots->present($shown->snapshot, $request),
            'versions' => $template->versions->map(fn (EventPlanTemplateVersion $version) => [
                'number' => $version->version,
                'visibility' => $version->visibility->value,
                'status' => $version->status->value,
                'is_live' => $version->id === $template->live_version_id,
                'submitted_at' => $version->consented_at->toIso8601String(),
                'reviewed_at' => $version->reviewed_at?->toIso8601String(),
                'reviewed_by' => $version->reviewer?->name,
                'reason' => $version->review_reason,
            ])->all(),
            'history' => AuditLog::query()->with('actor:id,name')->where('auditable_type', $template->getMorphClass())->where('auditable_id', $template->id)
                ->latest('id')->limit(50)->get()->map(fn (AuditLog $log) => [
                    'action' => $log->action, 'by' => $log->actor?->name, 'reason' => $log->reason, 'changes' => $log->changes, 'at' => $log->created_at->toIso8601String(),
                ])->all(),
        ]]);
    }

    public function decide(Request $request, EventPlanTemplate $template, string $action): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            'version' => [Rule::requiredIf(in_array($action, ['approve', 'reject'], true)), 'integer', 'min:1'],
        ]);
        $admin = $request->user();
        $reason = trim($data['reason']);
        match ($action) {
            'approve', 'reject' => $this->publications->review($template, $admin, (int) $data['version'], $action, $reason),
            'hide' => $this->publications->hide($template, $admin, $reason),
            'restore' => $this->publications->restore($template, $admin, $reason),
            'suspend-publishing' => $this->publications->setPublishing($template, $admin, false, $reason),
            'allow-publishing' => $this->publications->setPublishing($template, $admin, true, $reason),
        };

        return response()->json(['data' => $this->summary($template->fresh(['owner'])->loadCount(['reports as open_reports' => fn (Builder $q) => $q->whereIn('status', ContentReportService::UNRESOLVED)]))]);
    }

    private function query(string $status): Builder
    {
        $has = fn (EventPlanVersionStatus $s) => fn (Builder $q) => $q->where('status', $s);

        return match ($status) {
            'pending' => EventPlanTemplate::query()->whereHas('versions', $has(EventPlanVersionStatus::Pending)),
            'published', 'unlisted' => EventPlanTemplate::query()->whereNull('hidden_at')
                ->where('visibility', $status === 'published' ? EventPlanVisibility::Public : EventPlanVisibility::Unlisted),
            'hidden' => EventPlanTemplate::query()->whereNotNull('hidden_at'),
            'reported' => EventPlanTemplate::query()->whereHas('reports', fn (Builder $q) => $q->whereIn('status', ContentReportService::UNRESOLVED)),
            // Refused, with nothing newer submitted since.
            'rejected' => EventPlanTemplate::query()->whereHas('versions', fn (Builder $q) => $q->where('status', EventPlanVersionStatus::Rejected)
                ->whereRaw('version = (SELECT MAX(newer.version) FROM event_plan_template_versions newer WHERE newer.event_plan_template_id = event_plan_template_versions.event_plan_template_id)')),
        };
    }

    /** @return array<string, mixed> */
    private function summary(EventPlanTemplate $template): array
    {
        return [
            'id' => $template->ulid,
            'state' => $this->publications->state($template),
            'has_live_version' => $template->live_version_id !== null,
            'open_reports' => (int) $template->open_reports,
            'views' => $template->views_count,
            'copies' => $template->copies_count,
            // The public page, while there is one.
            'slug' => $template->live_version_id !== null && $template->hidden_at === null ? $template->slug : null,
            'creator' => [
                'id' => $template->owner->ulid,
                'account_name' => $template->owner->name,
                'publishing_suspended' => $template->owner->plan_publishing_suspended_at !== null,
            ],
        ];
    }
}
