<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\UserStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreContentReportRequest;
use App\Models\User;
use App\Services\Moderation\ContentReportService;
use App\Support\VisitorAddress;
use Illuminate\Http\JsonResponse;

/** Public content report (WP-2.11). A repeat from the same reporter is accepted without a second row. */
class ContentReportController extends Controller
{
    public function store(StoreContentReportRequest $request, ContentReportService $reports): JsonResponse
    {
        $user = $request->user('sanctum');
        $reporter = $user instanceof User && $user->status === UserStatus::Active ? $user : null;
        $reports->submit($request->validated(), $reporter, hash_hmac('sha256', VisitorAddress::of($request), (string) config('app.key')));

        return response()->json(['data' => ['message' => 'Thanks — an admin will review this.']], 202);
    }
}
