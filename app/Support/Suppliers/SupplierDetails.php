<?php

namespace App\Support\Suppliers;

use App\Enums\CategoryAttributeValueType;
use App\Enums\CategoryPresentation;
use App\Models\Supplier;
use App\Models\SupplierAttributeValue;
use Illuminate\Support\Collection;

/**
 * Public view of a supplier's declared category details (WP-2.12, §7): grouped per assigned active
 * category, plus highlight labels for the primary category. Needs `categories` (active, in order) and
 * `attributeValues.attribute/option` loaded. Values of inactive attributes or options are left out.
 */
final class SupplierDetails
{
    /** @return list<array{category: array{slug: string, name: string}, items: list<array{key: string, label: string, values: list<string>}>}> */
    public static function grouped(Supplier $supplier): array
    {
        return $supplier->categories->map(function ($category) use ($supplier) {
            $items = self::values($supplier, $category->id)
                ->groupBy('category_attribute_id')
                ->map(fn (Collection $rows) => [
                    'key' => $rows->first()->attribute->key,
                    'label' => $rows->first()->attribute->label,
                    'values' => $rows->map(fn (SupplierAttributeValue $v) => self::valueLabel($v))->values()->all(),
                ])->values()->all();

            return $items === [] ? null : ['category' => ['slug' => $category->slug, 'name' => $category->name], 'items' => $items];
        })->filter()->values()->all();
    }

    /** Primary-category highlights, in admin order; a guest capacity from real packages comes first for menu and venue. @return list<string> */
    public static function highlights(Supplier $supplier): array
    {
        $primary = $supplier->categories->first();
        if ($primary === null) {
            return [];
        }
        $highlights = [];
        $capacity = $supplier->guest_capacity ?? null;
        if ($capacity !== null && (int) $capacity > 0) {
            if ($primary->presentation === CategoryPresentation::Menu) {
                $highlights[] = 'Serves up to '.number_format((int) $capacity).' guests';
            } elseif ($primary->presentation === CategoryPresentation::Venue) {
                $highlights[] = 'Up to '.number_format((int) $capacity).' guests';
            }
        }
        foreach (self::values($supplier, $primary->id) as $value) {
            $type = $value->attribute->value_type;
            if ($type === CategoryAttributeValueType::Boolean) {
                if ($value->bool_value) {
                    $highlights[] = $value->attribute->label;
                }
            } elseif ($type === CategoryAttributeValueType::Integer) {
                $highlights[] = $value->attribute->label.': '.self::valueLabel($value);
            } else {
                $highlights[] = self::valueLabel($value);
            }
        }

        return $highlights;
    }

    /** @return Collection<int, SupplierAttributeValue> */
    private static function values(Supplier $supplier, int $categoryId): Collection
    {
        if (! $supplier->relationLoaded('attributeValues')) {
            return collect();
        }

        return $supplier->attributeValues
            ->filter(fn (SupplierAttributeValue $v) => $v->attribute !== null && $v->attribute->is_active
                && (int) $v->attribute->supplier_category_id === $categoryId
                && (! $v->attribute->value_type->hasOptions() || ($v->option !== null && $v->option->is_active)))
            ->sortBy(fn (SupplierAttributeValue $v) => [$v->attribute->sort_order, $v->attribute->id, $v->option?->sort_order ?? 0, $v->option?->id ?? 0])
            ->values();
    }

    private static function valueLabel(SupplierAttributeValue $value): string
    {
        return match ($value->attribute->value_type) {
            CategoryAttributeValueType::Boolean => $value->bool_value ? 'Yes' : 'No',
            CategoryAttributeValueType::Integer => trim(number_format((int) $value->int_value).' '.($value->attribute->unit ?? '')),
            default => (string) $value->option?->label,
        };
    }
}
