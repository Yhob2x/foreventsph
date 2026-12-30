<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\ModerationAction;
use App\Services\Moderation\ModerationActionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Requests to review a decision (O-05, BR-317), longest waiting first. Granting one is undoing the decision on its
 * own page (reinstate, restore, publish), which also closes the request; here an admin can only keep the decision.
 */
class ReviewRequestController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate(['page' => ['nullable', 'integer', 'min:1']]);
        $page = ModerationAction::query()->inForce()->whereNotNull('appealed_at')->whereNull('answered_at')
            ->when(! $request->user()->can('users.manage'), fn ($query) => $query->whereNull('user_id'))
            ->with(['supplier', 'user', 'portfolioItem', 'package', 'service', 'createdBy'])
            ->orderBy('appealed_at')->orderBy('id')->paginate(20);

        return response()->json([
            'data' => $page->getCollection()->map(fn (ModerationAction $action) => [
                'id' => $action->ulid,
                'type' => $action->type->value,
                'about' => ModerationActionService::about($action),
                'photo_id' => $action->portfolioItem?->ulid,
                'reason' => $action->reason,
                'decided_at' => $action->created_at?->toIso8601String(),
                'decided_by' => $action->createdBy?->name,
                'message' => $action->appeal,
                'sent_at' => $action->appealed_at?->toIso8601String(),
                'supplier' => $action->supplier === null ? null : ['id' => $action->supplier->ulid, 'name' => $action->supplier->name],
                'user' => $action->user === null ? null : ['id' => $action->user->ulid, 'name' => $action->user->name],
            ])->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    public function refuse(Request $request, ModerationAction $action, ModerationActionService $decisions): JsonResponse
    {
        abort_if($action->user_id !== null && ! $request->user()->can('users.manage'), 403);
        $data = $request->validate(['answer' => ['required', 'string', 'min:5', 'max:2000']]);
        $decisions->refuse($action, $request->user(), trim($data['answer']));

        return response()->json(null, 204);
    }
}
