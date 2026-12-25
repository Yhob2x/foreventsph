<?php

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Taxonomy\UniqueSlug;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\EventGuideRequest;
use App\Models\EventGuide;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/** Planning guides (WP-5.2). Every change is audited; the audit entry names the changed fields, not the whole text. */
class EventGuideController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** shortcut: every guide with its text in one list, paginate before there are hundreds. */
    public function index(): JsonResponse
    {
        return response()->json(['data' => EventGuide::query()->with(['eventType', 'category', 'location'])
            ->orderByRaw('published_at IS NOT NULL')->orderByDesc('updated_at')->orderByDesc('id')->get()->map(self::present(...))]);
    }

    public function store(EventGuideRequest $request): JsonResponse
    {
        $guide = DB::transaction(function () use ($request) {
            $guide = EventGuide::create(['slug' => UniqueSlug::for(EventGuide::class, $request->validated('title'), 140)] + self::columns($request, null));
            $this->audit->record('event_guide.created', $request->user(), $guide, changes: ['after' => ['title' => $guide->title, 'published' => $guide->published_at !== null]]);

            return $guide;
        });

        return response()->json(['data' => self::present($guide)], 201);
    }

    public function update(EventGuideRequest $request, EventGuide $guide): JsonResponse
    {
        DB::transaction(function () use ($request, $guide) {
            $guide = EventGuide::query()->lockForUpdate()->findOrFail($guide->id);
            $guide->update(self::columns($request, $guide));
            $changed = array_values(array_diff(array_keys($guide->getChanges()), ['updated_at']));
            if ($changed !== []) {
                $action = ! in_array('published_at', $changed, true) ? 'updated' : ($guide->published_at === null ? 'unpublished' : 'published');
                $this->audit->record("event_guide.{$action}", $request->user(), $guide, changes: ['after' => ['title' => $guide->title, 'changed' => $changed]]);
            }
        });

        return response()->json(['data' => self::present($guide->refresh())]);
    }

    public function destroy(Request $request, EventGuide $guide): Response
    {
        DB::transaction(function () use ($request, $guide) {
            $this->audit->record('event_guide.deleted', $request->user(), $guide, changes: ['before' => $guide->only(['slug', 'title'])]);
            $guide->delete();
        });

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private static function columns(EventGuideRequest $request, ?EventGuide $guide): array
    {
        $data = $request->validated();
        $columns = array_intersect_key($data, array_flip(['title', 'summary', 'body']));
        foreach (['event_type' => 'event_type_id', 'category' => 'supplier_category_id', 'location' => 'location_id'] as $field => $column) {
            if (array_key_exists($field, $data)) {
                $columns[$column] = $data[$field] === null ? null : DB::table(EventGuideRequest::LINKS[$field])->where('slug', $data[$field])->value('id');
            }
        }
        if (array_key_exists('published', $data)) {
            $columns['published_at'] = $request->boolean('published') ? ($guide?->published_at ?? now()) : null;
        }

        return $columns;
    }

    /** @return array<string, mixed> */
    private static function present(EventGuide $guide): array
    {
        $guide->loadMissing(['eventType', 'category', 'location']);
        // An inactive link is left out, as on the public page.
        $link = fn ($item) => $item?->is_active ? $item->only(['slug', 'name']) : null;

        return [
            ...$guide->only(['slug', 'title', 'summary', 'body']),
            'event_type' => $link($guide->eventType), 'category' => $link($guide->category), 'location' => $link($guide->location),
            'published_at' => $guide->published_at?->toIso8601String(),
            'updated_at' => $guide->updated_at->toIso8601String(),
        ];
    }
}
