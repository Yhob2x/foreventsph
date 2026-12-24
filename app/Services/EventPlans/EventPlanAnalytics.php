<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanVersionStatus;
use App\Models\Location;
use Carbon\CarbonInterface;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Event planner numbers for admins (WP-6.1): recorded facts over whole Manila days, no estimates. A rate with
 * nothing to divide by is null. Plans someone deleted still count until the retention purge erases them. An inquiry
 * is the same `supplier_inquiries` row the KPI report counts, picked out by its plan, so nothing is counted twice.
 */
class EventPlanAnalytics
{
    /** @param  array{event_type?: ?string, location?: ?string, category?: ?string, publication?: ?string}  $filters */
    public function report(CarbonInterface $since, CarbonInterface $until, array $filters): array
    {
        $plans = fn () => $this->plans($filters);
        $within = fn (string $column = 'created_at') => fn (Builder $q) => $q->whereBetween($column, [$since, $until]);
        $child = fn (string $table) => DB::table($table)->whereIn('event_plan_id', $plans()->select('event_plans.id'));
        $templates = fn () => $child('event_plan_templates');

        $created = $plans()->where($within('event_plans.created_at'));
        $total = $created->clone()->count();
        $copied = $created->clone()->whereNotNull('source_version')->count();
        $activated = $created->clone()->whereExists(fn (Builder $q) => $q->selectRaw('1')->from('event_plan_activities')
            ->whereColumn('event_plan_activities.event_plan_id', 'event_plans.id')->whereNotIn('action', ['plan.created', 'plan.copied']))->count();
        $inquired = $created->clone()->whereExists(fn (Builder $q) => $q->selectRaw('1')->from('supplier_inquiries')
            ->whereColumn('supplier_inquiries.event_plan_id', 'event_plans.id')->where('is_spam_flagged', false))->count();
        $views = (int) DB::table('event_plan_template_daily_views')->whereIn('event_plan_template_id', $templates()->select('id'))
            ->whereBetween('viewed_on', [$since->copy()->setTimezone('Asia/Manila')->toDateString(), $until->copy()->setTimezone('Asia/Manila')->toDateString()])->sum('views');
        // Copies made from the plans the filters pick, whoever made them.
        $copiesOf = DB::table('event_plans')->whereIn('source_template_id', $templates()->select('id'))->where($within())->count();

        return [
            'plans_created' => $total,
            'plans_copied' => $copied,
            'plans_published' => $templates()->where($within('published_at'))->count(),
            'waiting_for_review' => DB::table('event_plan_template_versions')->where('status', EventPlanVersionStatus::Pending->value)->whereIn('event_plan_template_id', $templates()->select('id'))->count(),
            'plan_views' => $views,
            'copies_of_published' => $copiesOf,
            'active_planners' => $child('event_plan_activities')->where($within())->whereNotNull('user_id')->distinct()->count('user_id'),
            'tasks_completed' => $child('event_plan_tasks')->where($within('completed_at'))->count(),
            'suppliers_added' => $child('event_plan_suppliers')->where($within())->where('is_from_copy', false)->count(),
            'inquiries' => $child('supplier_inquiries')->where($within())->where('is_spam_flagged', false)->whereNull('deleted_at')->count(),
            'copy_rate' => self::rate($copiesOf, $views),
            'activation_rate' => self::rate($activated, $total),
            'inquiry_rate' => self::rate($inquired, $total),
        ];
    }

    /**
     * One row per plan for Power BI or a spreadsheet: no titles, names, notes or amounts.
     *
     * @param  array{event_type?: ?string, location?: ?string, category?: ?string, publication?: ?string}  $filters
     * @return \Generator<int, list<int|string>>
     */
    public function rows(CarbonInterface $since, CarbonInterface $until, array $filters): \Generator
    {
        yield ['plan', 'created_on', 'event_type', 'town', 'event_month', 'guests', 'is_copy', 'publication', 'views', 'copies', 'tasks', 'tasks_completed', 'suppliers', 'inquiries'];
        $count = fn (string $table) => DB::table($table)->selectRaw('COUNT(*)')->whereColumn('event_plan_id', 'event_plans.id');
        $rows = $this->plans($filters)->whereBetween('event_plans.created_at', [$since, $until])
            ->join('event_types', 'event_types.id', '=', 'event_plans.event_type_id')
            ->leftJoin('locations', 'locations.id', '=', 'event_plans.location_id')
            ->leftJoin('event_plan_templates', 'event_plan_templates.event_plan_id', '=', 'event_plans.id')
            ->select(['event_plans.id', 'event_plans.ulid', 'event_plans.created_at', 'event_plans.event_date', 'event_plans.guest_count', 'event_plans.source_version',
                'event_types.slug as event_type', 'locations.slug as town', 'visibility', 'hidden_at', 'views_count', 'copies_count'])
            ->selectSub($count('event_plan_tasks'), 'tasks')->selectSub($count('event_plan_tasks')->whereNotNull('completed_at'), 'tasks_completed')
            ->selectSub($count('event_plan_suppliers'), 'suppliers')->selectSub($count('supplier_inquiries')->where('is_spam_flagged', false)->whereNull('deleted_at'), 'inquiries')
            ->lazyById(500, 'event_plans.id', 'id');
        foreach ($rows as $row) {
            yield [
                // A code that says nothing about the plan or its address, the same in every export.
                substr(hash_hmac('sha256', $row->ulid, (string) config('app.key')), 0, 16),
                Carbon::parse($row->created_at)->setTimezone('Asia/Manila')->toDateString(),
                $row->event_type, $row->town ?? '', substr((string) $row->event_date, 0, 7), $row->guest_count ?? '', (int) ($row->source_version !== null),
                $row->hidden_at !== null ? 'hidden' : ($row->visibility ?? 'private'), (int) $row->views_count, (int) $row->copies_count,
                (int) $row->tasks, (int) $row->tasks_completed, (int) $row->suppliers, (int) $row->inquiries,
            ];
        }
    }

    /** @param  array{event_type?: ?string, location?: ?string, category?: ?string, publication?: ?string}  $filters */
    private function plans(array $filters): Builder
    {
        $query = DB::table('event_plans');
        if (isset($filters['event_type'])) {
            $query->whereIn('event_plans.event_type_id', DB::table('event_types')->select('id')->where('slug', $filters['event_type']));
        }
        if (isset($filters['location'])) {
            $place = Location::query()->where('slug', $filters['location'])->first();
            $query->whereIn('event_plans.location_id', $place === null ? [] : [$place->id, ...$place->children()->pluck('id')]);
        }
        if (isset($filters['category'])) {
            $query->whereExists(fn (Builder $q) => $q->selectRaw('1')->from('event_plan_suppliers')->whereColumn('event_plan_suppliers.event_plan_id', 'event_plans.id')
                ->whereIn('event_plan_suppliers.supplier_category_id', DB::table('supplier_categories')->select('id')->where('slug', $filters['category'])));
        }
        if (isset($filters['publication'])) {
            $template = fn (Builder $q) => $q->selectRaw('1')->from('event_plan_templates as filter_templates')->whereColumn('filter_templates.event_plan_id', 'event_plans.id');
            match ($filters['publication']) {
                'private' => $query->whereNotExists(fn (Builder $q) => $template($q)->where('visibility', '!=', 'private')),
                'hidden' => $query->whereExists(fn (Builder $q) => $template($q)->whereNotNull('hidden_at')),
                default => $query->whereExists(fn (Builder $q) => $template($q)->whereNull('hidden_at')->where('visibility', $filters['publication'])),
            };
        }

        return $query;
    }

    private static function rate(int $part, int $whole): ?float
    {
        return $whole === 0 ? null : round($part / $whole, 4);
    }
}
