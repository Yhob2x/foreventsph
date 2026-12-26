<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Support\ReplyToSupportRequest;
use App\Http\Requests\Api\Support\StoreSupportTicketRequest;
use App\Http\Resources\SupportMessageResource;
use App\Models\SupportAttachment;
use App\Models\SupportThread;
use App\Services\EventPlans\EventPlanDocumentService;
use App\Services\Support\SupportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The signed-in person's own support tickets (WP-9.18). Explicit allowlist: no priority, assigned admin, notes or history. */
class MySupportTicketController extends Controller
{
    public function __construct(private readonly SupportService $support) {}

    public function index(Request $request): JsonResponse
    {
        $page = SupportThread::query()->where('user_id', $request->user()->id)->withCount('unreadAnswers')
            ->orderByDesc('last_message_at')->orderByDesc('id')->paginate(20);

        return response()->json([
            'data' => $page->getCollection()->map($this->ticket(...))->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function store(StoreSupportTicketRequest $request): JsonResponse
    {
        $thread = $this->support->open($request->user(), $request->safe(['category', 'subject', 'body']), $request->file('files') ?? []);

        return response()->json(['data' => $this->ticket($thread->loadCount('unreadAnswers'))], 201);
    }

    /** The newest messages, or the page above `before`. Reading marks the answers read. */
    public function show(Request $request, SupportThread $ticket): JsonResponse
    {
        Gate::authorize('view', $ticket);
        $before = $request->validate(['before' => ['nullable', 'string', 'max:26']])['before'] ?? null;
        [$messages, $hasEarlier] = SupportService::page($ticket, false, $before);
        if ($before === null) {
            $this->support->readByPerson($ticket, $messages->last());
        }

        return response()->json(['data' => [
            ...$this->ticket($ticket->loadCount('unreadAnswers')),
            'messages' => SupportMessageResource::collection($messages),
            'has_earlier' => $hasEarlier,
        ]]);
    }

    public function reply(ReplyToSupportRequest $request, SupportThread $ticket): JsonResponse
    {
        $message = $this->support->send($ticket, $request->user(), $request->validated('body'), $request->file('files') ?? [], $request->boolean('reopen'));

        return response()->json(['data' => new SupportMessageResource($message->load('attachments'))], 201);
    }

    public function download(SupportThread $ticket, string $attachment): StreamedResponse
    {
        Gate::authorize('view', $ticket);
        // Through the public messages: a file of an internal note does not exist here.
        $file = SupportAttachment::query()->where('ulid', $attachment)->whereIn('support_message_id', $ticket->publicMessages()->select('id'))->firstOrFail();

        return self::file($file);
    }

    /** Always a download, never shown inside this site, and never kept by a shared cache. */
    public static function file(SupportAttachment $file): StreamedResponse
    {
        abort_unless(Storage::disk(EventPlanDocumentService::DISK)->exists($file->path), 404);

        return Storage::disk(EventPlanDocumentService::DISK)->download($file->path, $file->fileName(), [
            'Content-Type' => EventPlanDocumentService::TYPES[$file->extension],
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /** @return array<string, mixed> */
    private function ticket(SupportThread $thread): array
    {
        return [
            'id' => $thread->ulid,
            'number' => $thread->ticket_number,
            'category' => $thread->category->value,
            'subject' => $thread->subject,
            'status' => $thread->status->value,
            'unread' => $thread->unread_answers_count,
            'created_at' => $thread->created_at?->toIso8601String(),
            'last_message_at' => $thread->last_message_at?->toIso8601String(),
        ];
    }
}
