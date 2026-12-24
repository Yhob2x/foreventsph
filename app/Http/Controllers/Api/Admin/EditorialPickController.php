<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\EditorialPickKind;
use App\Http\Controllers\Controller;
use App\Models\EditorialPick;
use App\Models\Supplier;
use App\Services\Suppliers\EditorialSpotlightService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Schedules editorial spotlight picks (recognition audit R-3, `suppliers.moderate`). A reason is required and audited. */
class EditorialPickController extends Controller
{
    public function __construct(private readonly EditorialSpotlightService $spotlight) {}

    public function index(): JsonResponse
    {
        // `showing`: the business passes the rule of EditorialSpotlightService::live(), whatever the dates.
        $picks = EditorialPick::query()->with('supplier')->withExists(['supplier as showing' => fn ($q) => $q->publiclyEligible()])
            ->where('ends_at', '>', now())->orderBy('starts_at')->limit(200)->get();

        return response()->json(['data' => $picks->map(fn ($p) => [...self::present($p), 'showing' => (bool) $p->showing])]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'supplier' => ['required', 'string', 'max:160'],
            'kind' => ['required', Rule::enum(EditorialPickKind::class)],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after:starts_at', 'after:now'],
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
        ]);
        $supplier = Supplier::query()->where('slug', $data['supplier'])->firstOr(fn () => throw ValidationException::withMessages(['supplier' => 'No business with that address.']));
        // Stored in UTC: Laravel writes a date's wall time as given, so an +08:00 offset must be converted first.
        $pick = $this->spotlight->create($supplier, EditorialPickKind::from($data['kind']),
            Carbon::parse($data['starts_at'])->utc(), Carbon::parse($data['ends_at'])->utc(), $request->user(), $data['reason']);

        return response()->json(['data' => self::present($pick->load('supplier'))], 201);
    }

    public function end(Request $request, EditorialPick $pick): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']]);

        return response()->json(['data' => self::present($this->spotlight->end($pick, $request->user(), $data['reason'])->load('supplier'))]);
    }

    /** @return array<string, mixed> */
    private static function present(EditorialPick $p): array
    {
        return [
            'id' => $p->ulid,
            'supplier' => ['name' => $p->supplier->name, 'slug' => $p->supplier->slug],
            'kind' => $p->kind->value,
            'label' => $p->kind->label(),
            'starts_at' => $p->starts_at->toIso8601String(),
            'ends_at' => $p->ends_at->toIso8601String(),
        ];
    }
}
