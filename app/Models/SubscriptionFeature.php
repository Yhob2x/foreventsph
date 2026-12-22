<?php

namespace App\Models;

use App\Enums\FeatureValueType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['feature_key', 'name', 'description', 'value_type', 'allowed_values', 'sort_order'])]
class SubscriptionFeature extends Model
{
    protected function casts(): array
    {
        return [
            'value_type' => FeatureValueType::class,
            'allowed_values' => 'array',
        ];
    }
}
