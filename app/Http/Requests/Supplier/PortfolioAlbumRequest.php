<?php

namespace App\Http\Requests\Supplier;

use App\Enums\AlbumLayout;
use App\Enums\AlbumVisibility;
use App\Models\EventType;
use App\Models\Location;
use App\Models\Supplier;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * Create or update an event album (WP-2.10). Event type, location and category are slugs of active
 * rows; the category must be one of the business's own, and the service its own (by id). The cover
 * is checked against the album's items by the service, under the supplier lock.
 */
class PortfolioAlbumRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Non-members get 404 before any validation detail is returned.
        Gate::authorize('update', $this->supplier());

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $sometimes = $this->isMethod('post') ? [] : ['sometimes'];
        $exists = fn (Closure $query, string $message) => function (string $attribute, mixed $value, Closure $fail) use ($query, $message) {
            if (is_string($value) && ! $query($value)) {
                $fail($message);
            }
        };

        return [
            'title' => [...$sometimes, 'required', 'string', 'max:150'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'event_type' => ['sometimes', 'nullable', 'string', 'max:160',
                $exists(fn ($slug) => EventType::query()->where('slug', $slug)->where('is_active', true)->exists(), 'Choose an available event type.')],
            'location' => ['sometimes', 'nullable', 'string', 'max:160',
                $exists(fn ($slug) => Location::query()->active()->where('slug', $slug)->exists(), 'Choose an available location in Negros.')],
            'event_month' => ['bail', 'sometimes', 'nullable', 'string', 'date_format:Y-m'],
            'category' => ['sometimes', 'nullable', 'string', 'max:160',
                $exists(fn ($slug) => $this->supplier()->categories()->where('supplier_categories.slug', $slug)->where('supplier_categories.is_active', true)->exists(), 'Choose one of your business categories.')],
            'service' => ['sometimes', 'nullable', 'string', 'size:26',
                $exists(fn ($ulid) => $this->supplier()->services()->where('ulid', $ulid)->exists(), 'Choose one of your services.')],
            'cover' => ['sometimes', 'nullable', 'string', 'size:26'],
            'visibility' => ['sometimes', Rule::enum(AlbumVisibility::class)],
            'layout' => ['sometimes', Rule::enum(AlbumLayout::class)],
            // Album tags (WP-2.13): `attribute-key:option-key`; checked against the album's category by PortfolioAlbumService.
            'tags' => ['sometimes', 'nullable', 'array', 'max:30'],
            'tags.*' => ['required', 'string', 'max:130', 'distinct'],
        ];
    }

    public function supplier(): Supplier
    {
        return $this->route('supplier');
    }

    /** Album tags to set, or null when the request leaves them unchanged. @return list<string>|null */
    public function tags(): ?array
    {
        return $this->has('tags') ? array_values($this->validated('tags') ?? []) : null;
    }

    /** Validated input as album columns; the cover (an item ulid) and tags are returned separately. */
    public function albumAttributes(): array
    {
        $data = $this->validated();
        $out = array_intersect_key($data, array_flip(['title', 'description', 'visibility', 'layout']));
        if (array_key_exists('event_type', $data)) {
            $out['event_type_id'] = $data['event_type'] === null ? null : EventType::query()->where('slug', $data['event_type'])->value('id');
        }
        if (array_key_exists('location', $data)) {
            $out['location_id'] = $data['location'] === null ? null : Location::query()->where('slug', $data['location'])->value('id');
        }
        if (array_key_exists('event_month', $data)) {
            $out['event_month'] = $data['event_month'] === null ? null : $data['event_month'].'-01';
        }
        if (array_key_exists('category', $data)) {
            $out['supplier_category_id'] = $data['category'] === null ? null
                : $this->supplier()->categories()->where('supplier_categories.slug', $data['category'])->value('supplier_categories.id');
        }
        if (array_key_exists('service', $data)) {
            $out['supplier_service_id'] = $data['service'] === null ? null : $this->supplier()->services()->where('ulid', $data['service'])->value('id');
        }

        return $out;
    }
}
