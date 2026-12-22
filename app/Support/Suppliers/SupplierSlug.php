<?php

namespace App\Support\Suppliers;

use App\Models\Supplier;
use App\Models\SupplierSlugRedirect;
use Illuminate\Support\Str;

/**
 * Supplier slugs are lowercase, unique and stable (BR-007). A slug counts as taken when any
 * supplier (including soft-deleted ones) uses it or when it redirects to a supplier.
 */
final class SupplierSlug
{
    public const PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';

    public static function generate(string $name): string
    {
        $base = Str::limit(Str::slug($name), 150, '') ?: 'supplier';
        $slug = $base;

        for ($n = 2; self::takenByOther($slug); $n++) {
            $slug = "{$base}-{$n}";
        }

        return $slug;
    }

    /** True when the slug is used by a supplier other than $supplier, or redirects to one. */
    public static function takenByOther(string $slug, ?Supplier $supplier = null): bool
    {
        $usedBySupplier = Supplier::withTrashed()
            ->where('slug', $slug)
            ->when($supplier, fn ($q) => $q->whereKeyNot($supplier->getKey()))
            ->exists();

        $usedByRedirect = SupplierSlugRedirect::query()
            ->where('old_slug', $slug)
            ->when($supplier, fn ($q) => $q->where('supplier_id', '!=', $supplier->getKey()))
            ->exists();

        return $usedBySupplier || $usedByRedirect;
    }
}
