<?php

namespace App\Support\Discovery;

use App\Enums\SearchTermKind;
use App\Models\SearchTerm;
use Illuminate\Support\Facades\Cache;

/** The active dictionary entries (WP-9.8), applied to the words of a search. */
final class SearchDictionary
{
    private const CACHE_KEY = 'search-dictionary';

    /** Also the spelling list: it holds the dictionary's words. */
    public static function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
        SearchVocabulary::forget();
    }

    /**
     * Aliases replace the words they stand for and synonyms add theirs.
     *
     * @param  list<string>  $tokens
     * @return array{list<string>, list<string>, list<string>} the words as read, words added, words the dictionary explained
     */
    public static function read(array $tokens): array
    {
        $added = $explained = [];
        foreach (self::entries() as $entry) {
            if ($entry['kind'] === SearchTermKind::Correction->value || ($at = self::find($tokens, $entry['words'])) === null) {
                continue;
            }
            if ($entry['kind'] === SearchTermKind::Alias->value) {
                $tokens = self::replace($tokens, $at, SearchText::tokens($entry['means']));
            } else {
                $added = [...$added, ...SearchText::tokens($entry['means'])];
                $explained = [...$explained, ...$entry['words']];
            }
        }

        return [$tokens, $added, $explained];
    }

    /**
     * Applies the spelling corrections.
     *
     * @param  list<string>  $raw  words as typed (SearchText::rawTokens)
     * @return array{list<string>, list<string>} the words, and those that were put in
     */
    public static function correct(array $raw): array
    {
        $corrected = [];
        foreach (self::entries() as $entry) {
            if ($entry['kind'] === SearchTermKind::Correction->value && ($at = self::find(array_map(SearchText::singular(...), $raw), $entry['words'])) !== null) {
                $means = SearchText::rawTokens($entry['means']);
                $raw = self::replace($raw, $at, $means);
                $corrected = [...$corrected, ...$means];
            }
        }

        return [$raw, $corrected];
    }

    /** Words the spelling check may use: everything but the misspellings themselves. @return list<string> */
    public static function texts(): array
    {
        return array_merge(...array_map(fn (array $e): array => $e['kind'] === SearchTermKind::Correction->value ? [$e['means']] : [$e['phrase'], $e['means']], self::entries()));
    }

    /** Longest phrases first, so "hair stylist" is read before "stylist". @return list<array{kind: string, phrase: string, words: list<string>, means: string}> */
    private static function entries(): array
    {
        return Cache::remember(self::CACHE_KEY, now()->addHour(), fn (): array => SearchTerm::query()->where('is_active', true)->orderBy('id')->get()
            ->map(fn (SearchTerm $t): array => ['kind' => $t->kind->value, 'phrase' => $t->phrase, 'words' => explode(' ', $t->phrase_key), 'means' => $t->means])
            ->sortByDesc(fn (array $e): int => count($e['words']))->values()->all()) ?: [];
    }

    /**
     * Where the phrase stands: its words in order. Filler may stand between them, and one other word:
     * "takes wedding pictures" holds "take picture".
     *
     * @param  list<string>  $tokens
     * @param  list<string>  $phrase
     * @return list<int>|null positions of the phrase's words
     */
    private static function find(array $tokens, array $phrase): ?array
    {
        foreach (array_keys($tokens, $phrase[0], true) as $start) {
            $at = [$start];
            $others = 0;
            for ($i = $start + 1; $i < count($tokens) && count($at) < count($phrase) && $others < 2; $i++) {
                if ($tokens[$i] === $phrase[count($at)]) {
                    $at[] = $i;
                } elseif (! in_array($tokens[$i], SearchIntent::FILLER, true)) {
                    $others++;
                }
            }
            if (count($at) === count($phrase)) {
                return $at;
            }
        }

        return null;
    }

    /** @param list<string> $tokens @param list<int> $at @param list<string> $with @return list<string> */
    private static function replace(array $tokens, array $at, array $with): array
    {
        $rest = array_diff_key($tokens, array_flip(array_slice($at, 1)));
        $result = [];
        foreach ($rest as $i => $token) {
            $result = $i === $at[0] ? [...$result, ...$with] : [...$result, $token];
        }

        return $result;
    }
}
