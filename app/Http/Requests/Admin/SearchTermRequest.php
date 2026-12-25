<?php

namespace App\Http\Requests\Admin;

use App\Enums\SearchTermKind;
use App\Models\SearchTerm;
use App\Support\Discovery\SearchIntent;
use App\Support\Discovery\SearchText;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** A dictionary entry, new or changed (WP-9.8). */
class SearchTermRequest extends TaxonomyRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $needed = $this->route('searchTerm') === null ? 'required' : 'sometimes';

        return [
            'kind' => [$needed, Rule::enum(SearchTermKind::class)],
            'phrase' => [$needed, 'string', 'min:2', 'max:100'],
            'means' => [$needed, 'string', 'min:2', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return list<callable> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $term = $this->route('searchTerm');
            if ($this->has('phrase')) {
                $key = SearchText::key($this->string('phrase'));
                if ($key === '' || array_diff(explode(' ', $key), SearchIntent::FILLER) === []) {
                    $validator->errors()->add('phrase', 'Search ignores these words. Enter the words that say what is meant.');
                } elseif (SearchTerm::query()->where('phrase_key', $key)->when($term, fn ($q) => $q->whereKeyNot($term->id))->exists()) {
                    $validator->errors()->add('phrase', 'These words are already in the list. Change that entry instead.');
                }
            }
            if ($this->has('means')) {
                if (! SearchIntent::understands($this->string('means'))) {
                    $validator->errors()->add('means', 'Use the words of a category, a category detail, an event type or a place.');
                } elseif (SearchText::key($this->string('means')) === SearchText::key($this->input('phrase', $term?->phrase ?? ''))) {
                    $validator->errors()->add('means', 'This says the same as the words customers type.');
                }
            }
        }];
    }
}
