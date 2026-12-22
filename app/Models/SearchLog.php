<?php

namespace App\Models;

use App\Support\LocalDate;
use App\Support\Privacy\ContactMask;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/**
 * One discovery search or filter request (WP-3.5, technical-impact §8 "Admin search insights"). No user id,
 * no IP, no visitor hash. Written only for the first page of a filtered request. Kept 90 days (BR-276,
 * provisional default, owner to confirm).
 */
class SearchLog extends Model
{
    use Prunable;

    public const UPDATED_AT = null;

    public const RETENTION_DAYS = 90;

    /** Filters that make a request a search; anything else (paging, sort, "For you", More Like This) does not. */
    public const SEARCH_KEYS = ['q', 'category', 'location', 'event', 'max_price', 'verified', 'guests', 'attr'];

    protected $guarded = ['*'];

    public function prunable(): Builder
    {
        return static::where('searched_on', '<', LocalDate::now()->subDays(self::RETENTION_DAYS)->toDateString());
    }

    /**
     * Records the request when it carries at least one search filter. Slugs that match nothing are stored as null;
     * emails and phone numbers typed into the search box are masked.
     *
     * @param  callable(): int  $resultCount  run only when the request is logged
     */
    public static function record(string $view, array $filters, callable $resultCount): void
    {
        if (array_intersect_key($filters, array_flip(self::SEARCH_KEYS)) === []) {
            return;
        }
        $term = isset($filters['q']) ? mb_substr(mb_strtolower(trim((string) ContactMask::mask($filters['q']))), 0, 100) : '';

        (new self)->forceFill([
            'term' => $term !== '' ? $term : null,
            'category_id' => isset($filters['category']) ? SupplierCategory::where('slug', $filters['category'])->value('id') : null,
            'location_id' => isset($filters['location']) ? Location::where('slug', $filters['location'])->value('id') : null,
            'event_type_id' => isset($filters['event']) ? EventType::where('slug', $filters['event'])->value('id') : null,
            'view' => $view,
            'result_count' => $resultCount(),
            'searched_on' => LocalDate::today(),
        ])->save();
    }
}
