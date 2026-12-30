<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\MediaCollection;
use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Models\SupplierPackage;
use App\Models\SupplierService;
use App\Services\Suppliers\PortfolioService;
use App\Services\Suppliers\SupplierOfferingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Takes one package, service, logo or cover offline with a reason, without stopping the whole business (WP-9.33). */
class OfferingModerationController extends Controller
{
    public function __construct(private readonly SupplierOfferingService $offerings) {}

    public function removePackage(Request $request, SupplierPackage $package): JsonResponse
    {
        return $this->change($request, $package, true);
    }

    public function restorePackage(Request $request, SupplierPackage $package): JsonResponse
    {
        return $this->change($request, $package, false);
    }

    public function removeService(Request $request, SupplierService $service): JsonResponse
    {
        return $this->change($request, $service, true);
    }

    public function restoreService(Request $request, SupplierService $service): JsonResponse
    {
        return $this->change($request, $service, false);
    }

    public function removeImage(Request $request, Supplier $supplier, string $image, PortfolioService $portfolio): JsonResponse
    {
        abort_unless(in_array($image, [MediaCollection::Logo->value, MediaCollection::Cover->value], true), 404);
        $portfolio->removeBusinessImage($supplier, $request->user(), MediaCollection::from($image), $this->reason($request));

        return response()->json(null, 204);
    }

    private function change(Request $request, SupplierPackage|SupplierService $item, bool $removed): JsonResponse
    {
        $item = $this->offerings->setRemoved($item, $request->user(), $removed, $this->reason($request));

        return response()->json(['data' => ['id' => $item->ulid, 'removed' => $item->removed_at !== null]]);
    }

    private function reason(Request $request): string
    {
        return trim($request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']])['reason']);
    }
}
