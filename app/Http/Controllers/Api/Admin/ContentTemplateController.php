<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\PromoRatio;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ContentStudio\ContentTemplateRequest;
use App\Http\Resources\ContentStudio\ContentTemplateResource;
use App\Models\ContentTemplate;
use App\Services\ContentStudio\ContentPictures;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Content Studio templates (WP-9.19). Built-in ones cannot be changed or deleted; admins copy them. */
class ContentTemplateController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(): JsonResponse
    {
        return response()->json(['data' => ContentTemplateResource::collection(ContentTemplate::query()->withCount('contents')->orderBy('sort_order')->orderBy('id')->get())]);
    }

    /** The layout with plain stand-ins like "Business name", never with made-up suppliers or figures. */
    public function sample(ContentTemplate $template, ContentPictures $pictures): Response
    {
        return response($pictures->sample($template, PromoRatio::Square), 200, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, max-age=86400']);
    }

    public function duplicate(Request $request, ContentTemplate $template): JsonResponse
    {
        $copy = DB::transaction(function () use ($request, $template): ContentTemplate {
            $copy = new ContentTemplate;
            $copy->forceFill($template->only(['description', 'layout', 'palette', 'typography', 'hidden_sections']) + [
                'name' => Str::limit("Copy of {$template->name}", 100, ''), 'sort_order' => 1000, 'created_by_user_id' => $request->user()->id,
            ])->save();
            $this->audit->record('content_template.created', $request->user(), $copy, changes: ['copy_of' => $template->name]);

            return $copy;
        });

        return (new ContentTemplateResource($copy))->response()->setStatusCode(201);
    }

    public function update(ContentTemplateRequest $request, ContentTemplate $template): JsonResponse
    {
        $this->assertOwn($template);
        DB::transaction(function () use ($request, $template): void {
            $template->forceFill($request->validated());
            $changes = array_map(fn (string $key) => ['from' => $template->getOriginal($key), 'to' => $template->{$key}], array_combine($keys = array_keys($template->getDirty()), $keys));
            $template->save();
            if ($changes !== []) {
                $this->audit->record('content_template.updated', $request->user(), $template, changes: $changes);
            }
        });

        return (new ContentTemplateResource($template))->response();
    }

    /** Leaves the choices; posts made with it keep working. */
    public function destroy(Request $request, ContentTemplate $template): Response
    {
        $this->assertOwn($template);
        DB::transaction(function () use ($request, $template): void {
            $template->delete();
            $this->audit->record('content_template.deleted', $request->user(), $template, changes: ['name' => $template->name]);
        });

        return response()->noContent();
    }

    private function assertOwn(ContentTemplate $template): void
    {
        if ($template->isBuiltIn()) {
            throw new ApiException(409, 'TEMPLATE_BUILT_IN', 'Built-in templates cannot be changed. Make a copy and change that.');
        }
    }
}
