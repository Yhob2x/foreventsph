<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\SupportThreadStatus;
use App\Http\Controllers\Api\Public\HelpController;
use App\Http\Controllers\Controller;
use App\Http\Resources\SupportMessageResource;
use App\Models\Supplier;
use App\Models\SupportThread;
use App\Services\Support\SupportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The admins' side of the help chat (WP-9.15). The messages are written to the admins, so reading them is not audited. */
class SupportController extends Controller
{
    public function __construct(private readonly SupportService $support) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::enum(SupportThreadStatus::class)],
            'q' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $status = $filters['status'] ?? SupportThreadStatus::Waiting->value;
        // Whoever waits longest comes first.
        $direction = $status === SupportThreadStatus::Waiting->value ? 'asc' : 'desc';
        $page = SupportThread::query()->where('status', $status)
            ->when($filters['q'] ?? null, function ($query, string $q) {
                $like = '%'.addcslashes($q, '%_\\').'%';
                $query->where(fn ($query) => $query->where('visitor_email', 'like', $like)
                    ->orWhereHas('user', fn ($user) => $user->where('name', 'like', $like)->orWhere('email', 'like', $like)));
            })
            ->with(['user.suppliers', 'latestMessage'])
            ->orderBy('last_message_at', $direction)->orderBy('id', $direction)->paginate(20);

        return response()->json([
            'data' => $page->getCollection()->map(fn (SupportThread $thread) => [
                'id' => $thread->ulid,
                'status' => $thread->status->value,
                'name' => $thread->user?->name,
                'email' => $thread->user === null ? $thread->visitor_email : $thread->user->email,
                'businesses' => $thread->user?->suppliers->map(fn (Supplier $supplier) => ['id' => $supplier->ulid, 'name' => $supplier->name])->values()->all() ?? [],
                'last_message' => new SupportMessageResource($thread->latestMessage),
            ])->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function messages(SupportThread $thread): JsonResponse
    {
        return response()->json(['data' => SupportMessageResource::collection(HelpController::messages($thread))]);
    }

    public function reply(Request $request, SupportThread $thread): JsonResponse
    {
        $data = $request->validate(['body' => ['required', 'string', 'max:2000']], ['body.required' => 'Write a message first.']);

        return response()->json(['data' => new SupportMessageResource($this->support->reply($thread, $request->user(), $data['body']))], 201);
    }

    public function close(Request $request, SupportThread $thread): JsonResponse
    {
        $data = $request->validate(['seen' => ['required', 'string', 'max:26']]);
        $this->support->close($thread, $request->user(), $data['seen']);

        return response()->json(null, 204);
    }
}
