<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\ContentReportStatus;
use App\Http\Controllers\Controller;
use App\Models\ContentReport;
use App\Services\Moderation\ContentReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/** Admin content reports (WP-2.11). Reporter emails are shown to admins only, never to suppliers. */
class ContentReportController extends Controller
{
    public function __construct(private readonly ContentReportService $reports) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::enum(ContentReportStatus::class)],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $page = ContentReport::query()
            ->where('status', $filters['status'] ?? ContentReportStatus::Open->value)
            ->with(['supplier' => fn ($q) => $q->withTrashed(), 'portfolioItem' => fn ($q) => $q->withTrashed()->with('mediaAsset')])
            ->latest()->orderByDesc('id')->paginate(20);

        // Unresolved reports per target, for the "N open reports" hint on each card.
        $open = ContentReport::query()->whereIn('status', ContentReportService::UNRESOLVED)
            ->whereIn('supplier_id', $page->getCollection()->pluck('supplier_id')->unique())
            ->selectRaw('target_type, supplier_id, portfolio_item_id, count(*) as total')
            ->groupBy('target_type', 'supplier_id', 'portfolio_item_id')->get()
            ->mapWithKeys(fn ($row) => [$this->targetKey($row->target_type, $row->supplier_id, $row->portfolio_item_id) => (int) $row->total]);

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

    public function dismiss(Request $request, ContentReport $report): JsonResponse
    {
        $data = $request->validate(['note' => ['required', 'string', 'min:5', 'max:2000']]);

        return $this->resolved($this->reports->dismiss($report, $request->user(), trim($data['note'])));
    }

    public function action(Request $request, ContentReport $report): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['remove_item', 'suspend_supplier'])],
            'note' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        return $this->resolved($this->reports->act($report, $request->user(), $data['action'], trim($data['note'])));
    }

    private function resolved(int $count): JsonResponse
    {
        return response()->json(['data' => ['resolved_count' => $count]]);
    }

    private function targetKey(mixed $type, mixed $supplierId, mixed $itemId): string
    {
        return ($type instanceof \BackedEnum ? $type->value : $type).'|'.$supplierId.'|'.($itemId ?? '');
    }

    private function summary(ContentReport $report, Collection $open): array
    {
        $supplier = $report->supplier;
        $item = $report->portfolioItem;
        $variants = $item?->mediaAsset?->variants ?? [];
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
            'open_reports_on_target' => $open->get($this->targetKey($report->target_type, $report->supplier_id, $report->portfolio_item_id), 0),
            'target' => [
                'type' => $report->target_type->value,
                'supplier' => $supplier === null ? null : [
                    'id' => $supplier->ulid, 'name' => $supplier->name, 'slug' => $supplier->slug, 'status' => $supplier->status->value,
                ],
                'item' => $item === null ? null : [
                    'id' => $item->ulid,
                    'type' => $item->item_type->value,
                    'caption' => $item->caption,
                    'thumb_url' => is_array($thumb) && isset($thumb['path']) ? Storage::disk($thumb['disk'] ?? 'public')->url($thumb['path']) : null,
                    'moderation_status' => $item->moderation_status->value,
                ],
            ],
        ];
    }
}
