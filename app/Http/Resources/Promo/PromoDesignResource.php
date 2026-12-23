<?php

namespace App\Http\Resources\Promo;

use App\Services\Promo\PromoStudioService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A saved design. `locked`: the plan no longer covers its template, so it can be seen and deleted only. */
class PromoDesignResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $design = $this->resource;

        return [
            'id' => $design->ulid,
            'name' => $design->name,
            'ratio' => $design->ratio->value,
            'content' => $design->content,
            'template' => new PromoTemplateResource($design->template),
            'locked' => ! app(PromoStudioService::class)->allows($design->supplier, $design->template),
            'created_at' => $design->created_at?->toISOString(),
            'updated_at' => $design->updated_at?->toISOString(),
        ];
    }
}
