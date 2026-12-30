<?php

namespace App\Support\Suppliers;

use App\Models\Supplier;
use App\Models\SupplierSlugRedirect;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Str;

/**
 * Supplier slugs are lowercase, unique and stable (BR-007). A slug counts as taken when any
 * supplier (including soft-deleted ones) uses it or when it redirects to a supplier.
 */
final class SupplierSlug
{
    public const PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';

    /**
     * Runs $create once more when another business took the same address at that moment.
     *
     * @template T
     *
     * @param  Closure(bool): T  $create  gets true the second time, for generate()
     * @return T
     */
    public static function retry(Closure $create): mixed
    {
        try {
            return $create(false);
        } catch (UniqueConstraintViolationException $e) {
            if (! str_contains($e->getMessage(), 'suppliers') || ! str_contains($e->getMessage(), 'slug')) {
                throw $e;
            }

            return $create(true);
        }
    }

    /** @param  bool  $random  adds letters, because inside a transaction MySQL may not see the business that took the address */
    public static function generate(string $name, bool $random = false): string
    {
        $base = (Str::limit(Str::slug($name), 150, '') ?: 'supplier').($random ? '-'.Str::lower(Str::random(4)) : '');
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
