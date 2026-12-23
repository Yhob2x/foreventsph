<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Suppliers\SupplierTeamService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The invite link page (audit R13): what the invite is for, then accepting it while signed in. */
class SupplierInviteController extends Controller
{
    public function __construct(private readonly SupplierTeamService $team) {}

    /** Anyone holding the link sees the business and a masked email, so they pick the right Google account. */
    public function show(string $token): JsonResponse
    {
        $invite = $this->team->findByToken($token);
        if ($invite === null || $invite->supplier === null) {
            abort(404);
        }
        [$local, $domain] = explode('@', $invite->email, 2) + [1 => ''];

        return response()->json(['data' => [
            'business' => $invite->supplier->name,
            'role' => 'editor',
            'email_hint' => mb_substr($local, 0, 1).str_repeat('•', max(2, mb_strlen($local) - 1)).'@'.$domain,
            'usable' => $invite->isPending(),
            'expires_at' => $invite->expires_at->toIso8601String(),
        ]]);
    }

    public function accept(Request $request, string $token): JsonResponse
    {
        $supplier = $this->team->accept($token, $request->user());

        return response()->json(['data' => ['business' => ['id' => $supplier->ulid, 'slug' => $supplier->slug, 'name' => $supplier->name]]]);
    }
}
