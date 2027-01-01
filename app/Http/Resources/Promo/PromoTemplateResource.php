<?php

namespace App\Http\Resources\Promo;

use App\Enums\PromoRatio;
use App\Services\Promo\PromoStudioService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A template as suppliers see it. Never its layout settings, artwork or file paths. */
class PromoTemplateResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $template = $this->resource;
        $composition = $template->composition;

        return [
            'id' => $template->ulid,
            'name' => $template->name,
            'description' => $template->description,
            'tier' => $template->tier->value,
            'purpose' => ['key' => $template->purpose->value, 'name' => $template->purpose->label()],
            'collection' => $template->collection?->is_active ? ['slug' => $template->collection->slug, 'name' => $template->collection->name] : null,
            // Empty: suits every category.
            'categories' => $template->categories->map(fn ($category) => ['slug' => $category->slug, 'name' => $category->name])->values(),
            'ratios' => array_map(fn (string $ratio) => ['key' => $ratio, 'width' => PromoRatio::from($ratio)->size()[0], 'height' => PromoRatio::from($ratio)->size()[1]], $template->ratios),
            'formats' => $template->formats,
            'editable' => ['fields' => $composition->fields(), 'photos' => $composition->photos(), 'mirrors' => $composition->mirrors()],
            'preview_url' => "/promo/templates/{$template->ulid}/sample?v=".app(PromoStudioService::class)->version($template),
            'available_until' => $template->repeats_yearly ? null : $template->available_until?->toDateString(),
            'created_at' => $template->created_at?->toISOString(),
            'updated_at' => $template->updated_at?->toISOString(),
        ];
    }
}
