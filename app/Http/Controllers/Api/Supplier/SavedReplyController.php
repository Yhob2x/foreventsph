<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\SavedReply;
use App\Models\Supplier;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Saved replies (WP-4.8), shared by everyone who can edit the business. After the plan ends they can be read and deleted. */
class SavedReplyController extends Controller
{
    public const FEATURE = 'replies.saved';

    public const MAX_REPLIES = 30;

    public function __construct(private readonly EntitlementService $entitlements) {}

    public function index(Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return response()->json([
            'data' => $supplier->savedReplies()->orderBy('title')->orderBy('id')->get()->map(self::row(...)),
            'meta' => ['can_use' => $this->entitlements->allows($supplier, self::FEATURE), 'max' => self::MAX_REPLIES],
        ]);
    }

    public function store(Request $request, Supplier $supplier): JsonResponse
    {
        $data = $this->data($request, $supplier);
        $reply = DB::transaction(function () use ($supplier, $data) {
            Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($supplier->savedReplies()->count() >= self::MAX_REPLIES) {
                throw new ApiException(409, 'REPLY_LIMIT_REACHED', 'You have '.self::MAX_REPLIES.' saved replies. Delete one you no longer need, then add another.');
            }

            return $supplier->savedReplies()->create($data);
        });

        return response()->json(['data' => self::row($reply)], 201);
    }

    public function update(Request $request, Supplier $supplier, string $reply): JsonResponse
    {
        $data = $this->data($request, $supplier);
        $item = $this->find($supplier, $reply);
        $item->update($data);

        return response()->json(['data' => self::row($item)]);
    }

    public function destroy(Supplier $supplier, string $reply): Response
    {
        Gate::authorize('update', $supplier);
        $this->find($supplier, $reply)->delete();

        return response()->noContent();
    }

    /** @return array{title: string, body: string} */
    private function data(Request $request, Supplier $supplier): array
    {
        Gate::authorize('update', $supplier);
        if (! $this->entitlements->allows($supplier, self::FEATURE)) {
            throw ApiException::premiumRequired('Saved replies come with a paid plan. You can still read, copy and delete the ones you have.');
        }

        return $request->validate(['title' => ['required', 'string', 'max:80'], 'body' => ['required', 'string', 'max:1000']]);
    }

    private function find(Supplier $supplier, string $ulid): SavedReply
    {
        return $supplier->savedReplies()->where('ulid', $ulid)->firstOrFail();
    }

    /** @return array{id: string, title: string, body: string} */
    private static function row(SavedReply $reply): array
    {
        return ['id' => $reply->ulid, 'title' => $reply->title, 'body' => $reply->body];
    }
}
