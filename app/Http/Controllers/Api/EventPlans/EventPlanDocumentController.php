<?php

namespace App\Http\Controllers\Api\EventPlans;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\EventPlans\SaveEventPlanDocumentRequest;
use App\Http\Resources\EventPlans\EventPlanResource;
use App\Models\EventPlan;
use App\Services\EventPlans\EventPlanDocumentService;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Private files of a plan (WP-6.5), for the people who may change the plan. The list itself comes with the plan. */
class EventPlanDocumentController extends Controller
{
    public function __construct(private readonly EventPlanDocumentService $documents) {}

    public function store(SaveEventPlanDocumentRequest $request, EventPlan $plan): JsonResponse
    {
        $this->documents->add($plan, $request->user(), $request->file('file'), Arr::except($request->validated(), 'file'));

        return EventPlanController::payload($plan)->response()->setStatusCode(201);
    }

    public function update(SaveEventPlanDocumentRequest $request, EventPlan $plan, string $document): EventPlanResource
    {
        $this->documents->update($plan, $request->user(), $document, $request->validated());

        return EventPlanController::payload($plan);
    }

    public function destroy(Request $request, EventPlan $plan, string $document): EventPlanResource
    {
        Gate::authorize('edit', $plan);
        $this->documents->remove($plan, $request->user(), $document);

        return EventPlanController::payload($plan);
    }

    /** Always a download, never shown inside this site, and never kept by a shared cache. */
    public function download(Request $request, AuditLogger $audit, EventPlan $plan, string $document): StreamedResponse
    {
        Gate::authorize('edit', $plan);
        $file = $this->documents->find($plan, $document);
        abort_unless(Storage::disk(EventPlanDocumentService::DISK)->exists($file->path), 404);
        $audit->record('event_plan.document_downloaded', $request->user(), $file, changes: ['plan' => $plan->ulid, 'category' => $file->category->value]);

        return Storage::disk(EventPlanDocumentService::DISK)->download($file->path, $file->fileName(), [
            'Content-Type' => EventPlanDocumentService::TYPES[$file->extension],
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
