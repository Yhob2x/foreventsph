<?php

namespace App\Http\Resources\ContentStudio;

use App\Models\ContentTemplate;
use App\Support\ContentStudio\ContentPainter;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ContentTemplate */
class ContentTemplateResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $look = substr(hash('sha256', json_encode([ContentPainter::VERSION, $this->layout, $this->palette, $this->typography, $this->hidden_sections])), 0, 10);

        return [
            'id' => $this->ulid,
            'name' => $this->name,
            'description' => $this->description,
            'layout' => $this->layout->value,
            'palette' => $this->palette,
            'typography' => $this->typography,
            'hidden_sections' => $this->hidden_sections ?? [],
            'built_in' => $this->isBuiltIn(),
            'deleted' => $this->trashed(),
            'posts_count' => $this->whenCounted('contents'),
            // The address changes with the look, so the browser can keep the picture.
            'sample_url' => "/api/v1/admin/content/templates/{$this->ulid}/sample?v={$look}",
        ];
    }
}
