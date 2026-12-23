<?php

namespace App\Http\Requests\Admin;

use App\Enums\PromoPurpose;
use App\Enums\PromoRatio;
use App\Enums\PromoTier;
use App\Models\PromoCollection;
use App\Models\PromoTemplate;
use App\Models\SupplierCategory;
use App\Support\Promo\PromoLook;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** Creates a template (POST, everything) or changes parts of one (PATCH). `look` and `copy` are sent whole. */
class PromoTemplateRequest extends PromoPreviewRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $presence = $this->isMethod('post') ? 'required' : 'sometimes';

        return [
            'name' => [$presence, 'required', 'string', 'min:2', 'max:100'],
            'description' => [$presence, 'required', 'string', 'max:255'],
            'tier' => [$presence, 'required', Rule::enum(PromoTier::class)],
            'purpose' => [$presence, 'required', Rule::enum(PromoPurpose::class)],
            ...$this->drawingRules($presence),
            'collection' => ['sometimes', 'nullable', 'string', 'exists:promo_collections,ulid'],
            'categories' => ['sometimes', 'array'],
            'categories.*' => ['string', 'distinct', 'exists:supplier_categories,slug'],
            'ratios' => [$presence, 'required', 'array', 'min:1'],
            'ratios.*' => ['distinct', Rule::enum(PromoRatio::class)],
            'formats' => [$presence, 'required', 'array', 'min:1'],
            'formats.*' => ['distinct', Rule::in(['png', 'jpg'])],
            'available_from' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'available_until' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'repeats_yearly' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return parent::messages() + [
            'name.required' => 'Enter a name.',
            'description.required' => 'Enter a short description.',
            'ratios.required' => 'Choose at least one shape.',
            'formats.required' => 'Choose at least one file type.',
        ];
    }

    /** @return list<Closure> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            if ($this->has('look') && PromoLook::contrast($this->input('look.ink'), $this->input('look.paper')) < 4.5) {
                $validator->errors()->add('look.ink', 'The text is hard to read on this background. Choose a darker or lighter color.');
            }
            $template = $this->route('template');
            [$from, $until] = array_map(fn (string $key) => $this->has($key) ? $this->input($key) : $template?->{$key}?->toDateString(), ['available_from', 'available_until']);
            if ($this->has('repeats_yearly') ? $this->boolean('repeats_yearly') : $template?->repeats_yearly) {
                foreach (['available_from' => $from, 'available_until' => $until] as $key => $date) {
                    if ($date === null) {
                        $validator->errors()->add($key, 'A season that repeats every year needs a first and a last day.');
                    }
                }
            } elseif ($from !== null && $until !== null && $until < $from) {
                $validator->errors()->add('available_until', 'The last day must be on or after the first day.');
            }
        }];
    }

    /** @return array<string, mixed> model attributes, without the categories */
    public function settings(): array
    {
        $data = Arr::except($this->validated(), ['collection', 'categories', 'copy']);
        if ($this->has('collection')) {
            $data['promo_collection_id'] = PromoCollection::query()->where('ulid', $this->validated('collection'))->value('id');
        }
        $template = $this->route('template');
        // A new layout may have fewer texts than the old one.
        if (! $template instanceof PromoTemplate || $this->hasAny(['copy', 'composition'])) {
            $data['copy'] = $this->cleanCopy($this->validated('copy') ?? $template?->copy ?? []);
        }

        return $data;
    }

    /** @return list<int>|null null: not sent */
    public function categoryIds(): ?array
    {
        return $this->has('categories') ? SupplierCategory::query()->whereIn('slug', $this->validated('categories'))->pluck('id')->all() : null;
    }
}
