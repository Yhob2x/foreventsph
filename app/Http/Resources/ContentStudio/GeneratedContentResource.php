<?php

namespace App\Http\Resources\ContentStudio;

use App\Models\GeneratedContent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A post in a list. @mixin GeneratedContent */
class GeneratedContentResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->ulid,
            'title' => $this->title,
            'category' => $this->category->value,
            'category_label' => $this->category->label(),
            'type' => $this->type->value,
            'type_label' => $this->type->label(),
            'status' => $this->status->value,
            'ratio' => $this->ratio->value,
            'version' => $this->version,
            'author' => $this->author?->name,
            'scheduled_for' => $this->scheduled_for?->toISOString(),
            'published_at' => $this->published_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'thumbnail_url' => "/api/v1/admin/content/posts/{$this->ulid}/thumbnail?v={$this->version}",
        ];
    }
}
