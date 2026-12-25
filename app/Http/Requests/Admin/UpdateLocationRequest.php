<?php

namespace App\Http\Requests\Admin;

use App\Enums\LocationType;
use App\Services\Analytics\TownReadiness;
use Illuminate\Validation\Validator;

/**
 * Locations come only from the official PSGC import (Negros only, MASTER_BLUEPRINT §1.3), so
 * admins may switch them on or off and reorder them, but not rename, re-code or add places.
 */
class UpdateLocationRequest extends TaxonomyRequest
{
    /** @var array<string, mixed>|null the measured gate, when this opens another town (BR-046) */
    public ?array $gate = null;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
            // Read only when this opens another town.
            'reason' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'costs_confirmed' => ['sometimes', 'boolean'],
            'gate_confirmed' => ['sometimes', 'boolean'],
        ];
    }

    /** Opening another town needs the owner's reason, and a clear yes for what is not measured or not met (WP-5.5). */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $location = $this->route('location');
            if ($validator->errors()->isNotEmpty() || ! $this->boolean('is_active') || $location->is_active || $location->slug === TownReadiness::HOME
                || ! in_array($location->type, [LocationType::City, LocationType::Municipality], true)) {
                return;
            }
            $this->gate = TownReadiness::gate();
            if (mb_strlen(trim((string) $this->input('reason'))) < 5) {
                $validator->errors()->add('reason', 'Write why this town opens now.');
            }
            if (! $this->boolean('costs_confirmed')) {
                $validator->errors()->add('costs_confirmed', 'Confirm the costs and the time to review new suppliers first.');
            }
            if (! $this->gate['met'] && ! $this->boolean('gate_confirmed')) {
                $validator->errors()->add('gate_confirmed', 'The figures for opening another town are not reached yet. Confirm that you open it anyway.');
            }
        }];
    }
}
