<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\PromoComposition;
use App\Enums\PromoEventType;
use App\Enums\PromoPurpose;
use App\Enums\PromoRatio;
use App\Enums\PromoTemplateStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\PromoImageRequest;
use App\Http\Requests\Admin\PromoPreviewRequest;
use App\Http\Requests\Admin\PromoTemplateRequest;
use App\Http\Resources\Promo\AdminPromoCollectionResource;
use App\Http\Resources\Promo\AdminPromoTemplateResource;
use App\Models\PromoCollection;
use App\Models\PromoTemplate;
use App\Models\SupplierCategory;
use App\Services\Promo\PromoContentBuilder;
use App\Services\Promo\PromoStudioService;
use App\Services\Promo\PromoTemplateAdminService;
use App\Support\LocalDate;
use App\Support\Promo\PromoLook;
use App\Support\ShareCards\CardFont;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Admin Template Manager of the Promo Studio (WP-2.15). Every change is audited. */
class PromoTemplateController extends Controller
{
    public function __construct(private readonly PromoTemplateAdminService $templates) {}

    /** Everything the forms and filters can choose from. */
    public function options(): JsonResponse
    {
        return response()->json(['data' => [
            'compositions' => array_map(fn (PromoComposition $item) => ['key' => $item->value, 'label' => $item->label(), 'fields' => $item->fields(), 'photos' => $item->photos()], PromoComposition::cases()),
            'purposes' => array_map(fn (PromoPurpose $item) => ['key' => $item->value, 'label' => $item->label()], PromoPurpose::cases()),
            'ratios' => array_map(fn (PromoRatio $item) => ['key' => $item->value, 'width' => $item->size()[0], 'height' => $item->size()[1]], PromoRatio::cases()),
            'formats' => ['png', 'jpg'],
            'fonts' => array_map(fn (CardFont $item) => ['key' => $item->value, 'label' => Str::headline($item->name)], CardFont::cases()),
            'colors' => PromoLook::COLORS,
            'limits' => [...PromoContentBuilder::LIMITS, 'details' => PromoContentBuilder::MAX_DETAILS, 'detail_length' => PromoContentBuilder::DETAIL_LENGTH],
            'categories' => SupplierCategory::query()->orderBy('sort_order')->orderBy('name')->get(['slug', 'name']),
            'collections' => AdminPromoCollectionResource::collection(PromoCollection::query()->withCount('templates')->orderBy('sort_order')->orderBy('name')->get()),
        ]]);
    }

    /** All templates with their recorded use in the period. Real counts only (BR-278). */
    public function index(Request $request): JsonResponse
    {
        $days = $request->validate(['days' => ['sometimes', Rule::in(['30', '90', 'all'])]])['days'] ?? '30';
        // Whole Manila days ending today, as in the KPI report.
        $since = $days === 'all' ? null : LocalDate::now()->startOfDay()->subDays((int) $days - 1)->utc();
        $usage = $this->templates->usage($since);
        $none = [...array_fill_keys(array_column(PromoEventType::cases(), 'value'), 0), 'businesses' => 0];
        // shortcut: the whole library in one answer, filtered in the browser; add paging past a few hundred templates.
        $templates = PromoTemplate::query()->with(['collection', 'categories'])->withCount('designs')->orderBy('sort_order')->orderBy('id')->get();

        return response()->json([
            'data' => $templates->map(fn (PromoTemplate $template) => [...(new AdminPromoTemplateResource($template))->resolve($request), 'usage' => $usage[$template->id] ?? $none]),
            'meta' => ['days' => $days],
        ]);
    }

    public function store(PromoTemplateRequest $request): JsonResponse
    {
        return $this->answer($this->templates->create($request->user(), $request->settings(), $request->categoryIds() ?? []), 201);
    }

    public function update(PromoTemplateRequest $request, PromoTemplate $template): JsonResponse
    {
        return $this->answer($this->templates->update($request->user(), $template, $request->settings(), $request->categoryIds()));
    }

    public function publish(Request $request, PromoTemplate $template): JsonResponse
    {
        return $this->answer($this->templates->setStatus($request->user(), $template, PromoTemplateStatus::Published));
    }

    /** Leaves the library; designs suppliers already saved keep working. */
    public function unpublish(Request $request, PromoTemplate $template): JsonResponse
    {
        return $this->answer($this->templates->setStatus($request->user(), $template, PromoTemplateStatus::Draft));
    }

    public function duplicate(Request $request, PromoTemplate $template): JsonResponse
    {
        return $this->answer($this->templates->duplicate($request->user(), $template), 201);
    }

    /** Library picture or artwork (route default `file`). */
    public function upload(PromoImageRequest $request, PromoTemplate $template, string $file): JsonResponse
    {
        return $this->answer($this->templates->upload($request->user(), $template, $request->file('image'), $file));
    }

    public function removeFile(Request $request, PromoTemplate $template, string $file): JsonResponse
    {
        return $this->answer($this->templates->removeFile($request->user(), $template, $file));
    }

    public function artwork(PromoTemplate $template): Response
    {
        $bytes = $template->artwork_path === null ? null : Storage::disk('local')->get($template->artwork_path);
        abort_if($bytes === null, 404);

        return $this->jpeg($bytes);
    }

    /** Settings that are not saved yet, drawn with placeholder content. */
    public function preview(PromoPreviewRequest $request, PromoStudioService $studio): Response
    {
        return $this->jpeg($studio->drawSample($request->unsavedTemplate(), PromoRatio::from($request->validated('ratio'))));
    }

    private function jpeg(string $bytes): Response
    {
        return response($bytes, 200, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, no-store']);
    }

    private function answer(PromoTemplate $template, int $status = 200): JsonResponse
    {
        return (new AdminPromoTemplateResource($template->load(['collection', 'categories'])->loadCount('designs')))->response()->setStatusCode($status);
    }
}
