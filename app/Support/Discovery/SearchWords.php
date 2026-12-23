<?php

namespace App\Support\Discovery;

use App\Models\EventType;
use App\Models\Location;

/**
 * What a search says in the customer's own words (audit row 48): everyday and Filipino words for a
 * category or an event, and the event types and places it names.
 */
final class SearchWords
{
    /** The word a customer types => the word our category and event names use. */
    private const SAME_AS = [
        'food' => 'catering', 'pagkain' => 'catering',
        'flower' => 'florist', 'bulaklak' => 'florist', 'decorator' => 'styling', 'decoration' => 'styling',
        'planner' => 'coordinator', 'organizer' => 'coordinator', 'organiser' => 'coordinator',
        'litratista' => 'photographer', 'litrato' => 'photographer', 'cinematographer' => 'videographer',
        'mua' => 'makeup', 'giveaway' => 'souvenir',
        'kasal' => 'wedding', 'kaarawan' => 'birthday', 'bertdey' => 'birthday', 'binyag' => 'christening', 'bunyag' => 'christening', 'baptism' => 'christening',
    ];

    /** The search with the matching English word added after each word above. */
    public static function expand(string $search): string
    {
        $added = array_filter(array_map(fn (string $word): ?string => self::SAME_AS[$word] ?? null, self::words($search)));

        return trim($search.' '.implode(' ', $added));
    }

    /** Active event types the search names. @return list<int> */
    public static function eventTypeIds(string $search): array
    {
        $wanted = self::words(self::expand($search));

        return EventType::query()->where('is_active', true)->get(['id', 'name'])
            ->filter(fn (EventType $type): bool => array_diff(array_intersect($wanted, self::words($type->name)), ['other']) !== [])
            ->pluck('id')->all();
    }

    /** Active places the search names; a province brings its towns. @return list<int> */
    public static function locationIds(string $search): array
    {
        $wanted = array_diff(self::words($search), ['city', 'municipality', 'province']);
        if ($wanted === []) {
            return [];
        }
        $places = Location::query()->active()->get(['id', 'parent_id', 'name']);
        $named = $places->filter(fn (Location $place): bool => array_intersect($wanted, self::words($place->name)) !== [])->pluck('id');

        return $places->filter(fn (Location $place): bool => $named->contains($place->id) || $named->contains($place->parent_id))->pluck('id')->all();
    }

    /** Whole words of three letters or more, without a plural s. @return list<string> */
    private static function words(string $text): array
    {
        $words = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $words = array_filter($words, fn (string $word): bool => mb_strlen($word) >= 3);

        return array_values(array_unique(array_map(fn (string $word): string => mb_strlen($word) > 3 ? (string) preg_replace('/s$/', '', $word) : $word, $words)));
    }
}
