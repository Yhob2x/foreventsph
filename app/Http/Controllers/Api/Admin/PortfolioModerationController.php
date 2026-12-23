<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\PortfolioItem;
use App\Services\Moderation\PortfolioModerationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Removes and restores one portfolio item with a reason (M33), with or without a report. */
class PortfolioModerationController extends Controller
{
    public function __construct(private readonly PortfolioModerationService $moderation) {}

    public function remove(Request $request, PortfolioItem $item): JsonResponse
    {
        return $this->state($this->moderation->remove($item, $request->user(), $this->reason($request)));
    }

    public function restore(Request $request, PortfolioItem $item): JsonResponse
    {
        return $this->state($this->moderation->restore($item, $request->user(), $this->reason($request)));
    }

    private function reason(Request $request): string
    {
        return trim($request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000']])['reason']);
    }

    private function state(PortfolioItem $item): JsonResponse
    {
        return response()->json(['data' => ['id' => $item->ulid, 'moderation_status' => $item->moderation_status->value]]);
    }
}
