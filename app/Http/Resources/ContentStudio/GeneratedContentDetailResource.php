<?php

namespace App\Http\Resources\ContentStudio;

use App\Models\ContentApproval;
use App\Models\ContentPublicationLog;
use App\Models\GeneratedContentAsset;
use App\Services\ContentStudio\ContentPhotos;
use App\Services\ContentStudio\ContentStudioService;
use App\Support\ContentStudio\CaptionWriter;
use App\Support\ContentStudio\ContentPainter;
use Illuminate\Http\Request;

/** Everything about one post. File paths and database ids stay on the server. */
class GeneratedContentDetailResource extends GeneratedContentResource
{
    public const RELATIONS = ['template', 'snapshot', 'author', 'approver', 'approval.assets', 'approvals.user', 'publications.recorder'];

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $payload = $this->snapshot->payload;

        return parent::toArray($request) + [
            'template' => (new ContentTemplateResource($this->template))->resolve($request),
            'filters' => (object) $this->filters,
            'design' => $this->design,
            'photos' => app(ContentPhotos::class)->find(array_column($this->design['photos'], 'id'))->map(ContentPhotos::card(...))->values(),
            'caption' => $this->caption,
            'caption_style' => $this->caption_style->value,
            'hashtags' => $this->hashtags,
            'public_url' => CaptionWriter::url($this->type, $payload),
            'slides' => ContentPainter::slides($this->template->layout, $this->design),
            'facts' => $payload,
            'methodology' => $this->snapshot->methodology,
            'editable' => $this->status->isEditable(),
            'problems' => app(ContentStudioService::class)->problems($this->resource),
            'approved_by' => $this->approver?->name,
            'approved_at' => $this->approved_at?->toISOString(),
            'files' => $this->status->isFrozen() ? $this->approval?->assets->map(fn (GeneratedContentAsset $asset) => [
                'ratio' => $asset->ratio->value, 'slide' => $asset->slide, 'width' => $asset->width, 'height' => $asset->height, 'size_bytes' => $asset->size_bytes,
                'url' => "/api/v1/admin/content/posts/{$this->ulid}/images/{$asset->ratio->value}/{$asset->slide}?v={$this->version}",
            ])->values() ?? [] : [],
            'history' => $this->approvals->sortByDesc('id')->map(fn (ContentApproval $step) => [
                'id' => $step->ulid, 'action' => $step->action->value, 'note' => $step->note, 'by' => $step->user?->name, 'at' => $step->created_at?->toISOString(),
            ])->values(),
            'publications' => $this->publications->sortByDesc('id')->map(fn (ContentPublicationLog $log) => [
                'channel' => $log->channel, 'method' => $log->method, 'published_at' => $log->published_at->toISOString(), 'url' => $log->url, 'by' => $log->recorder?->name,
            ])->values(),
        ];
    }
}
