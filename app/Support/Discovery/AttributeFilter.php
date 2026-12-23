<?php

namespace App\Support\Discovery;

use App\Enums\CategoryAttributeValueType;
use App\Models\CategoryAttribute;
use App\Models\SupplierCategory;
use Illuminate\Validation\ValidationException;

/**
 * Parses the `attr=key:option,key2:option` discovery param (category architecture §6). Only a single
 * selected category's active, filterable supplier- or album-scope attributes are allowed; a boolean
 * attribute takes `key:yes`. Album tags (WP-2.13) are returned apart: the feed matches them per photo.
 * Unknown or closed details and choices are ignored, so old shared links keep working; a malformed filter is a 422.
 */
final class AttributeFilter
{
    public const MAX_PAIRS = 6;

    /**
     * @return array{supplier: array<int, list<int>|null>, album: array<int, list<int>>} attribute id => option ids (null = boolean true)
     */
    public static function parse(?string $raw, ?string $categorySlug): array
    {
        $raw = trim((string) $raw);
        if ($raw === '') {
            return ['supplier' => [], 'album' => []];
        }
        if ($categorySlug === null || $categorySlug === '') {
            self::fail('Choose one category to filter by its details.');
        }
        $pairs = array_values(array_filter(array_map('trim', explode(',', $raw))));
        if (count($pairs) > self::MAX_PAIRS) {
            self::fail('Choose up to '.self::MAX_PAIRS.' details.');
        }

        $category = SupplierCategory::query()->where('slug', $categorySlug)->where('is_active', true)->first();
        $attributes = $category === null ? collect() : CategoryAttribute::query()
            ->where('supplier_category_id', $category->id)->whereIn('scope', ['supplier', 'album'])
            ->where('is_active', true)->where('is_filterable', true)
            ->with(['options' => fn ($q) => $q->where('is_active', true)])
            ->get()->keyBy('key');

        $resolved = ['supplier' => [], 'album' => []];
        foreach ($pairs as $pair) {
            [$key, $value] = array_pad(explode(':', $pair, 2), 2, '');
            $attribute = $attributes->get($key);
            if ($attribute === null) {
                continue; // a shared link may name a detail an admin has closed since
            }
            if ($attribute->value_type === CategoryAttributeValueType::Boolean) {
                if ($value !== 'yes') {
                    self::fail("Use {$key}:yes.");
                }
                $resolved['supplier'][$attribute->id] = null;

                continue;
            }
            $option = $attribute->options->firstWhere('key', $value);
            if ($option === null) {
                continue;
            }
            $scope = $attribute->scope->value;
            $resolved[$scope][$attribute->id] = [...($resolved[$scope][$attribute->id] ?? []), $option->id];
        }

        return $resolved;
    }

    private static function fail(string $message): never
    {
        throw ValidationException::withMessages(['attr' => $message]);
    }
}
