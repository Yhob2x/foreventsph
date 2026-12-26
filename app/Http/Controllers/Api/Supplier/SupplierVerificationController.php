<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Models\SupplierVerification;
use App\Services\Suppliers\SupplierVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class SupplierVerificationController extends Controller
{
    public function __construct(private readonly SupplierVerificationService $verifications) {}

    public function show(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $latest = $supplier->verifications()->with('evidence.mediaAsset')->latest('id')->first();
        // Evidence and the owner's note are owner-only (SupplierPolicy); editors see the status and admin feedback.
        $owner = Gate::allows('manageTeam', $supplier);

        return response()->json(['data' => [
            'status' => $supplier->verification_status?->value ?? 'not_submitted',
            'latest' => $latest ? $this->resource($latest, false, $owner) : null,
        ]]);
    }

    public function submitForReview(Request $request, Supplier $supplier): JsonResponse
    {
        $updated = $this->verifications->submitForPublication($supplier, $request->user());

        return response()->json(['data' => [
            'id' => $updated->ulid,
            'status' => $updated->status->value,
            'submitted_at' => $updated->submitted_at?->toIso8601String(),
        ]]);
    }

    public function store(Request $request, Supplier $supplier): JsonResponse
    {
        // Ownership before validation: anyone but the owner gets 404 (as submit() answers), not validation detail.
        abort_unless(Gate::allows('manageTeam', $supplier), 404);
        $data = $request->validate([
            'supplier_note' => ['nullable', 'string', 'max:2000'],
            'evidence' => ['required', 'array', 'min:1', 'max:10'],
            'evidence.*.type' => ['required', 'string', 'in:business_document,business_page,portfolio,other'],
            'evidence.*.url' => ['nullable', 'url:https', 'max:500', 'not_regex:~^https://[^/?#]*@~i', 'required_without:evidence.*.file'],
            'evidence.*.file' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:10240', 'required_without:evidence.*.url'],
            'evidence.*.note' => ['nullable', 'string', 'max:500'],
        ], [
            'evidence.required' => 'Add at least one file or business-evidence link.',
            'evidence.min' => 'Add at least one file or business-evidence link.',
            'evidence.*.url.not_regex' => 'The link in Evidence :position must not have a name or password before the website address.',
            'evidence.*.file.uploaded' => 'The file in Evidence :position could not be uploaded. Choose a file of 10 MB or smaller, or try again.',
            'evidence.*.file.max' => 'The file in Evidence :position is larger than 10 MB. Choose a smaller file.',
            'evidence.*.file.mimes' => 'The file in Evidence :position must be a PDF, JPG, PNG or WebP.',
        ]);

        foreach ($data['evidence'] as $index => $entry) {
            if (empty($entry['file']) && empty($entry['url'])) {
                throw ValidationException::withMessages(["evidence.{$index}" => 'Each evidence item needs a file or an HTTPS link.']);
            }
            if (! empty($entry['file']) && ! empty($entry['url'])) {
                throw ValidationException::withMessages(["evidence.{$index}" => 'Use either a file or a link for each evidence item.']);
            }
        }

        $record = $this->verifications->submit($supplier, $request->user(), $data);

        return response()->json(['data' => $this->resource($record, true)], 201);
    }

    private function resource(SupplierVerification $verification, bool $includePrivatePaths, bool $withEvidence = true): array
    {
        return [
            'id' => $verification->ulid,
            'status' => $verification->status->value,
            'supplier_note' => $withEvidence ? $verification->supplier_note : null,
            'decision_reason' => $verification->decision_reason,
            'submitted_at' => $verification->submitted_at?->toIso8601String(),
            'reviewed_at' => $verification->reviewed_at?->toIso8601String(),
            'evidence' => collect($withEvidence ? $verification->evidence : [])->map(fn ($item) => [
                'id' => $item->ulid,
                'type' => $item->evidence_type,
                'url' => $item->url,
                'note' => $item->note,
                'file_name' => $item->mediaAsset ? basename($item->mediaAsset->path) : null,
                'mime_type' => $item->mediaAsset?->mime_type,
                'size_bytes' => $item->mediaAsset?->size_bytes,
                'download_url' => $includePrivatePaths && $item->mediaAsset ? null : null,
            ])->values(),
        ];
    }
}
