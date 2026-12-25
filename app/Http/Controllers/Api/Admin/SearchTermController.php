<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\SearchTermKind;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SearchTermRequest;
use App\Models\SearchTerm;
use App\Support\Audit\AuditLogger;
use App\Support\Discovery\SearchIntent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** The search dictionary (WP-9.8): synonyms, aliases and spelling corrections. Changes work at once and are audited. */
class SearchTermController extends Controller
{
    private const FIELDS = ['kind', 'phrase', 'means', 'is_active'];

    public function __construct(private readonly AuditLogger $audit) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'max:100'],
            'kind' => ['sometimes', Rule::enum(SearchTermKind::class)],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $like = '%'.SearchIntent::escape(trim($filters['q'] ?? '')).'%';
        $page = SearchTerm::query()
            ->when($like !== '%%', fn ($q) => $q->where(fn ($w) => $w->where('phrase', 'like', $like)->orWhere('means', 'like', $like)))
            ->when($filters['kind'] ?? null, fn ($q, string $kind) => $q->where('kind', $kind))
            ->orderBy('phrase')->orderBy('id')->paginate(25);

        return response()->json([
            'data' => array_map(self::present(...), $page->items()),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function store(SearchTermRequest $request): JsonResponse
    {
        $term = DB::transaction(function () use ($request) {
            $term = SearchTerm::create([...$request->validated(), 'is_active' => $request->boolean('is_active', true)]);
            $this->audit->record('search_term.created', $request->user(), $term, changes: ['after' => $term->only(self::FIELDS)]);

            return $term;
        });

        return response()->json(['data' => self::present($term)], 201);
    }

    public function update(SearchTermRequest $request, SearchTerm $searchTerm): JsonResponse
    {
        DB::transaction(function () use ($request, $searchTerm) {
            $before = $searchTerm->only(self::FIELDS);
            $searchTerm->update($request->validated());
            $changed = array_flip(array_intersect(array_keys($searchTerm->getChanges()), self::FIELDS));
            if ($changed !== []) {
                $this->audit->record('search_term.updated', $request->user(), $searchTerm, changes: [
                    'before' => ['phrase' => $before['phrase'], ...array_intersect_key($before, $changed)],
                    'after' => array_intersect_key($searchTerm->only(self::FIELDS), $changed),
                ]);
            }
        });

        return response()->json(['data' => self::present($searchTerm)]);
    }

    public function destroy(Request $request, SearchTerm $searchTerm): Response
    {
        DB::transaction(function () use ($request, $searchTerm) {
            $this->audit->record('search_term.deleted', $request->user(), $searchTerm, changes: ['before' => $searchTerm->only(self::FIELDS)]);
            $searchTerm->delete();
        });

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private static function present(SearchTerm $term): array
    {
        return ['id' => $term->id, 'kind' => $term->kind->value, 'phrase' => $term->phrase, 'means' => $term->means, 'is_active' => $term->is_active];
    }
}
