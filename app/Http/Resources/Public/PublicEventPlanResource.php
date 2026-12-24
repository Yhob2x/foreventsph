<?php

namespace App\Http\Resources\Public;

use App\Models\EventPlanTemplate;
use App\Services\EventPlans\EventPlanSnapshot;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * A published plan as anyone sees it: an explicit allowlist, read from the snapshot. The creator is only the name
 * they chose, never an account. Needs eventType, location and liveVersion.
 *
 * @mixin EventPlanTemplate
 */
class PublicEventPlanResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return app(EventPlanSnapshot::class)->present($this->resource->liveVersion->snapshot, $request)
            + self::card($this->resource, null);
    }

    /**
     * @param  Collection<int, EventPlanTemplate>  $templates
     * @return list<array<string, mixed>>
     */
    public static function cards(Collection $templates): array
    {
        $covers = EventPlanSnapshot::photos($templates->pluck('cover_portfolio_item_id')->filter()->all());

        return $templates->map(fn (EventPlanTemplate $template) => self::card($template, $covers->get($template->cover_portfolio_item_id)))->values()->all();
    }

    /** @return array<string, mixed> */
    private static function card(EventPlanTemplate $template, ?array $cover): array
    {
        return [
            'slug' => $template->slug,
            'title' => $template->title,
            'theme' => $template->theme,
            'creator_name' => $template->creator_name,
            'event_type' => ['slug' => $template->eventType->slug, 'name' => $template->eventType->name],
            'location' => $template->location === null ? null : ['slug' => $template->location->slug, 'name' => $template->location->name],
            'guest_count' => $template->guest_count,
            'budget_total' => $template->budget_total,
            'currency' => $template->currency,
            'supplier_category_count' => $template->supplier_category_count,
            'copies' => $template->copies_count,
            'is_listed' => $template->visibility->value === 'public',
            'published_at' => $template->published_at?->toIso8601String(),
            'cover' => $cover,
        ];
    }
}
