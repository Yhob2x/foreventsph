<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\CategoryAttributeScope;
use App\Enums\CategoryAttributeValueType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AttributeOptionRequest;
use App\Http\Requests\Admin\CategoryAttributeRequest;
use App\Models\CategoryAttribute;
use App\Models\CategoryAttributeOption;
use App\Models\SupplierCategory;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Admin category details (WP-2.12, §5.1): definitions and their choices. Nothing is hard-deleted:
 * admins deactivate a detail or a choice, so supplier values and shared filter links stay valid.
 * Every change is audited with ids and field names.
 */
class CategoryAttributeController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(SupplierCategory $category): JsonResponse
    {
        $attributes = $category->categoryAttributes()->with(['options' => fn ($q) => $q->withCount(['values', 'albums'])])->withCount(['values', 'albums'])->get();

        return response()->json(['data' => $attributes->map(fn ($a) => $this->attribute($a))->values()]);
    }

    public function store(CategoryAttributeRequest $request, SupplierCategory $category): JsonResponse
    {
        $data = $request->validated();
        $data['key'] ??= $this->uniqueKey($category->categoryAttributes()->pluck('key')->all(), $data['label']);
        $data['scope'] ??= CategoryAttributeScope::Supplier->value;

        $attribute = DB::transaction(function () use ($request, $category, $data) {
            SupplierCategory::query()->whereKey($category->id)->lockForUpdate()->first();
            $this->assertFilterable($category, CategoryAttributeScope::from($data['scope']), CategoryAttributeValueType::from($data['value_type']), (bool) ($data['is_filterable'] ?? false), $data['is_active'] ?? true);
            $attribute = $category->categoryAttributes()->create($data)->refresh();
            $this->audit->record('taxonomy.attribute.created', $request->user(), $attribute, changes: [
                'category_id' => $category->id, 'fields' => array_keys($data),
            ]);

            return $attribute;
        });

        return response()->json(['data' => $this->attribute($attribute->load('options')->loadCount(['values', 'albums']))], 201);
    }

    public function update(CategoryAttributeRequest $request, SupplierCategory $category, CategoryAttribute $categoryAttribute): JsonResponse
    {
        DB::transaction(function () use ($request, $category, $categoryAttribute) {
            SupplierCategory::query()->whereKey($category->id)->lockForUpdate()->first();
            $categoryAttribute->fill($request->validated());
            $this->assertFilterable($category, $categoryAttribute->scope, $categoryAttribute->value_type, $categoryAttribute->is_filterable, $categoryAttribute->is_active, $categoryAttribute->id);
            $this->save($request, $categoryAttribute, 'taxonomy.attribute.updated');
        });

        return response()->json(['data' => $this->attribute($categoryAttribute->load(['options' => fn ($q) => $q->withCount(['values', 'albums'])])->loadCount(['values', 'albums']))]);
    }

    public function storeOption(AttributeOptionRequest $request, SupplierCategory $category, CategoryAttribute $categoryAttribute): JsonResponse
    {
        if (! $categoryAttribute->value_type->hasOptions()) {
            throw ValidationException::withMessages(['label' => 'Only single-choice and multiple-choice details have choices.']);
        }
        $data = $request->validated();
        $data['key'] ??= $this->uniqueKey($categoryAttribute->options()->pluck('key')->all(), $data['label']);
        $data['sort_order'] ??= ((int) $categoryAttribute->options()->max('sort_order')) + 10;

        $option = DB::transaction(function () use ($request, $categoryAttribute, $data) {
            $option = $categoryAttribute->options()->create($data)->refresh();
            $this->audit->record('taxonomy.attribute_option.created', $request->user(), $option, changes: [
                'attribute_id' => $categoryAttribute->id, 'fields' => array_keys($data),
            ]);

            return $option;
        });

        return response()->json(['data' => $this->option($option->loadCount(['values', 'albums']))], 201);
    }

    public function updateOption(AttributeOptionRequest $request, SupplierCategory $category, CategoryAttribute $categoryAttribute, CategoryAttributeOption $option): JsonResponse
    {
        DB::transaction(function () use ($request, $option) {
            $option->fill($request->validated());
            $this->save($request, $option, 'taxonomy.attribute_option.updated');
        });

        return response()->json(['data' => $this->option($option->loadCount(['values', 'albums']))]);
    }

    private function save($request, Model $model, string $action): void
    {
        $changed = array_keys($model->getDirty());
        $model->save();
        if ($changed !== []) {
            $this->audit->record($action, $request->user(), $model, changes: ['fields' => $changed]);
        }
    }

    /** Filters stay short and indexable (§6): up to 3 active filterable details (business and album together), never a number, never a spec. */
    private function assertFilterable(SupplierCategory $category, CategoryAttributeScope $scope, CategoryAttributeValueType $type, bool $filterable, bool $active, ?int $exceptId = null): void
    {
        if (! $filterable) {
            return;
        }
        if (! $scope->allowsFilters()) {
            throw ValidationException::withMessages(['is_filterable' => 'Service and package details are shown only, never filters.']);
        }
        if ($type === CategoryAttributeValueType::Integer) {
            throw ValidationException::withMessages(['is_filterable' => 'Number details cannot be filters.']);
        }
        $others = $category->categoryAttributes()->where('is_filterable', true)->where('is_active', true)
            ->when($exceptId, fn ($q) => $q->whereKeyNot($exceptId))->count();
        if ($active && $others >= CategoryAttribute::MAX_FILTERABLE) {
            throw ValidationException::withMessages(['is_filterable' => 'A category can have up to '.CategoryAttribute::MAX_FILTERABLE.' filters. Turn one off first.']);
        }
    }

    /** @param list<string> $taken */
    private function uniqueKey(array $taken, string $label): string
    {
        $base = Str::limit(Str::slug($label), 56, '') ?: 'detail';
        $key = $base;
        for ($i = 2; in_array($key, $taken, true); $i++) {
            $key = "{$base}-{$i}";
        }

        return $key;
    }

    /** @return array<string, mixed> */
    private function attribute(CategoryAttribute $attribute): array
    {
        return [
            'id' => $attribute->id,
            'key' => $attribute->key,
            'label' => $attribute->label,
            'scope' => $attribute->scope->value,
            'value_type' => $attribute->value_type->value,
            'unit' => $attribute->unit,
            'is_filterable' => $attribute->is_filterable,
            'is_active' => $attribute->is_active,
            'sort_order' => $attribute->sort_order,
            'used_count' => (int) ($attribute->values_count ?? 0) + (int) ($attribute->albums_count ?? 0),
            'options' => $attribute->options->map(fn ($o) => $this->option($o))->values(),
        ];
    }

    /** @return array<string, mixed> */
    private function option(CategoryAttributeOption $option): array
    {
        return [
            'id' => $option->id,
            'key' => $option->key,
            'label' => $option->label,
            'is_active' => $option->is_active,
            'sort_order' => $option->sort_order,
            'used_count' => (int) ($option->values_count ?? 0) + (int) ($option->albums_count ?? 0),
        ];
    }
}
