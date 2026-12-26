<?php

namespace App\Http\Controllers\Api\Public;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SupportMessageResource;
use App\Services\Support\SupportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The help chat of a visitor without an account (WP-9.15). No id in the address: nobody can ask for another chat. A signed-in person has support tickets (WP-9.18). */
class HelpController extends Controller
{
    /** Reading marks the answers read. shortcut: the newest messages only (SupportService::PAGE); a visitor's chat is short. */
    public function show(Request $request, SupportService $support): JsonResponse
    {
        $thread = SupportService::visitorThread($request);
        if ($thread === null) {
            return response()->json(['data' => ['started' => false, 'messages' => []]]);
        }
        [$messages] = SupportService::page($thread, false);
        $support->readByPerson($thread, $messages->last());

        return response()->json(['data' => ['started' => true, 'messages' => SupportMessageResource::collection($messages)]]);
    }

    public function store(Request $request, SupportService $support): JsonResponse
    {
        if ($request->user('sanctum') !== null) {
            throw new ApiException(409, 'SUPPORT_USE_TICKET', 'You are signed in. Open a support ticket from your account, so you get the answer there.');
        }
        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
            'email' => [Rule::requiredIf(SupportService::visitorThread($request) === null), 'nullable', 'string', 'email:rfc,filter', 'max:255'],
        ], ['body.required' => 'Write a message first.', 'email.required' => 'Leave your email address, so we can answer you.']);

        return response()->json(['data' => new SupportMessageResource($support->sendAsVisitor($request, $data['body'], isset($data['email']) ? mb_strtolower($data['email']) : null))], 201);
    }
}
