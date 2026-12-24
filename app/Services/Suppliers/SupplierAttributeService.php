<?php

namespace App\Services\Suppliers;

use App\Enums\CategoryAttributeScope;
use App\Enums\CategoryAttributeValueType;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\CategoryAttribute;
use App\Models\Supplier;
use App\Models\SupplierAttributeValue;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\Suppliers\OfferingSpecs;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Supplier-declared category details (WP-2.12, §5.2). Only active supplier-scope attributes of the
 * supplier's own active categories; values are what the supplier states, never verified.
 */
class SupplierAttributeService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly ProfileCompleteness $completeness,
    ) {}

    /**
     * The editor's definitions with the current values, per assigned active category (primary first), plus
     * the album, service and package definitions the album and offering forms render (WP-2.13; no values).
     *
     * @return list<array<string, mixed>>
     */
    public function forEditor(Supplier $supplier): array
    {
        $categories = $supplier->categories()->where('supplier_categories.is_active', true)
            ->orderBy('supplier_category_assignments.sort_order')->get();
        $attributes = $this->activeAttributes($categories->pluck('id')->all());
        $values = $supplier->attributeValues()->whereIn('category_attribute_id', $attributes->pluck('id'))->get()->groupBy('category_attribute_id');
        $scoped = collect([CategoryAttributeScope::Album, CategoryAttributeScope::Service, CategoryAttributeScope::Package])
            ->mapWithKeys(fn (CategoryAttributeScope $scope) => [$scope->value => OfferingSpecs::definitions($scope, $categories->pluck('id')->all())]);
        $definition = fn (CategoryAttribute $attribute) => [
            'key' => $attribute->key,
            'label' => $attribute->label,
            'value_type' => $attribute->value_type->value,
            'unit' => $attribute->unit,
            'options' => $attribute->options->map(fn ($o) => ['key' => $o->key, 'label' => $o->label])->values()->all(),
        ];

        return $categories->map(fn ($category) => [
            'slug' => $category->slug,
            'name' => $category->name,
            'presentation' => $category->presentation?->value ?? 'gallery',
            'is_primary' => (bool) $category->pivot->is_primary,
            'attributes' => $attributes->where('supplier_category_id', $category->id)->map(fn (CategoryAttribute $attribute) => [
                'key' => $attribute->key,
                'label' => $attribute->label,
                'value_type' => $attribute->value_type->value,
                'unit' => $attribute->unit,
                'options' => $attribute->options->map(fn ($o) => ['key' => $o->key, 'label' => $o->label])->values()->all(),
                'value' => $this->editorValue($attribute, $values->get($attribute->id, collect())),
            ])->values()->all(),
            ...$scoped->mapWithKeys(fn (Collection $definitions, string $scope) => [
                "{$scope}_attributes" => $definitions->where('supplier_category_id', $category->id)->map($definition)->values()->all(),
            ])->all(),
        ])->values()->all();
    }

    /**
     * Replaces the supplier's values for one category's active attributes; keys left out are cleared.
     *
     * @param  array<string, mixed>  $input  attribute key => value
     */
    public function replace(Supplier $supplier, User $user, string $categorySlug, array $input): void
    {
        if ($supplier->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }

        DB::transaction(function () use ($supplier, $user, $categorySlug, $input) {
            // Row lock: category changes and detail writes for one business happen one at a time.
            Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->first();

            $category = $supplier->categories()->where('supplier_categories.is_active', true)
                ->where('supplier_categories.slug', $categorySlug)->first();
            if ($category === null) {
                $this->fail('category', 'Choose one of this business’s categories.');
            }
            $attributes = $this->activeAttributes([$category->id])->keyBy('key');

            $unknown = array_diff(array_keys($input), $attributes->keys()->all());
            if ($unknown !== []) {
                $this->fail('values', 'Unknown detail for '.$category->name.': '.implode(', ', $unknown).'.');
            }

            $rows = [];
            foreach ($input as $key => $value) {
                $attribute = $attributes[$key];
                foreach ($this->rowsFor($attribute, $value, "values.{$key}") as $row) {
                    $rows[] = $row + ['supplier_id' => $supplier->id, 'category_attribute_id' => $attribute->id,
                        'created_at' => now(), 'updated_at' => now()];
                }
            }

            $saved = $supplier->attributeValues()->whereIn('category_attribute_id', $attributes->pluck('id'));
            $facts = fn (iterable $values) => collect($values)->map(fn ($v) => implode('|', [
                $v['category_attribute_id'], $v['category_attribute_option_id'], $v['int_value'], $v['bool_value'] === null ? '' : (int) $v['bool_value'],
            ]))->sort()->values()->all();
            if ($facts($saved->get()) === $facts($rows)) {
                return; // the same answers again are not activity
            }
            $saved->delete();
            if ($rows !== []) {
                SupplierAttributeValue::query()->insert($rows);
            }

            $supplier->touch();
            // Ids only (AuditLogger rule): which category and which attributes now have values.
            $this->audit->record('supplier.attributes_replaced', $user, $supplier, changes: [
                'category_id' => $category->id,
                'attribute_ids' => array_values(array_unique(array_column($rows, 'category_attribute_id'))),
            ]);
            $this->completeness->refresh($supplier);
        });
    }

    /** @return Collection<int, CategoryAttribute> */
    private function activeAttributes(array $categoryIds): Collection
    {
        return CategoryAttribute::query()->whereIn('supplier_category_id', $categoryIds)
            ->where('scope', 'supplier')->where('is_active', true)
            ->orderBy('sort_order')->orderBy('id')
            ->with(['options' => fn ($q) => $q->where('is_active', true)])->get();
    }

    /** @return list<array{category_attribute_option_id: ?int, int_value: ?int, bool_value: ?bool}> */
    private function rowsFor(CategoryAttribute $attribute, mixed $value, string $field): array
    {
        if ($value === null || $value === [] || $value === '') {
            return [];
        }
        $row = fn (?int $option = null, ?int $int = null, ?bool $bool = null) => [
            'category_attribute_option_id' => $option, 'int_value' => $int, 'bool_value' => $bool,
        ];

        switch ($attribute->value_type) {
            case CategoryAttributeValueType::Boolean:
                if (! is_bool($value)) {
                    $this->fail($field, "{$attribute->label}: choose yes or no.");
                }

                return [$row(bool: $value)];
            case CategoryAttributeValueType::Integer:
                if (! is_int($value) || $value < 0 || $value > 1_000_000) {
                    $this->fail($field, "{$attribute->label}: enter a whole number of 0 or more.");
                }

                return [$row(int: $value)];
            default:
                $keys = $attribute->value_type === CategoryAttributeValueType::Single ? (is_string($value) ? [$value] : null) : $value;
                if (! is_array($keys) || ! array_is_list($keys) || array_filter($keys, fn ($k) => ! is_string($k)) !== []) {
                    $this->fail($field, $attribute->value_type === CategoryAttributeValueType::Single
                        ? "{$attribute->label}: choose one option." : "{$attribute->label}: choose options from the list.");
                }
                $options = $attribute->options->keyBy('key');
                $rows = [];
                foreach (array_unique($keys) as $key) {
                    if (! $options->has($key)) {
                        $this->fail($field, "{$attribute->label}: choose options from the list.");
                    }
                    $rows[] = $row(option: $options[$key]->id);
                }

                return $rows;
        }
    }

    private function editorValue(CategoryAttribute $attribute, Collection $values): mixed
    {
        return match ($attribute->value_type) {
            CategoryAttributeValueType::Boolean => $values->first()?->bool_value,
            CategoryAttributeValueType::Integer => $values->first()?->int_value,
            CategoryAttributeValueType::Single => $attribute->options->firstWhere('id', $values->first()?->category_attribute_option_id)?->key,
            CategoryAttributeValueType::Multi => $attribute->options->whereIn('id', $values->pluck('category_attribute_option_id'))->pluck('key')->values()->all(),
        };
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
