<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\VerificationStatus;
use App\Http\Controllers\Controller;
use App\Models\MediaAsset;
use App\Models\SupplierVerification;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class VerificationController extends Controller
{
    public function __construct(
        private readonly SupplierVerificationService $verifications,
        private readonly AuditLogger $audit,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(array_column(VerificationStatus::cases(), 'value'))],
            'q' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        // A deleted business has nothing left to decide.
        $query = SupplierVerification::query()
            ->whereHas('supplier', fn ($supplier) => $supplier->when($filters['q'] ?? null,
                fn ($query, string $q) => $query->where('name', 'like', '%'.addcslashes($q, '%_\\').'%')))
            ->whereNotExists(fn ($subquery) => $subquery->selectRaw('1')
                ->from('supplier_verifications as newer')
                ->whereColumn('newer.supplier_id', 'supplier_verifications.supplier_id')
                ->whereColumn('newer.id', '>', 'supplier_verifications.id'))
            ->with('supplier:id,ulid,name,slug,status,verification_status')
            ->withCount('evidence');
        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }
        // Whoever waits longest comes first.
        if (($filters['status'] ?? null) === VerificationStatus::Pending->value) {
            $query->oldest('submitted_at')->orderBy('id');
        } else {
            $query->latest('submitted_at');
        }

        $page = $query->paginate(20)->through(fn (SupplierVerification $record) => [
            'id' => $record->ulid,
            'status' => $record->status->value,
            'submitted_at' => $record->submitted_at?->toIso8601String(),
            'evidence_count' => $record->evidence_count,
            'supplier' => [
                'id' => $record->supplier->ulid,
                'name' => $record->supplier->name,
                'slug' => $record->supplier->slug,
                'publication_status' => $record->supplier->status->value,
                'verification_status' => $record->supplier->verification_status->value,
            ],
        ]);

        return response()->json(['data' => $page->items(), 'meta' => [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
        ]]);
    }

    public function show(Request $request, string $verification): JsonResponse
    {
        $record = SupplierVerification::query()->with(['supplier', 'evidence.mediaAsset'])->where('ulid', $verification)->firstOrFail();
        $this->audit->record('supplier.verification.review_viewed', $request->user(), $record, changes: [
            'evidence_count' => $record->evidence->count(),
        ]);

        return response()->json(['data' => $this->resource($record)]);
    }

    public function downloadEvidence(Request $request, string $verification, string $evidence): mixed
    {
        $record = SupplierVerification::query()->where('ulid', $verification)->firstOrFail();
        $item = $record->evidence()->with('mediaAsset')->where('ulid', $evidence)->firstOrFail();
        $asset = $item->mediaAsset;
        abort_unless($asset instanceof MediaAsset && $asset->visibility->value === 'private', 404);
        abort_unless(Storage::disk($asset->disk)->exists($asset->path), 404);

        $this->audit->record('supplier.verification.evidence_downloaded', $request->user(), $item, changes: [
            'evidence_type' => $item->evidence_type,
            'mime_type' => $asset->mime_type,
        ]);

        return Storage::disk($asset->disk)->download(
            $asset->path,
            'business-evidence-'.$asset->ulid.'.'.pathinfo($asset->path, PATHINFO_EXTENSION),
            ['Content-Type' => $asset->mime_type, 'X-Content-Type-Options' => 'nosniff'],
        );
    }

    public function deleteEvidence(Request $request, string $verification, string $evidence): Response
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']]);
        $record = SupplierVerification::where('ulid', $verification)->firstOrFail();
        $item = $record->evidence()->with('mediaAsset')->where('ulid', $evidence)->firstOrFail();

        DB::transaction(function () use ($request, $item, $data): void {
            $asset = $item->mediaAsset;
            $this->audit->record('supplier.verification.evidence_removed', $request->user(), $item, reason: $data['reason'], changes: [
                'evidence_type' => $item->evidence_type,
                'file_removed' => $asset !== null,
            ]);
            $item->delete();
            if ($asset !== null) {
                $disk = $asset->disk;
                $path = $asset->path;
                $asset->forceDelete();
                DB::afterCommit(fn () => Storage::disk($disk)->delete($path));
            }
        });

        return response()->noContent();
    }

    public function approve(Request $request, string $verification): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:2000'],
            // The name and Page the admin was looking at.
            'seen' => ['sometimes', 'array:name,facebook_url'],
            'seen.name' => ['required_with:seen', 'string'],
            'seen.facebook_url' => ['nullable', 'string'],
        ]);
        $record = SupplierVerification::where('ulid', $verification)->firstOrFail();
        $seen = isset($data['seen']) ? ['name' => $data['seen']['name'], 'facebook_url' => $data['seen']['facebook_url'] ?? null] : null;
        $updated = $this->verifications->decide($record, $request->user(), VerificationStatus::Verified, $data['reason'] ?? null, $seen);

        return response()->json(['data' => $this->resource($updated)]);
    }

    public function requestInfo(Request $request, string $verification): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']]);
        $record = SupplierVerification::where('ulid', $verification)->firstOrFail();
        $updated = $this->verifications->decide($record, $request->user(), VerificationStatus::NeedsInfo, $data['reason']);

        return response()->json(['data' => $this->resource($updated)]);
    }

    public function reject(Request $request, string $verification): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']]);
        $record = SupplierVerification::where('ulid', $verification)->firstOrFail();
        $updated = $this->verifications->decide($record, $request->user(), VerificationStatus::Rejected, $data['reason']);

        return response()->json(['data' => $this->resource($updated)]);
    }

    public function revoke(Request $request, string $verification): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']]);
        $record = SupplierVerification::where('ulid', $verification)->firstOrFail();
        $updated = $this->verifications->revoke($record, $request->user(), $data['reason']);

        return response()->json(['data' => $this->resource($updated)]);
    }

    private function resource(SupplierVerification $record): array
    {
        $others = fn () => SupplierVerification::query()->where('supplier_id', $record->supplier_id);

        return [
            'id' => $record->ulid,
            'status' => $record->status->value,
            'supplier_note' => $record->supplier_note,
            'decision_reason' => $record->decision_reason,
            'submitted_at' => $record->submitted_at?->toIso8601String(),
            'reviewed_at' => $record->reviewed_at?->toIso8601String(),
            // The record before this one holds the earlier evidence; only the newest one can be decided.
            'previous_id' => $others()->where('id', '<', $record->id)->latest('id')->value('ulid'),
            'is_latest' => ! $others()->where('id', '>', $record->id)->exists(),
            'supplier' => [
                'id' => $record->supplier?->ulid,
                'name' => $record->supplier?->name,
                'slug' => $record->supplier?->slug,
                'status' => $record->supplier?->status?->value,
                'facebook_url' => $record->supplier?->facebook_url,
            ],
            'shared_contacts' => $record->supplier ? $this->verifications->sharedContacts($record->supplier) : [],
            'evidence' => $record->evidence->map(fn ($item) => [
                'id' => $item->ulid,
                'type' => $item->evidence_type,
                'url' => $item->url,
                'note' => $item->note,
                'file_name' => $item->mediaAsset ? basename($item->mediaAsset->path) : null,
                'mime_type' => $item->mediaAsset?->mime_type,
                'size_bytes' => $item->mediaAsset?->size_bytes,
                'download_url' => $item->mediaAsset ? '/api/v1/admin/verifications/'.$record->ulid.'/evidence/'.$item->ulid.'/download' : null,
            ])->values(),
        ];
    }
}
