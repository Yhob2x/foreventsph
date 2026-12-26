<?php

namespace App\Http\Requests\Admin\ContentStudio;

use App\Enums\ContentLayout;
use App\Enums\ContentMetric;
use App\Enums\ContentType;
use App\Models\ContentTemplate;
use App\Models\GeneratedContent;
use App\Services\ContentStudio\ContentRankings;
use App\Services\ContentStudio\ContentStatistics;
use App\Support\ContentStudio\ContentPeriod;
use App\Support\LocalDate;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Step 2 of the Content Studio: which data to read. Only choices are accepted, never figures or names. The permission is
 * checked on the route (`can:content-studio.manage`).
 */
class ContentDataRequest extends FormRequest
{
    /** Searches are kept this long (PurgeOldPersonalData). */
    private const SEARCH_DAYS = 90;

    public function type(): ?ContentType
    {
        $content = $this->route('content');

        return $content instanceof GeneratedContent ? $content->type : ContentType::tryFrom((string) $this->input('type'));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $type = $this->type();
        $all = [
            'period' => ['nullable', Rule::in(ContentPeriod::PRESETS)],
            'metric' => ['nullable', Rule::in(array_map(fn (ContentMetric $metric) => $metric->value, $type?->metrics() ?? []))],
            'location' => [Rule::requiredIf($type === ContentType::LocationHighlight), 'nullable', 'string', Rule::exists('locations', 'slug')->where('is_active', true)],
            'category' => [Rule::requiredIf($type === ContentType::CategoryHighlight), 'nullable', 'string', Rule::exists('supplier_categories', 'slug')->where('is_active', true)],
            'size' => ['nullable', 'integer', 'between:'.ContentRankings::MIN_SIZE.','.ContentRankings::MAX_SIZE],
            'left_out' => ['nullable', 'array', 'max:50'],
            'supplier' => ['required', 'string', 'size:26'],
            'album' => ['required', 'string', 'size:26'],
            'service' => ['required', 'string', 'size:26'],
            'event' => ['nullable', 'string', Rule::exists('event_types', 'slug')->where('is_active', true)],
            'milestone' => ['required', Rule::in(ContentStatistics::MILESTONES)],
        ];
        $rules = ['filters' => ['present', 'array']];
        foreach ($type?->filters() ?? [] as $filter) {
            $rules["filters.{$filter}"] = $all[$filter];
            if ($filter === 'period') {
                $rules['filters.from'] = ['exclude_unless:filters.period,custom', 'required', 'date_format:Y-m-d'];
                $rules['filters.to'] = ['exclude_unless:filters.period,custom', 'required', 'date_format:Y-m-d', 'after_or_equal:filters.from', 'before_or_equal:'.LocalDate::today()];
            }
            if ($filter === 'left_out') {
                $rules['filters.left_out.*.supplier'] = ['required', 'string', 'distinct', Rule::exists('suppliers', 'ulid')];
                $rules['filters.left_out.*.reason'] = ['required', 'string', 'min:3', 'max:200'];
            }
        }

        return ($this->route('content') instanceof GeneratedContent ? ['version' => ['required', 'integer']] : ['type' => ['required', Rule::enum(ContentType::class)]]) + $rules;
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'filters.supplier.required' => 'Choose a business.',
            'filters.album.required' => 'Choose an album.',
            'filters.service.required' => 'Choose a service.',
            'filters.location.required' => 'Choose a town.',
            'filters.category.required' => 'Choose a service.',
            'filters.milestone.required' => 'Choose a figure.',
            'filters.from.required' => 'Choose the first day.',
            'filters.to.required' => 'Choose the last day.',
            'filters.to.after_or_equal' => 'The last day must be on or after the first day.',
            'filters.to.before_or_equal' => 'The last day cannot be in the future.',
            'filters.left_out.*.reason.required' => 'Say why this business is left out.',
            'filters.left_out.*.reason.min' => 'Say why this business is left out.',
        ];
    }

    /** @return list<Closure> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $type = $this->type();
            if ($validator->errors()->isNotEmpty() || $type === null || ! in_array('period', $type->filters(), true)) {
                return;
            }
            $period = ContentPeriod::from($this->input('filters', []));
            if ($period->days() > 366) {
                $validator->errors()->add('filters.from', 'Choose a period of one year or less.');
            }
            $metric = ContentMetric::tryFrom((string) $this->input('filters.metric')) ?? $type->metrics()[0] ?? null;
            $first = $type->isTrend() ? $period->previous()->from : $period->from;
            if ($metric === ContentMetric::Searches && $first->lt(LocalDate::now()->startOfDay()->subDays(self::SEARCH_DAYS - 1))) {
                $validator->errors()->add('filters.from', $type->isTrend() ? 'Searches are kept for 90 days, and a trend also needs the period before. Choose a shorter or later period.' : 'Searches are kept for 90 days. Choose a later first day.');
            }
        }];
    }

    /** Only the choices this kind of post has. @return array<string, mixed> */
    public function filters(): array
    {
        $filters = array_filter(Arr::only($this->validated('filters', []), [...$this->type()->filters(), 'from', 'to']), fn ($value) => $value !== null && $value !== []);
        if (isset($filters['size'])) {
            $filters['size'] = (int) $filters['size'];
        }

        return $filters;
    }

    /** The chosen template; required on create. */
    public function template(): ContentTemplate
    {
        return ContentTemplate::query()->where('ulid', $this->validated('template'))->firstOrFail();
    }

    /** @return list<string> */
    protected function layouts(): array
    {
        return array_values(array_map(fn (ContentLayout $layout) => $layout->value, array_filter(ContentLayout::cases(), fn (ContentLayout $layout) => in_array($this->type()?->shape(), $layout->shapes(), true))));
    }
}
