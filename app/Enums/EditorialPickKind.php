<?php

namespace App\Enums;

/** Kinds of editorial spotlight (recognition audit R-3). Chosen by the team; never sold. Work of the month is "Best of". */
enum EditorialPickKind: string
{
    case SupplierOfTheWeek = 'supplier_of_the_week';
    case NewSupplier = 'new_supplier';

    public function label(): string
    {
        return match ($this) {
            self::SupplierOfTheWeek => 'Supplier of the week',
            self::NewSupplier => 'New supplier spotlight',
        };
    }
}
