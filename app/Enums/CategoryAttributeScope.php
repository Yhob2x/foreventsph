<?php

namespace App\Enums;

/** Where an attribute's value lives (§4 rule 5): supplier and album are stored relationally (filterable), service and package as display-only JSON specs. */
enum CategoryAttributeScope: string
{
    case Supplier = 'supplier';
    case Album = 'album';
    case Service = 'service';
    case Package = 'package';

    public function allowsFilters(): bool
    {
        return $this === self::Supplier || $this === self::Album;
    }

    /** Album tags are option-backed only (§5.3); free text is for display-only specs (§5.4). */
    public function allows(CategoryAttributeValueType $type): bool
    {
        return match ($this) {
            self::Album => $type->hasOptions(),
            self::Supplier => $type !== CategoryAttributeValueType::Text,
            self::Service, self::Package => true,
        };
    }
}
