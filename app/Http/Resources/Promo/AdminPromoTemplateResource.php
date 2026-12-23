<?php

namespace App\Http\Resources\Promo;

use App\Models\PromoTemplate;
use App\Support\Promo\PromoLook;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/** A template with all its settings, for the Admin Template Manager. File paths stay on the server. */
class AdminPromoTemplateResource extends PromoTemplateResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $template = $this->resource;
        $settings = self::settings($template);

        return [
            ...Arr::only(parent::toArray($request), ['id', 'preview_url', 'created_at', 'updated_at']),
            ...$settings,
            'copy' => (object) $settings['copy'],
            'status' => $template->status->value,
            'live' => $template->isLive(),
            'published_at' => $template->published_at?->toISOString(),
            'has_custom_preview' => $template->preview_path !== null,
            'has_artwork' => $template->artwork_path !== null,
            'designs_count' => (int) $template->designs_count,
        ];
    }

    /**
     * What an admin can set, in plain values; also the before and after of the audit log. Keys of `look` and `copy`
     * come in a fixed order, because MySQL does not keep the order of JSON keys.
     *
     * @return array<string, mixed>
     */
    public static function settings(PromoTemplate $template): array
    {
        return [
            'name' => $template->name,
            'description' => $template->description,
            'tier' => $template->tier->value,
            'purpose' => $template->purpose->value,
            'composition' => $template->composition->value,
            'collection' => $template->collection?->ulid,
            'categories' => $template->categories->pluck('slug')->sort()->values()->all(),
            'look' => array_replace(array_fill_keys([...PromoLook::COLORS, 'font'], null), $template->look),
            'copy' => array_filter(array_replace(array_fill_keys($template->composition::TEXT_FIELDS, null), $template->copy), fn ($value) => filled($value)),
            'ratios' => $template->ratios,
            'formats' => $template->formats,
            'available_from' => $template->available_from?->toDateString(),
            'available_until' => $template->available_until?->toDateString(),
            'repeats_yearly' => $template->repeats_yearly,
            'sort_order' => $template->sort_order,
        ];
    }
}
