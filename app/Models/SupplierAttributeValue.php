<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A supplier-declared detail (§5.2): one row per selected option, or one row with int/bool value.
 * Written only by SupplierAttributeService; shown publicly "as stated by the supplier".
 */
class SupplierAttributeValue extends Model
{
    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['bool_value' => 'boolean', 'int_value' => 'integer'];
    }

    /** @return BelongsTo<CategoryAttribute, $this> */
    public function attribute(): BelongsTo
    {
        return $this->belongsTo(CategoryAttribute::class, 'category_attribute_id');
    }

    /** @return BelongsTo<CategoryAttributeOption, $this> */
    public function option(): BelongsTo
    {
        return $this->belongsTo(CategoryAttributeOption::class, 'category_attribute_option_id');
    }
}
