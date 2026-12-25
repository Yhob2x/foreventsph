<?php

namespace App\Support\Discovery;

/** Words of a search and how far apart two spellings are. No database. */
final class SearchText
{
    /** Lower-case words in the order typed, without a plural s; "make-up" is one word. @return list<string> */
    public static function tokens(string $text): array
    {
        return array_map(self::singular(...), self::rawTokens($text));
    }

    /** The same words with their plural s, to show them again. @return list<string> */
    public static function rawTokens(string $text): array
    {
        return preg_split('/[^\p{L}\p{N}]+/u', str_replace('-', '', mb_strtolower($text)), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    }

    public static function singular(string $word): string
    {
        return mb_strlen($word) > 3 ? (string) preg_replace('/s$/', '', $word) : $word;
    }

    /** One spelling for every way of writing the same phrase. */
    public static function key(string $text): string
    {
        return mb_substr(implode(' ', self::tokens($text)), 0, 100);
    }

    /** The word by its sound: "fotografer" and "photographer" are the same, so are "katering" and "catering". */
    public static function sound(string $word): string
    {
        $word = strtr($word, ['ph' => 'f', 'ck' => 'k', 'c' => 'k', 'z' => 's', 'y' => 'i']);

        return (string) preg_replace('/(.)\1+/u', '$1', $word);
    }

    /** How many wrong letters a word of this length may have. Short words have too many neighbours to guess. */
    public static function allowedMistakes(string $word): int
    {
        return match (true) {
            mb_strlen($word) < 4 => 0,
            mb_strlen($word) < 8 => 1,
            default => 2,
        };
    }

    /** Wrong, missing, extra or swapped letters between two words (optimal string alignment), by sound. */
    public static function mistakes(string $a, string $b): int
    {
        $a = mb_str_split(self::sound($a));
        $b = mb_str_split(self::sound($b));
        $rows = [range(0, count($b))];
        foreach ($a as $i => $letter) {
            $rows[$i + 1] = [$i + 1];
            foreach ($b as $j => $other) {
                $rows[$i + 1][$j + 1] = min($rows[$i][$j + 1] + 1, $rows[$i + 1][$j] + 1, $rows[$i][$j] + ($letter === $other ? 0 : 1));
                if ($i > 0 && $j > 0 && $letter === $b[$j - 1] && $a[$i - 1] === $other) {
                    $rows[$i + 1][$j + 1] = min($rows[$i + 1][$j + 1], $rows[$i - 1][$j - 1] + 1);
                }
            }
        }

        return $rows[count($a)][count($b)];
    }
}
