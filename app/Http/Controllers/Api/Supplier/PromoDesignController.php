<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\PromoEventType;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Promo\PromoContentRequest;
use App\Http\Resources\Promo\PromoDesignResource;
use App\Models\PromoDesign;
use App\Models\Supplier;
use App\Services\Promo\PromoStudioService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * Saved designs of one business (WP-2.15). When premium access ends nothing is deleted: a premium design can
 * still be seen (watermarked) and deleted, and works again once access returns.
 */
class PromoDesignController extends Controller
{
    public function __construct(private readonly PromoStudioService $studio) {}

    public function index(Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $designs = $supplier->promoDesigns()->with(['template.categories', 'template.collection'])->latest('updated_at')->latest('id')->get()
            ->each(fn (PromoDesign $design) => $design->setRelation('supplier', $supplier));

        return response()->json(['data' => PromoDesignResource::collection($designs)]);
    }

    public function store(PromoContentRequest $request, Supplier $supplier): JsonResponse
    {
        $template = $this->studio->liveTemplate((string) $request->validate(['template' => ['required', 'string', 'max:26']])['template']);
        $this->studio->assertUsable($supplier, $template);
        [$ratio, $content] = [$request->ratio($template), $request->content($supplier, $template)];

        $design = DB::transaction(function () use ($request, $supplier, $template, $ratio, $content) {
            Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($supplier->promoDesigns()->count() >= PromoStudioService::MAX_DESIGNS) {
                throw new ApiException(409, 'DESIGN_LIMIT_REACHED', 'You have '.PromoStudioService::MAX_DESIGNS.' saved designs. Delete one you no longer need, then save again.');
            }
            $design = new PromoDesign(['name' => $request->validated('name') ?? $template->name, 'ratio' => $ratio, 'content' => $content]);
            $design->supplier()->associate($supplier);
            $design->template()->associate($template);
            $design->save();
            $this->studio->record($template, $supplier, PromoEventType::Create);

            return $design;
        });

        return response()->json(['data' => new PromoDesignResource($design)], 201);
    }

    public function show(Supplier $supplier, string $design): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return response()->json(['data' => new PromoDesignResource($this->find($supplier, $design))]);
    }

    public function update(PromoContentRequest $request, Supplier $supplier, string $design): JsonResponse
    {
        $item = $this->find($supplier, $design);
        $this->studio->assertUsable($supplier, $item->template);
        $item->update([
            'name' => $request->validated('name') ?? $item->name,
            'ratio' => $request->ratio($item->template),
            'content' => $request->content($supplier, $item->template),
        ]);

        return response()->json(['data' => new PromoDesignResource($item)]);
    }

    public function destroy(Supplier $supplier, string $design): Response
    {
        Gate::authorize('update', $supplier);
        $this->find($supplier, $design)->delete();

        return response()->noContent();
    }

    public function preview(Supplier $supplier, string $design): Response
    {
        Gate::authorize('view', $supplier);
        $item = $this->find($supplier, $design);

        return PromoTemplateController::image($this->studio->preview($supplier, $item->template, $item->ratio, $item->content), 'jpg');
    }

    public function export(Request $request, Supplier $supplier, string $design): Response
    {
        Gate::authorize('update', $supplier);
        $item = $this->find($supplier, $design);
        $format = $request->validate(['format' => ['required', Rule::in($item->template->formats)]])['format'];

        return PromoTemplateController::image($this->studio->export($item, $format), $format);
    }

    private function find(Supplier $supplier, string $ulid): PromoDesign
    {
        return $supplier->promoDesigns()->where('ulid', $ulid)->with(['template.categories', 'template.collection'])->firstOrFail()->setRelation('supplier', $supplier);
    }
}
