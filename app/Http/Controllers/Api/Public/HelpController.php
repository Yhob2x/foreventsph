<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\SupportMessageResource;
use App\Models\SupportThread;
use App\Services\Support\SupportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The help chat of the person who asks (WP-9.15), signed in or not. No id in the address: nobody can ask for another chat. */
class HelpController extends Controller
{
    /** shortcut: the newest 100 messages, page them when a real chat gets longer. */
    public const SHOWN = 100;

    /** Reading marks the answers read. */
    public function show(Request $request): JsonResponse
    {
        $thread = SupportService::threadOf($request);
        if ($thread === null) {
            return response()->json(['data' => ['started' => false, 'messages' => []]]);
        }
        $messages = self::messages($thread);
        $thread->messages()->where('id', '<=', $messages->max('id') ?? 0)->where('from_admin', true)->whereNull('read_at')->update(['read_at' => now()]);

        return response()->json(['data' => ['started' => true, 'messages' => SupportMessageResource::collection($messages)]]);
    }

    public function store(Request $request, SupportService $support): JsonResponse
    {
        $needsEmail = $request->user('sanctum') === null && SupportService::threadOf($request) === null;
        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
            'email' => [Rule::requiredIf($needsEmail), 'nullable', 'string', 'email:rfc,filter', 'max:255'],
        ], ['body.required' => 'Write a message first.', 'email.required' => 'Leave your email address, so we can answer you.']);

        return response()->json(['data' => new SupportMessageResource($support->send($request, $data['body'], isset($data['email']) ? mb_strtolower($data['email']) : null))], 201);
    }

    /** Oldest first. */
    public static function messages(SupportThread $thread)
    {
        return $thread->messages()->latest('id')->limit(self::SHOWN)->get()->reverse()->values();
    }
}
