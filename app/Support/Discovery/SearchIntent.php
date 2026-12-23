<?php

namespace App\Support\Discovery;

use App\Models\CategoryAttributeOption;
use App\Models\EventType;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * What a search asks for, in the customer's own words: a business by name, what it offers (a category or a
 * declared detail), an event it serves and a place it serves.
 *
 * - A business name wins when a name holds every word and at least one word means nothing else.
 * - What is offered decides; the event then only describes it ("birthday photographer").
 * - A place always narrows ("photographer in Kabankalan").
 */
final class SearchIntent
{
    /** Phrases people write in more than one way. */
    private const PHRASES = [
        'make up' => 'makeup', 'make-up' => 'makeup', 'hmua' => 'makeup', 'hair stylist' => 'hair makeup', 'hairstylist' => 'hair makeup', 'hairdresser' => 'hair makeup',
        'photobooth' => 'photo booth', 'photo-booth' => 'photo booth', '18th birthday' => 'debut',
        'events place' => 'venue', 'event place' => 'venue', 'kiddie' => 'kids',
    ];

    /** The word a customer types => the word our category and event names use. */
    private const SAME_AS = [
        'food' => 'catering', 'pagkain' => 'catering', 'pagkaon' => 'catering', 'kaon' => 'catering', 'handa' => 'catering', 'handaan' => 'catering',
        'flower' => 'florist', 'bulaklak' => 'florist', 'bulak' => 'florist', 'decorator' => 'styling', 'decoration' => 'styling', 'decor' => 'styling', 'dekorasyon' => 'styling',
        'planner' => 'coordinator', 'organizer' => 'coordinator', 'organiser' => 'coordinator',
        'litratista' => 'photographer', 'litrato' => 'photographer', 'cinematographer' => 'videographer',
        'mua' => 'makeup', 'giveaway' => 'souvenir', 'kakanin' => 'dessert',
        'kasal' => 'wedding', 'kasalan' => 'wedding', 'kaarawan' => 'birthday', 'bertdey' => 'birthday', 'bday' => 'birthday',
        'binyag' => 'christening', 'bunyag' => 'christening', 'baptism' => 'christening', 'baptismal' => 'christening', 'binyagan' => 'christening', 'debutante' => 'debut',
    ];

    /** Words that say nothing about which supplier is meant. */
    private const FILLER = ['a', 'an', 'and', 'at', 'by', 'day', 'for', 'from', 'full', 'in', 'my', 'near', 'of', 'on', 'or', 'over', 'per', 'the', 'to', 'up', 'with',
        'ng', 'sa', 'para', 'ang', 'event', 'guest', 'party', 'room', 'service', 'supplier', 'city', 'municipality', 'province',
        'affordable', 'best', 'cheap', 'good', 'package', 'price', 'rate'];

    /** Words around an event or a budget: "kids birthday", "intimate church wedding", "for 100 pax". They may still be part of a business name. */
    private const DESCRIBING = ['budget', 'under', 'below', 'pax', 'find', 'hire', 'looking', 'need', 'i', 'me', 'we',
        'kid', 'child', 'children', 'boy', 'girl', 'adult', '1st', '7th', 'first', 'church', 'civil', 'beach', 'garden', 'intimate', 'simple', 'small', 'big', 'grand',
        'theme', 'themed', 'reception', 'celebration', 'idea'];

    /**
     * @param  list<string>  $nameWords  set when the search is a business name: every word it must hold
     * @param  list<int>  $categories
     * @param  list<int>  $details
     * @param  list<int>  $events
     * @param  list<int>  $places
     * @param  list<string>  $unknown  words with no meaning here, to look up in the suppliers' own text
     */
    private function __construct(
        public readonly array $nameWords = [],
        public readonly array $categories = [],
        public readonly array $details = [],
        public readonly array $events = [],
        public readonly array $places = [],
        public readonly array $unknown = [],
    ) {}

    public static function parse(string $search): self
    {
        $typed = self::words($search);
        $words = self::words(strtr(mb_strtolower($search), self::PHRASES));
        $said = $words;
        $words = array_values(array_unique([...$words, ...array_filter(array_map(fn (string $w): ?string => self::SAME_AS[$w] ?? null, $words))]));

        [$events, $eventWords] = self::events($words);
        [$places, $placeWords] = self::places($words);
        [$categories, $categoryWords] = self::categories($words);
        [$details, $detailWords, $detailCategories, $phraseWords] = self::details($said, $eventWords, $categoryWords);

        // "photo booth" is a detail of rentals; its "photo" does not also ask for photographers.
        if ($phraseWords !== []) {
            [$otherwise] = self::categories(array_values(array_diff($words, $phraseWords)));
            $categories = array_values(array_filter($categories, fn (int $id): bool => in_array($id, $otherwise, true) || in_array($id, $detailCategories, true)));
        }

        $known = [...$eventWords, ...$placeWords, ...$detailWords, ...$categoryWords, ...self::FILLER, ...array_keys(self::SAME_AS)];
        $unknown = array_values(array_filter(array_diff($words, $known), fn (string $w): bool => ! ctype_digit($w)));
        // Only when no offer is named: one "Lens Photo Studio" must not hide the other photographers from "photo studio".
        if ($unknown !== [] && $categories === [] && $details === [] && Supplier::query()->publiclyEligible()->where(fn (Builder $q) => self::nameHolds($q, $typed))->exists()) {
            return new self(nameWords: $typed);
        }

        $unknown = array_values(array_diff($unknown, self::DESCRIBING));

        return new self([], $categories, $details, $categories === [] && $details === [] ? $events : [], $places, $unknown);
    }

    /** @param Builder<Supplier> $query */
    public function apply(Builder $query, string $term): void
    {
        if ($this->nameWords !== []) {
            self::nameHolds($query, $this->nameWords);

            return;
        }

        $offers = $this->categories !== [] || $this->details !== [];
        $query->where(function (Builder $q) use ($term, $offers) {
            // The words exactly as typed. Once an offer is named, a description that only mentions the word
            // ("we welcome photo shoots") is not an answer; a business or service name still is.
            $q->where(fn (Builder $t) => self::textHolds($t, $term, namesOnly: $offers));
            if ($offers || $this->events !== [] || $this->places !== []) {
                $q->orWhere(fn (Builder $n) => $n
                    ->when($offers, fn (Builder $o) => $o->where(fn (Builder $either) => $either
                        ->whereHas('categories', fn (Builder $c) => $c->whereIn('supplier_categories.id', $this->categories))
                        ->orWhereHas('attributeValues', fn (Builder $v) => $v->whereIn('category_attribute_option_id', $this->details))))
                    ->when($this->events !== [], fn (Builder $e) => $e->whereHas('eventTypes', fn (Builder $t) => $t->whereIn('event_types.id', $this->events)))
                    ->when($this->places !== [], fn (Builder $p) => $p->whereHas('serviceAreas', fn (Builder $l) => $l->whereIn('locations.id', $this->places)))
                    // "videoke in Kabankalan" asks for videoke, not for everyone in Kabankalan.
                    ->when(! $offers, fn (Builder $u) => $this->holdsUnknown($u)));
            } elseif ($this->unknown !== []) {
                $q->orWhere(fn (Builder $all) => $this->holdsUnknown($all));
            }
        });
    }

    /** @param Builder<Supplier> $query */
    private function holdsUnknown(Builder $query): void
    {
        foreach ($this->unknown as $word) {
            $query->where(fn (Builder $t) => self::textHolds($t, $word));
        }
    }

    /** @param Builder<Supplier> $query @param list<string> $words */
    private static function nameHolds(Builder $query, array $words): void
    {
        foreach ($words as $word) {
            $query->where('suppliers.name', 'like', '%'.self::escape($word).'%');
        }
    }

    /**
     * LIKE on every driver, so tests and production give the same results. MySQL's natural language search
     * returned everyone who wrote any one of the words. Fast enough for thousands of suppliers.
     *
     * @param  Builder<Supplier>  $query
     */
    private static function textHolds(Builder $query, string $text, bool $namesOnly = false): void
    {
        $text = trim(self::escape($text));
        if ($text === '') {
            $query->whereRaw('1 = 0');

            return;
        }
        $like = '%'.$text.'%';
        $query->where('suppliers.name', 'like', $like)
            ->when(! $namesOnly, fn (Builder $q) => $q->orWhere('suppliers.tagline', 'like', $like)->orWhere('suppliers.description', 'like', $like))
            ->orWhereHas('services', fn (Builder $s) => $s->where('is_active', true)
                ->where(fn (Builder $w) => $w->where('supplier_services.name', 'like', $like)
                    ->when(! $namesOnly, fn (Builder $d) => $d->orWhere('supplier_services.description', 'like', $like))));
    }

    /** % and _ typed by a visitor are not wildcards. (SQLite has no default escape character; harmless there.) */
    private static function escape(string $text): string
    {
        return str_replace(['%', '_'], '', $text);
    }

    /** @param list<string> $words @return array{list<int>, list<string>} */
    private static function events(array $words): array
    {
        $ids = $used = [];
        foreach (EventType::query()->where('is_active', true)->get(['id', 'name']) as $type) {
            $hit = array_diff(array_intersect($words, self::words($type->name)), ['other', ...self::FILLER]);
            if ($hit !== []) {
                $ids[] = $type->id;
                $used = [...$used, ...$hit];
            }
        }

        return [$ids, $used];
    }

    /**
     * Places named in full ("San Carlos", never only "San"); a province also by one of its words ("Negros").
     * A province brings its towns, and a town brings its province: serving a province covers every town in it.
     *
     * @param  list<string>  $words
     * @return array{list<int>, list<string>}
     */
    private static function places(array $words): array
    {
        $places = Location::query()->active()->get(['id', 'parent_id', 'province_id', 'name', 'type']);
        $significant = fn (Location $place): array => array_values(array_diff(self::words($place->name), self::FILLER));
        $named = $places->filter(fn (Location $place): bool => $significant($place) !== [] && array_diff($significant($place), $words) === []);
        if ($named->isEmpty()) {
            $named = $places->filter(fn (Location $place): bool => $place->type->value === 'province' && array_intersect($significant($place), $words) !== []);
        }

        return [
            self::placesCovering($places, $named),
            array_values(array_intersect($words, $named->flatMap($significant)->all())),
        ];
    }

    /**
     * @param  Collection<int, Location>  $places
     * @param  Collection<int, Location>  $named
     * @return list<int>
     */
    private static function placesCovering(Collection $places, Collection $named): array
    {
        $ids = $named->pluck('id');

        return $places->filter(fn (Location $place): bool => $ids->contains($place->id) || $ids->contains($place->parent_id))->pluck('id')
            ->merge($named->flatMap(fn (Location $place): array => $place->type->value === 'province' ? [] : [$place->parent_id, $place->province_id]))
            ->filter()->unique()->values()->all();
    }

    /**
     * Declared details ("DJ", "lechon", "photo booth"). A label found in full wins over labels that share a word.
     * A language says how someone works, so it only counts when nothing else is asked for.
     *
     * @param  list<string>  $words
     * @param  list<string>  $eventWords
     * @param  list<string>  $categoryWords  words that already name a category
     * @return array{list<int>, list<string>, list<int>, list<string>} option ids, words used, category ids, words of full labels of two or more words
     */
    private static function details(array $words, array $eventWords, array $categoryWords): array
    {
        // "Corporate events" is about the event, and "kids birthday" is every birthday.
        $ignored = [...self::FILLER, ...$eventWords, 'wedding', ...($eventWords !== [] ? ['kid', 'kiddie', 'children'] : [])];
        $wanted = array_values(array_filter(array_diff($words, $ignored), fn (string $w): bool => ! ctype_digit($w)));
        if ($wanted === []) {
            return [[], [], [], []];
        }
        $hits = CategoryAttributeOption::query()->where('is_active', true)
            ->whereHas('attribute', fn ($q) => $q->where('is_active', true)->where('scope', 'supplier')->when($categoryWords !== [], fn ($a) => $a->where('key', '!=', 'language')))
            ->with('attribute:id,supplier_category_id')->get(['id', 'label', 'category_attribute_id'])
            ->map(function (CategoryAttributeOption $option) use ($wanted, $ignored): array {
                $label = array_values(array_diff(self::words($option->label), $ignored));

                return ['option' => $option, 'used' => array_values(array_intersect($wanted, $label)), 'full' => $label !== [] && array_diff($label, $wanted) === []];
            })
            ->filter(fn (array $hit): bool => $hit['used'] !== []);
        if ($hits->contains('full', true)) {
            $covered = $hits->where('full', true)->flatMap(fn (array $hit): array => $hit['used'])->all();
            $hits = $hits->filter(fn (array $hit): bool => $hit['full'] || array_diff($hit['used'], $covered) !== []);
        }

        // "photo" asks for photographers, not for every label that contains the word.
        $hits = $hits->filter(fn (array $hit): bool => $hit['full'] || array_diff($hit['used'], $categoryWords) !== []);

        return [
            $hits->map(fn (array $hit): int => $hit['option']->id)->values()->all(),
            $hits->flatMap(fn (array $hit): array => $hit['used'])->unique()->values()->all(),
            $hits->map(fn (array $hit): int => $hit['option']->attribute->supplier_category_id)->unique()->values()->all(),
            $hits->filter(fn (array $hit): bool => $hit['full'] && count($hit['used']) > 1)->flatMap(fn (array $hit): array => $hit['used'])->unique()->values()->all(),
        ];
    }

    /**
     * Active categories by word stem: "photographer" is Photography, "caterers" is Catering. A longer start
     * is enough ("photo", "video"); "event" is in most searches, so it names nothing.
     *
     * @param  list<string>  $words
     * @return array{list<int>, list<string>}
     */
    private static function categories(array $words): array
    {
        $ids = $used = [];
        foreach (SupplierCategory::query()->where('is_active', true)->get(['id', 'name']) as $category) {
            $stems = array_filter(array_map(self::stem(...), self::words($category->name)));
            foreach ($words as $word) {
                $stem = self::stem($word);
                if ($stem === null) {
                    continue;
                }
                foreach ($stems as $own) {
                    if ($own === $stem || (strlen($stem) >= 5 && str_starts_with($own, $stem))) {
                        $ids[$category->id] = $category->id;
                        $used[] = $word;
                    }
                }
            }
        }

        return [array_values($ids), $used];
    }

    private static function stem(string $word): ?string
    {
        // Drop one ending, but never leave fewer than 4 letters.
        return strlen($word) < 4 || in_array($word, self::FILLER, true) ? null
            : (string) preg_replace('/(?<=.{4})(ment|ing|ist|ion|er|or|al|y|e)$/u', '', $word);
    }

    /** Whole lower-case words without a plural s. @return list<string> */
    private static function words(string $text): array
    {
        $words = preg_split('/[^\p{L}\p{N}]+/u', str_replace('-', '', mb_strtolower($text)), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return array_values(array_unique(array_map(fn (string $word): string => mb_strlen($word) > 3 ? (string) preg_replace('/s$/', '', $word) : $word, $words)));
    }
}
