<?php

namespace App\Http\Requests\Admin;

use App\Enums\PromoComposition;
use App\Enums\PromoRatio;
use App\Models\PromoTemplate;
use App\Services\Promo\PromoContentBuilder;
use App\Support\Promo\PromoLook;
use App\Support\ShareCards\CardFont;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;

/** Template settings that are drawn but not saved. The permission is checked on the route (`can:promo-templates.manage`). */
class PromoPreviewRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'template' => ['nullable', 'string', 'exists:promo_templates,ulid'],
            'ratio' => ['required', Rule::enum(PromoRatio::class)],
            ...$this->drawingRules('required'),
        ];
    }

    /**
     * Rules for everything that changes the picture.
     *
     * @param  'required'|'sometimes'  $presence
     * @return array<string, mixed>
     */
    protected function drawingRules(string $presence): array
    {
        $rules = [
            'composition' => [$presence, 'required', Rule::enum(PromoComposition::class)],
            'look' => [$presence, 'required', 'array:'.implode(',', [...PromoLook::COLORS, 'font'])],
            'look.font' => ['required_with:look', Rule::enum(CardFont::class)],
            // Only text the chosen layout has room for.
            'copy' => ['sometimes', 'array:'.implode(',', $this->composition()?->fields() ?? PromoComposition::TEXT_FIELDS)],
            'copy.details' => ['nullable', 'array', 'max:'.PromoContentBuilder::MAX_DETAILS],
            'copy.details.*' => ['nullable', 'string', 'max:'.PromoContentBuilder::DETAIL_LENGTH],
        ];
        foreach (PromoLook::COLORS as $color) {
            $rules["look.{$color}"] = ['required_with:look', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'];
        }
        foreach (PromoContentBuilder::LIMITS as $field => $max) {
            $rules["copy.{$field}"] = ['nullable', 'string', "max:{$max}"];
        }

        return $rules;
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'look.*.regex' => 'Use a color like #1A2B3C.',
            'look.*.required_with' => 'Choose all five colors and a font.',
            'copy.array' => 'This layout has no room for one of these texts.',
        ];
    }

    /** The layout sent, else the saved one. */
    protected function composition(): ?PromoComposition
    {
        $sent = $this->input('composition');
        $template = $this->route('template');

        return (is_string($sent) ? PromoComposition::tryFrom($sent) : null) ?? ($template instanceof PromoTemplate ? $template->composition : null);
    }

    /**
     * Filled texts of the layout's own fields, in one fixed order.
     *
     * @param  array<string, mixed>  $copy
     * @return array<string, mixed>
     */
    protected function cleanCopy(array $copy): array
    {
        if (isset($copy['details'])) {
            $copy['details'] = array_values(array_filter($copy['details'], fn ($line) => filled($line)));
        }

        return array_filter(Arr::only($copy, $this->composition()->fields()), fn ($value) => filled($value));
    }

    /** The settings as a template that is never saved, with the stored artwork of `template`. */
    public function unsavedTemplate(): PromoTemplate
    {
        $data = $this->validated();
        $template = new PromoTemplate([
            'composition' => $data['composition'], 'look' => $data['look'], 'copy' => $this->cleanCopy($data['copy'] ?? []), 'ratios' => [$data['ratio']],
        ]);
        $template->artwork_path = isset($data['template']) ? PromoTemplate::query()->where('ulid', $data['template'])->value('artwork_path') : null;

        return $template;
    }
}
