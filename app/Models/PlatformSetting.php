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

    /** The stored value, or the default when the row is missing (e.g. seeder not run yet). */
    public static function valueOf(string $key, mixed $default = null): mixed
    {
        return static::query()->where('setting_key', $key)->first()?->value ?? $default;
    }
}
