<?php

namespace App\Support\Discovery;

use App\Models\CategoryAttributeOption;
use App\Models\EventType;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The words foreventsPh knows how to spell (WP-9.8): categories, their details, event types, places, the dictionary
 * and the names public suppliers use. Only an unknown word is compared with them, in memory, so a misspelling never
 * becomes a comparison with every database row.
 */
final class SearchVocabulary
{
    private const CACHE_KEY = 'search-vocabulary';

    public static function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    public static function has(string $word): bool
    {
        return isset(self::words()[SearchText::singular($word)]);
    }

    /**
     * The closest known word. `sure`: close enough to search for it without asking. `wide`, for a search that found
     * nobody: the first letter may be wrong too, and a business name may have one more mistake.
     *
     * @return array{word: string, sure: bool}|null
     */
    public static function closest(string $word, bool $wide = false): ?array
    {
        $word = SearchText::singular($word);
        $allowed = SearchText::allowedMistakes($word);
        if ($allowed === 0) {
            return null;
        }
        $length = mb_strlen($word);
        $first = mb_substr(SearchText::sound($word), 0, 1);
        $best = null;
        foreach (self::words() as $known => [$shown, $isName]) {
            $known = (string) $known;
            // The first letter is seldom the wrong one, and "take" must not become "cake".
            if (mb_strlen($known) < 4 || abs(mb_strlen($known) - $length) > 3 || (! $wide && mb_substr(SearchText::sound($known), 0, 1) !== $first)) {
                continue;
            }
            $mistakes = SearchText::mistakes($word, $known);
            // One more than allowed is only a question ("Did you mean …?"), and about a business name only when nobody was found.
            if ($mistakes > $allowed && (($isName && ! $wide) || $mistakes > $allowed + 1 || $length < 5)) {
                continue;
            }
            $score = [$mistakes, $isName, abs(mb_strlen($known) - $length), $known];
            if ($best === null || $score < $best['score']) {
                $best = ['score' => $score, 'word' => $shown, 'sure' => $mistakes <= $allowed];
            }
        }

        return $best === null ? null : ['word' => $best['word'], 'sure' => $best['sure']];
    }

    /** "eventstyling" as "event styling": every part is a known word that is no business name. @return list<string>|null */
    public static function split(string $word, int $parts = 3): ?array
    {
        $known = self::words();
        $is = fn (string $part): bool => ($known[SearchText::singular($part)][1] ?? true) === false;
        for ($i = mb_strlen($word) - 3; $i >= 3; $i--) {
            $left = mb_substr($word, 0, $i);
            $right = mb_substr($word, $i);
            if (! $is($left)) {
                continue;
            }
            $rest = $is($right) ? [$right] : ($parts > 2 ? self::split($right, $parts - 1) : null);
            if ($rest !== null) {
                return [$left, ...$rest];
            }
        }

        return null;
    }

    /** @return array<string, array{string, bool}> word without plural s => [word as written, only known from a business] */
    private static function words(): array
    {
        return Cache::remember(self::CACHE_KEY, now()->addMinutes(5), function (): array {
            $public = Supplier::query()->publiclyEligible()->select('suppliers.id');
            $known = [
                ...SearchIntent::FILLER,
                ...SupplierCategory::query()->where('is_active', true)->pluck('name'),
                ...CategoryAttributeOption::query()->where('is_active', true)->whereHas('attribute', fn ($q) => $q->where('is_active', true)->where('scope', 'supplier'))->pluck('label'),
                ...EventType::query()->where('is_active', true)->pluck('name'),
                ...Location::query()->active()->pluck('name'),
                ...SearchDictionary::texts(),
            ];
            $names = [
                ...Supplier::query()->publiclyEligible()->pluck('name'),
                ...DB::table('supplier_services')->where('is_active', true)->whereNull('deleted_at')->whereIn('supplier_id', $public)->distinct()->pluck('name'),
                ...DB::table('supplier_packages')->where('is_active', true)->whereNull('deleted_at')->whereIn('supplier_id', $public)->distinct()->pluck('name'),
            ];
            $words = [];
            foreach ([false => $known, true => $names] as $isName => $texts) {
                foreach ($texts as $text) {
                    foreach (SearchText::rawTokens($text) as $word) {
                        if (mb_strlen($word) >= 3 && ! ctype_digit($word)) {
                            $words[SearchText::singular($word)] ??= [$word, (bool) $isName];
                        }
                    }
                }
            }

            return $words;
        });
    }
}
