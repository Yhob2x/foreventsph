<?php

namespace App\Http\Requests\Promo;

use App\Enums\PromoPalette;
use App\Enums\PromoRatio;
use App\Models\PromoTemplate;
use App\Models\Supplier;
use App\Services\Promo\PromoContentBuilder;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** What a supplier typed and chose in the design editor; used for previews and for saving. */
class PromoContentRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Only drawing a template, nothing saved: a member who can only view may do it (BR-032).
        Gate::authorize($this->route('template') !== null ? 'view' : 'update', $this->route('supplier'));

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = [
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'ratio' => ['required', Rule::enum(PromoRatio::class)],
            'content' => ['required', 'array'],
            'content.details' => ['nullable', 'array', 'max:'.PromoContentBuilder::MAX_DETAILS],
            'content.details.*' => ['nullable', 'string', 'max:'.PromoContentBuilder::DETAIL_LENGTH],
            'content.photos' => ['nullable', 'array', 'max:5'],
            'content.photos.*' => ['string', 'distinct'],
            'content.palette' => ['nullable', Rule::enum(PromoPalette::class)],
            'content.mirrored' => ['sometimes', 'boolean'],
            'content.mono' => ['sometimes', 'boolean'],
            'content.accent' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'content.show_logo' => ['sometimes', 'boolean'],
            'content.show_contact' => ['sometimes', 'boolean'],
            'content.show_qr' => ['sometimes', 'boolean'],
        ];
        foreach (PromoContentBuilder::LIMITS as $field => $max) {
            $rules["content.{$field}"] = ['nullable', 'string', "max:{$max}"];
        }

        return $rules;
    }

    public function ratio(PromoTemplate $template): PromoRatio
    {
        if (! in_array($this->validated('ratio'), $template->ratios, true)) {
            throw ValidationException::withMessages(['ratio' => 'This template does not come in that shape.']);
        }

        return PromoRatio::from($this->validated('ratio'));
    }

    /**
     * The known fields only. Photos must be the supplier's own public ones.
     *
     * @return array<string, mixed>
     */
    public function content(Supplier $supplier, PromoTemplate $template): array
    {
        $content = $this->validated('content');
        $photos = $content['photos'] ?? [];
        if (count($photos) > $template->composition->photos()) {
            throw ValidationException::withMessages(['content.photos' => "This template shows up to {$template->composition->photos()} photo(s)."]);
        }
        if ($photos !== [] && array_diff($photos, app(PromoContentBuilder::class)->photos($supplier)->pluck('ulid')->all()) !== []) {
            throw ValidationException::withMessages(['content.photos' => 'Choose photos that are visible on your profile.']);
        }

        return [
            ...collect(PromoContentBuilder::LIMITS)->map(fn ($max, string $field) => $content[$field] ?? null)->all(),
            'details' => array_values(array_filter($content['details'] ?? [], fn ($line) => filled($line))),
            'photos' => array_values($photos),
            'palette' => $content['palette'] ?? null,
            'accent' => $content['accent'] ?? null,
            'mirrored' => (bool) ($content['mirrored'] ?? false) && $template->composition->mirrors(),
            'mono' => (bool) ($content['mono'] ?? $template->composition->mono()),
            'show_logo' => (bool) ($content['show_logo'] ?? true),
            'show_contact' => (bool) ($content['show_contact'] ?? true),
            'show_qr' => (bool) ($content['show_qr'] ?? true),
        ];
    }
}
