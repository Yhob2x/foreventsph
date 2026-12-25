<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\ContentReportStatus;
use App\Enums\ContentReportTarget;
use App\Http\Controllers\Controller;
use App\Models\ContentReport;
use App\Services\Moderation\ContentReportService;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

/** Admin content reports (WP-2.11). Reporter emails are shown to admins only, never to suppliers. */
class ContentReportController extends Controller
{
    public function __construct(private readonly ContentReportService $reports) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::enum(ContentReportStatus::class)],
            'q' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $status = $filters['status'] ?? ContentReportStatus::Open->value;
        // Open reports: whoever waits longest comes first.
        $direction = $status === ContentReportStatus::Open->value ? 'asc' : 'desc';
        $page = ContentReport::query()
            ->where('status', $status)
            // The business of the report, also a deleted one. An event plan has none, so its title counts.
            ->when($filters['q'] ?? null, function ($query, string $q) {
                $like = '%'.addcslashes($q, '%_\\').'%';
                $query->where(fn ($query) => $query
                    ->whereHas('supplier', fn ($supplier) => $supplier->withTrashed()->where('name', 'like', $like))
                    ->orWhereHas('eventPlanTemplate', fn ($plan) => $plan->where('title', 'like', $like)));
            })
            ->with(['supplier' => fn ($q) => $q->withTrashed(), 'portfolioItem' => fn ($q) => $q->withTrashed()->with('mediaAsset'), 'inquiryMessage' => fn ($q) => $q->withTrashed(), 'eventPlanTemplate'])
            ->orderBy('created_at', $direction)->orderBy('id', $direction)->paginate(20);

        // Unresolved reports per target, for the "N open reports" hint on each card.
        $open = ContentReport::query()->whereIn('status', ContentReportService::UNRESOLVED)
            ->where(fn ($q) => $q->whereIn('supplier_id', $page->getCollection()->pluck('supplier_id')->filter()->unique())
                ->orWhereIn('event_plan_template_id', $page->getCollection()->pluck('event_plan_template_id')->filter()->unique()))
            ->selectRaw('target_type, supplier_id, portfolio_item_id, inquiry_message_id, event_plan_template_id, count(*) as total')
            ->groupBy('target_type', 'supplier_id', 'portfolio_item_id', 'inquiry_message_id', 'event_plan_template_id')->get()
            ->mapWithKeys(fn ($row) => [$this->targetKey($row) => (int) $row->total]);

        return response()->json([
            'data' => $page->getCollection()->map(fn (ContentReport $report) => $this->summary($report, $open))->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    /** The reported private message (WP-2.6): that one message only, and every read is audited (US-M18-01). */
    public function message(Request $request, ContentReport $report, AuditLogger $audit): JsonResponse
    {
        abort_if($report->target_type !== ContentReportTarget::InquiryMessage, 404);
        $message = $report->inquiryMessage()->withTrashed()->firstOrFail();
        $audit->record('content_report.message_viewed', $request->user(), $report, changes: ['message_id' => $message->ulid]);

        return response()->json(['data' => ['body' => $message->body]]);
    }

    public function dismiss(Request $request, ContentReport $report): JsonResponse
    {
        $data = $request->validate(['note' => ['required', 'string', 'min:5', 'max:2000']]);

        return $this->resolved($this->reports->dismiss($report, $request->user(), trim($data['note'])));
    }

    public function action(Request $request, ContentReport $report): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['remove_item', 'remove_message', 'hide_plan', 'suspend_supplier'])],
            'note' => ['required', 'string', 'min:5', 'max:2000'],
            'shown_reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        return $this->resolved($this->reports->act($report, $request->user(), $data['action'], trim($data['note']), trim($data['shown_reason'])));
    }

    private function resolved(int $count): JsonResponse
    {
        return response()->json(['data' => ['resolved_count' => $count]]);
    }

    private function targetKey(ContentReport $report): string
    {
        return implode('|', [$report->target_type->value, $report->supplier_id, $report->portfolio_item_id, $report->inquiry_message_id, $report->event_plan_template_id]);
    }

    private function summary(ContentReport $report, Collection $open): array
    {
        $supplier = $report->supplier;
        $item = $report->portfolioItem;
        $variants = $item?->mediaAsset?->publicVariants() ?? [];
        $message = $report->inquiryMessage;
        $thumb = $variants['thumb'] ?? $variants['card'] ?? null;

        return [
            'id' => $report->ulid,
            'status' => $report->status->value,
            'reason' => $report->reason->value,
            'details' => $report->details,
            'reporter_email' => $report->reporter_email,
            'created_at' => $report->created_at?->toIso8601String(),
            'resolved_at' => $report->resolved_at?->toIso8601String(),
            'resolution_note' => $report->resolution_note,
            'open_reports_on_target' => $open->get($this->targetKey($report), 0),
            'target' => [
                'type' => $report->target_type->value,
                'supplier' => $supplier === null ? null : [
                    'id' => $supplier->ulid, 'name' => $supplier->name, 'slug' => $supplier->slug, 'status' => $supplier->status->value, 'deleted' => $supplier->trashed(),
                ],
                'item' => $item === null ? null : [
                    'id' => $item->ulid,
                    'type' => $item->item_type->value,
                    'caption' => $item->caption,
                    'thumb_url' => $thumb['url'] ?? null,
                    'moderation_status' => $item->moderation_status->value,
                ],
                // Without the text: that needs the audited message endpoint.
                'message' => $message === null ? null : [
                    'id' => $message->ulid,
                    'from' => $message->sender_role->value,
                    'sent_at' => $message->created_at?->toIso8601String(),
                    'removed' => $message->trashed(),
                ],
                'event_plan' => $report->eventPlanTemplate === null ? null : [
                    'id' => $report->eventPlanTemplate->ulid,
                    'title' => $report->eventPlanTemplate->title,
                    'slug' => $report->eventPlanTemplate->slug,
                    'creator_name' => $report->eventPlanTemplate->creator_name,
                    'hidden' => $report->eventPlanTemplate->hidden_at !== null,
                ],
            ],
        ];
    }
}
