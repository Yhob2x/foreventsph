<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanMilestoneKind;
use App\Enums\EventPlanSupplierStatus;
use App\Enums\PortfolioItemType;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\EventPlan;
use App\Models\EventPlanMilestone;
use App\Models\EventPlanRunSheetItem;
use App\Models\EventPlanTask;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Support\Media\ImageSrcset;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * What leaves a private plan when it is published, and how that is shown. `make` is an allowlist: anything not
 * written there (dates, notes, actual amounts, payment and supplier status, members, inquiries) stays private.
 * `present` checks suppliers and photos again each time, so a snapshot never shows one that is no longer public.
 */
class EventPlanSnapshot
{
    /**
     * @param  array{creator_name: string, include_budget: bool, include_suppliers: bool, include_inspiration: bool, cover?: ?string}  $options
     * @return array<string, mixed>
     */
    public function make(EventPlan $plan, array $options): array
    {
        $plan->loadMissing(['eventType', 'location', 'tasks', 'milestones', 'runSheetItems', 'budgetItems', 'planSuppliers', 'inspirations']);
        $categories = SupplierCategory::query()->pluck('slug', 'id');
        $days = function (EventPlanTask|EventPlanMilestone $entry) use ($plan): ?int {
            if ($entry->days_before !== null) {
                return $entry->days_before;
            }

            // A date picked by hand is published as its distance from the event, never as a calendar date.
            return $entry->due_date === null || $plan->event_date === null ? null
                : max(0, (int) $entry->due_date->diffInDays($plan->event_date));
        };
        // Businesses run by people in the plan are left out with their photos, so a published plan is no hidden advertisement.
        $people = $plan->loadMissing('members')->members->pluck('user_id')->filter()->push($plan->owner_user_id);
        $photos = $options['include_inspiration']
            ? PortfolioItem::query()->publiclyVisible()->where('item_type', PortfolioItemType::Image)->whereKey($plan->inspirations->pluck('portfolio_item_id')->filter())
                ->whereDoesntHave('supplier.members', fn ($q) => $q->whereIn('users.id', $people))->pluck('id', 'ulid')
            : collect();
        $suppliers = $options['include_suppliers']
            ? $plan->planSuppliers->reject(fn ($row) => in_array($row->status, EventPlanSupplierStatus::CLOSED, true))
            : collect();
        $public = Supplier::query()->publiclyEligible()->whereKey($suppliers->pluck('supplier_id'))
            ->whereDoesntHave('members', fn ($q) => $q->whereIn('users.id', $people))->pluck('id')->flip();

        return [
            'creator_name' => $options['creator_name'],
            'title' => $plan->title,
            'theme' => $plan->theme,
            'style' => $plan->style,
            'setting' => $plan->setting?->value,
            'colors' => $plan->colors ?? [],
            'description' => $plan->description,
            'event_type_id' => $plan->event_type_id,
            'location_id' => $plan->location_id,
            'guest_count' => $plan->guest_count,
            'budget_total' => $options['include_budget'] ? $plan->budget_total : null,
            'currency' => $plan->currency,
            'cover_id' => $photos->get($options['cover'] ?? '') ?? $photos->first(),
            'tasks' => $plan->tasks->map(fn ($task) => [
                'category' => $task->category, 'title' => $task->title, 'days_before' => $days($task),
                'supplier_category' => $categories->get($task->supplier_category_id),
            ])->all(),
            'milestones' => $plan->milestones->whereIn('kind', EventPlanMilestoneKind::PUBLISHABLE)->map(fn ($date) => [
                'kind' => $date->kind->value, 'title' => $date->title, 'days_before' => $days($date),
            ])->values()->all(),
            // The order of the day, without who does it, where, and notes.
            'run_sheet' => $plan->runSheetItems->map(fn ($entry) => [
                'starts_at' => EventPlanRunSheetItem::clock($entry->starts_at), 'is_next_day' => $entry->is_next_day, 'title' => $entry->title,
            ])->all(),
            'budget_items' => $options['include_budget'] ? $plan->budgetItems->map(fn ($item) => [
                'name' => $item->name, 'planned_amount' => $item->planned_amount,
                'supplier_category' => $categories->get($item->supplier_category_id),
            ])->all() : [],
            'suppliers' => $suppliers->filter(fn ($row) => $public->has($row->supplier_id))->map(fn ($row) => [
                'supplier_id' => $row->supplier_id, 'supplier_category' => $categories->get($row->supplier_category_id),
            ])->values()->all(),
            'inspirations' => $options['include_inspiration'] ? $plan->inspirations
                ->filter(fn ($entry) => $entry->portfolio_item_id === null || $photos->contains($entry->portfolio_item_id))
                ->map(fn ($entry) => ['portfolio_item_id' => $entry->portfolio_item_id, 'title' => $entry->title, 'group' => $entry->group_name])->values()->all() : [],
        ];
    }

    /** Tells whether two snapshots are the same: the owner publishes only what the preview showed. @param  array<string, mixed>  $snapshot */
    public static function key(array $snapshot): string
    {
        return hash('sha256', json_encode($snapshot, JSON_THROW_ON_ERROR));
    }

    /**
     * Every text a reader would see, by the field the owner can fix. Used to refuse contact details.
     *
     * @param  array<string, mixed>  $snapshot
     * @return array<string, list<string>>
     */
    public static function texts(array $snapshot): array
    {
        return array_map(fn (array $texts) => array_values(array_filter($texts)), [
            'creator_name' => [$snapshot['creator_name']],
            'title' => [$snapshot['title']],
            'theme' => [$snapshot['theme']],
            'style' => [$snapshot['style'] ?? null],
            'description' => [$snapshot['description']],
            'tasks' => [...array_column($snapshot['tasks'], 'category'), ...array_column($snapshot['tasks'], 'title')],
            'milestones' => array_column($snapshot['milestones'], 'title'),
            'run_sheet' => array_column($snapshot['run_sheet'] ?? [], 'title'),
            'budget_items' => array_column($snapshot['budget_items'], 'name'),
            'inspirations' => [...array_column($snapshot['inspirations'], 'title'), ...array_column($snapshot['inspirations'], 'group')],
        ]);
    }

    /**
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    public function present(array $snapshot, Request $request): array
    {
        $names = SupplierCategory::query()->pluck('name', 'slug');
        $category = fn (?string $slug): ?array => $slug === null || ! $names->has($slug) ? null : ['slug' => $slug, 'name' => $names[$slug]];
        $suppliers = self::supplierCards(array_column($snapshot['suppliers'], 'supplier_id'), $request);
        $photos = self::photos(array_filter([$snapshot['cover_id'], ...array_column($snapshot['inspirations'], 'portfolio_item_id')]));

        return [
            'theme' => $snapshot['theme'],
            // Versions published before WP-6.2 do not have these, nor run_sheet.
            'style' => $snapshot['style'] ?? null,
            'setting' => $snapshot['setting'] ?? null,
            'colors' => $snapshot['colors'] ?? [],
            'description' => $snapshot['description'],
            'guest_count' => $snapshot['guest_count'],
            'budget_total' => $snapshot['budget_total'],
            'currency' => $snapshot['currency'],
            'cover' => $photos->get($snapshot['cover_id']),
            'tasks' => array_map(fn (array $task) => ['supplier_category' => $category($task['supplier_category'])] + $task, $snapshot['tasks']),
            'milestones' => $snapshot['milestones'],
            'run_sheet' => $snapshot['run_sheet'] ?? [],
            'budget_items' => array_map(fn (array $item) => ['supplier_category' => $category($item['supplier_category'])] + $item, $snapshot['budget_items']),
            // A supplier that is no longer public shows as its service only, without a name.
            'suppliers' => array_map(fn (array $row) => [
                'category' => $category($row['supplier_category']),
                'available' => $suppliers->has($row['supplier_id']),
                'supplier' => $suppliers->get($row['supplier_id']),
            ], $snapshot['suppliers']),
            'inspirations' => array_values(array_filter(array_map(
                fn (array $entry) => $entry['portfolio_item_id'] !== null && ! $photos->has($entry['portfolio_item_id']) ? null
                    : ['title' => $entry['title'], 'group' => $entry['group'], 'photo' => $photos->get($entry['portfolio_item_id'])],
                $snapshot['inspirations'],
            ))),
        ];
    }

    /**
     * @param  array<int, int>  $ids
     * @return Collection<int, array<string, mixed>> public cards by supplier id
     */
    public static function supplierCards(array $ids, Request $request): Collection
    {
        return Supplier::query()->publiclyEligible()->withPublicCard()->whereKey($ids)->get()->keyBy('id')
            ->map(fn (Supplier $supplier) => (new PublicSupplierResource($supplier))->resolve($request));
    }

    /**
     * Public photos with the business they belong to; one that stopped being public is left out.
     *
     * @param  array<int, int>  $ids
     * @return Collection<int, array{id: string, url: ?string, srcset: ?string, alt_text: ?string, caption: ?string, supplier: array{slug: string, name: string}}>
     */
    public static function photos(array $ids): Collection
    {
        return PortfolioItem::query()->publiclyVisible()->where('item_type', PortfolioItemType::Image)->whereKey($ids)->with(['mediaAsset', 'supplier'])->get()->keyBy('id')
            ->map(self::photo(...));
    }

    /** @return array<string, mixed> a public photo; needs mediaAsset and supplier */
    public static function photo(PortfolioItem $item): array
    {
        return [
            'id' => $item->ulid,
            'url' => PublicSupplierResource::publicMediaUrl($item->mediaAsset),
            'srcset' => ImageSrcset::from($item->mediaAsset->variants),
            'alt_text' => $item->alt_text,
            'caption' => $item->caption,
            'supplier' => ['slug' => $item->supplier->slug, 'name' => $item->supplier->name],
        ];
    }
}
