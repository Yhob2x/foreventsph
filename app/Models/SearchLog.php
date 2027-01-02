<?php

namespace App\Models;

use App\Support\Discovery\SearchQuery;
use App\Support\Discovery\SearchText;
use App\Support\LocalDate;
use App\Support\Privacy\ContactMask;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;
use Illuminate\Support\Str;

/**
 * One discovery search or filter request (WP-3.5, technical-impact §8 "Admin search insights"). No user id,
 * no IP, no visitor hash. Written only for the first page of a filtered request. Kept 90 days (BR-276,
 * owner approved 2026-12-23).
 */
class SearchLog extends Model
{
    use Prunable;

    public const UPDATED_AT = null;

    public const RETENTION_DAYS = 90;

    /** Filters that make a request a search; anything else (paging, sort, "For you", More Like This) does not. */
    public const SEARCH_KEYS = ['q', 'category', 'location', 'event', 'date', 'min_price', 'max_price', 'verified', 'packages', 'guests', 'attr'];

    /** Those without a column of their own. */
    private const OTHER_FILTERS = ['date', 'min_price', 'max_price', 'verified', 'packages', 'guests', 'attr'];

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['filters' => 'array'];
    }

    public function prunable(): Builder
    {
        return static::where('searched_on', '<', LocalDate::now()->subDays(self::RETENTION_DAYS)->toDateString());
    }

    /**
     * Records the request when it carries at least one search filter. Slugs that match nothing are stored as null;
     * emails and phone numbers typed into the search box are masked. The token lets a profile visit and an inquiry
     * be counted for this search (WP-9.8); it says nothing about who searched.
     *
     * @param  callable(): int  $resultCount  run only when the request is logged
     * @param  int|null  $startedAt  hrtime(true) when the work began
     */
    public static function record(string $view, array $filters, callable $resultCount, ?SearchQuery $search = null, ?int $startedAt = null): ?self
    {
        if (array_intersect_key($filters, array_flip(self::SEARCH_KEYS)) === []) {
            return null;
        }
        $clean = fn (?string $text): string => mb_strtolower(trim((string) ContactMask::mask($text)));
        $term = mb_substr($clean($filters['q'] ?? null), 0, 100);
        $other = array_intersect_key($filters, array_flip(self::OTHER_FILTERS));
        $count = $resultCount();

        $log = new self;
        $log->forceFill([
            'token' => (string) Str::ulid(),
            'term' => $term !== '' ? $term : null,
            'normalized_term' => $term !== '' ? SearchText::key($search?->corrected() ? $clean($search->used) : $term) : null,
            'corrected_term' => $search?->corrected() ? mb_substr($clean($search->used), 0, 120) : null,
            'matched_category_id' => $search?->intent->categories[0] ?? null,
            'filters' => $other === [] ? null : $other,
            'category_id' => isset($filters['category']) ? SupplierCategory::where('slug', $filters['category'])->value('id') : null,
            'location_id' => isset($filters['location']) ? Location::where('slug', $filters['location'])->value('id') : null,
            'event_type_id' => isset($filters['event']) ? EventType::where('slug', $filters['event'])->value('id') : null,
            'view' => $view,
            'result_count' => $count,
            'duration_ms' => $startedAt === null ? null : intdiv(hrtime(true) - $startedAt, 1_000_000),
            'searched_on' => LocalDate::today(),
        ])->save();

        return $log;
    }

    /** One more profile visit or inquiry that came from this search. A wrong or old token counts nothing. */
    public static function credit(?string $token, string $column): void
    {
        if ($token !== null && $token !== '') {
            static::query()->where('token', $token)->where('created_at', '>=', now()->subDay())->where($column, '<', 1000)->increment($column);
        }
    }
}
