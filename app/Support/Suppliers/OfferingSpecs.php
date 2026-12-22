<?php

namespace App\Support\Suppliers;

use App\Enums\CategoryAttributeScope;
use App\Enums\CategoryAttributeValueType;
use App\Models\CategoryAttribute;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Service and package specs (WP-2.13, §5.4): display-only JSON `{attribute key: value}` checked against
 * the active attributes of the row's category and scope. Stale keys (a detail later deactivated or
 * a changed category) are never shown publicly.
 */
final class OfferingSpecs
{
    /** @return Collection<int, CategoryAttribute> active definitions, in admin order, with active options */
    public static function definitions(CategoryAttributeScope $scope, array $categoryIds): Collection
    {
        if ($categoryIds === []) {
            return collect();
        }

        return CategoryAttribute::query()->whereIn('supplier_category_id', $categoryIds)
            ->where('scope', $scope->value)->where('is_active', true)
            ->orderBy('sort_order')->orderBy('id')
            ->with(['options' => fn ($q) => $q->where('is_active', true)])->get();
    }

    /**
     * Validated, normalized specs; null when nothing is set. Errors are 422 messages on `specs.{key}`.
     *
     * @param  array<string, mixed>|null  $input
     * @return array<string, mixed>|null
     */
    public static function normalize(CategoryAttributeScope $scope, ?int $categoryId, ?array $input): ?array
    {
        $input = array_filter($input ?? [], fn ($value) => $value !== null && $value !== '' && $value !== []);
        if ($input === []) {
            return null;
        }
        $definitions = self::definitions($scope, $categoryId === null ? [] : [$categoryId])->keyBy('key');
        $unknown = array_diff(array_keys($input), $definitions->keys()->all());
        if ($unknown !== []) {
            throw ValidationException::withMessages(['specs' => 'Unknown detail for this category: '.implode(', ', $unknown).'.']);
        }

        $out = [];
        foreach ($definitions as $key => $attribute) {
            if (array_key_exists($key, $input)) {
                $out[$key] = self::value($attribute, $input[$key]);
            }
        }

        return $out;
    }

    /**
     * Public labeled list, in admin order. `$definitions` are active definitions of the row's scope.
     *
     * @param  Collection<int, CategoryAttribute>  $definitions
     * @return list<array{label: string, value: string, unit: ?string}>
     */
    public static function labeled(?array $specs, ?int $categoryId, Collection $definitions): array
    {
        if ($specs === null || $specs === [] || $categoryId === null) {
            return [];
        }
        $out = [];
        foreach ($definitions->where('supplier_category_id', $categoryId) as $attribute) {
            if (! array_key_exists($attribute->key, $specs)) {
                continue;
            }
            $value = $specs[$attribute->key];
            $text = match ($attribute->value_type) {
                CategoryAttributeValueType::Boolean => is_bool($value) ? ($value ? 'Yes' : 'No') : null,
                CategoryAttributeValueType::Integer => is_int($value) ? number_format($value) : null,
                CategoryAttributeValueType::Text => is_string($value) ? $value : null,
                default => implode(', ', $attribute->options->whereIn('key', (array) $value)->pluck('label')->all()),
            };
            if ($text !== null && $text !== '') {
                $unit = $attribute->value_type === CategoryAttributeValueType::Integer ? $attribute->unit : null;
                $out[] = ['label' => $attribute->label, 'value' => $text, 'unit' => $unit];
            }
        }

        return $out;
    }

    private static function value(CategoryAttribute $attribute, mixed $value): mixed
    {
        $field = "specs.{$attribute->key}";
        $fail = fn (string $message) => throw ValidationException::withMessages([$field => "{$attribute->label}: {$message}"]);

        switch ($attribute->value_type) {
            case CategoryAttributeValueType::Boolean:
                return is_bool($value) ? $value : $fail('choose yes or no.');
            case CategoryAttributeValueType::Integer:
                return is_int($value) && $value >= 0 && $value <= 1_000_000 ? $value : $fail('enter a whole number of 0 or more.');
            case CategoryAttributeValueType::Text:
                if (! is_string($value) || trim($value) === '' || mb_strlen(trim($value)) > CategoryAttributeValueType::TEXT_MAX) {
                    $fail('enter up to '.CategoryAttributeValueType::TEXT_MAX.' characters.');
                }

                return trim($value);
            case CategoryAttributeValueType::Single:
                return is_string($value) && $attribute->options->contains('key', $value) ? $value : $fail('choose one option.');
            default:
                if (! is_array($value) || ! array_is_list($value)) {
                    $fail('choose options from the list.');
                }
                foreach ($value as $key) {
                    if (! is_string($key) || ! $attribute->options->contains('key', $key)) {
                        $fail('choose options from the list.');
                    }
                }

                return array_values(array_unique($value));
        }
    }
}
