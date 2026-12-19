<?php

namespace App\Models;

use App\Enums\SettingValueType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['setting_key', 'value', 'value_type', 'description', 'is_public'])]
class PlatformSetting extends Model
{
    protected function casts(): array
    {
        return [
            'value' => 'json',
            'value_type' => SettingValueType::class,
            'is_public' => 'boolean',
        ];
    }
}
