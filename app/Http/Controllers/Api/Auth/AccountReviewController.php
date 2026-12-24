<?php

namespace App\Http\Controllers\Api\Auth;

use App\Enums\ModerationActionType;
use App\Http\Controllers\Controller;
use App\Models\ModerationAction;
use App\Services\Moderation\ModerationActionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** A suspended person asks for a review of the suspension, with the signed link from their sign-in attempt (BR-317). */
class AccountReviewController extends Controller
{
    public function __invoke(Request $request, ModerationAction $action, ModerationActionService $decisions): JsonResponse
    {
        abort_if($action->type !== ModerationActionType::AccountSuspended || $action->user === null, 404);
        $data = $request->validate(['message' => ['required', 'string', 'min:10', 'max:2000']]);
        $decisions->appeal($action, $action->user, trim($data['message']));

        return response()->json(['data' => ModerationActionService::present($action->refresh())]);
    }
}
