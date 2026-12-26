<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\SupportPriority;
use App\Enums\SupportThreadStatus;
use App\Http\Controllers\Api\MySupportTicketController;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Support\AnswerSupportRequest;
use App\Http\Requests\Api\Support\ListSupportTicketsRequest;
use App\Http\Requests\Api\Support\SupportMessageRequest;
use App\Http\Requests\Api\Support\UpdateSupportTicketRequest;
use App\Http\Resources\SupportMessageResource;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\SupportAttachment;
use App\Models\SupportMessage;
use App\Models\SupportThread;
use App\Models\User;
use App\Services\Support\SupportService;
use App\Support\Audit\AuditLogger;
use App\Support\Database\MySqlSchema;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The admins' support inbox (WP-9.15, WP-9.18). Every route needs `support.manage`. Reading is not audited: the messages are written to the admins. */
class SupportController extends Controller
{
    /** shortcut: the newest 100 entries of a ticket's history, page them when a real ticket gets longer. */
    private const HISTORY = 100;

    public function __construct(private readonly SupportService $support) {}

    public function index(ListSupportTicketsRequest $request): JsonResponse
    {
        $filters = $request->validated();
        $status = $filters['status'] ?? 'needs_answer';
        $sort = $filters['sort'] ?? null;
        $direction = $filters['direction'] ?? 'desc';
        $page = SupportThread::query()
            ->when($status === 'needs_answer', fn (Builder $q) => $q->needsAnswer())
            ->when($status === 'unassigned', fn (Builder $q) => self::unassigned($q))
            ->when(! in_array($status, ListSupportTicketsRequest::VIEWS, true), fn (Builder $q) => $q->where('status', $status))
            ->when($filters['category'] ?? null, fn (Builder $q, string $category) => $q->where('category', $category))
            ->when($filters['priority'] ?? null, fn (Builder $q, string $priority) => $q->where('priority', $priority))
            // Days on the Manila calendar.
            ->when($filters['from'] ?? null, fn (Builder $q, string $day) => $q->where('created_at', '>=', Carbon::parse($day, LocalDate::TIMEZONE)->utc()))
            ->when($filters['to'] ?? null, fn (Builder $q, string $day) => $q->where('created_at', '<', Carbon::parse($day, LocalDate::TIMEZONE)->addDay()->utc()))
            ->when(trim($filters['q'] ?? ''), function (Builder $query, string $text): void {
                // "!" is the escape character, so % and _ in a search are plain text on MySQL and SQLite alike.
                $like = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $text).'%';
                $query->where(function (Builder $q) use ($like): void {
                    foreach (['ticket_number', 'subject', 'visitor_email'] as $column) {
                        $q->orWhereRaw("{$column} like ? escape '!'", [$like]);
                    }
                    $q->orWhereHas('user', fn (Builder $user) => $user->where(fn (Builder $u) => $u->whereRaw("name like ? escape '!'", [$like])->orWhereRaw("email like ? escape '!'", [$like])));
                });
            })
            ->with(['user.roles:id,name', 'assignee:id,name'])->withCount('unreadQuestions')
            ->when($sort === 'priority', fn (Builder $q) => $q->orderByRaw("case priority when 'urgent' then 4 when 'high' then 3 when 'normal' then 2 else 1 end ".($direction === 'asc' ? 'asc' : 'desc')))
            ->when($sort !== null && $sort !== 'priority', fn (Builder $q) => $q->orderBy(ListSupportTicketsRequest::SORTS[$sort], $direction))
            // Whoever waits longest comes first; other lists show the latest first.
            ->orderBy('last_message_at', $status === 'needs_answer' ? 'asc' : 'desc')->orderByDesc('id')->paginate(20);

        return response()->json([
            'data' => $page->getCollection()->map($this->summary(...))->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function stats(): JsonResponse
    {
        $counts = SupportThread::query()->toBase()->selectRaw('status, count(*) as total')->groupBy('status')->pluck('total', 'status');
        $seconds = fn (string $column) => MySqlSchema::isMySql()
            ? "avg(timestampdiff(second, created_at, {$column}))" : "avg((julianday({$column}) - julianday(created_at)) * 86400)";
        $average = SupportThread::query()->toBase()->selectRaw("{$seconds('first_response_at')} as answered, {$seconds('resolved_at')} as resolved")->first();

        return response()->json(['data' => [
            'total' => (int) $counts->sum(),
            'by_status' => collect(SupportThreadStatus::cases())->mapWithKeys(fn (SupportThreadStatus $status) => [$status->value => (int) ($counts[$status->value] ?? 0)]),
            'unassigned' => self::unassigned(SupportThread::query())->count(),
            // Null while there is nothing to average.
            'average_first_response_seconds' => $average->answered === null ? null : (int) round((float) $average->answered),
            'average_resolution_seconds' => $average->resolved === null ? null : (int) round((float) $average->resolved),
        ]]);
    }

    /** The newest messages, or the page above `before`. Opening a new ticket makes it Open. */
    public function show(Request $request, SupportThread $thread): JsonResponse
    {
        $before = $request->validate(['before' => ['nullable', 'string', 'max:26']])['before'] ?? null;
        if ($before === null) {
            $this->support->openedByAdmin($thread, $request->user());
        }
        [$messages, $hasEarlier] = SupportService::page($thread, true, $before);
        $thread->load(['user.roles:id,name', 'user.suppliers', 'assignee:id,ulid,name'])->loadCount('unreadQuestions');
        $user = $thread->user;

        return response()->json(['data' => [
            ...$this->summary($thread),
            'next_statuses' => array_column($thread->status->next(), 'value'),
            'first_response_at' => $thread->first_response_at?->toIso8601String(),
            'resolved_at' => $thread->resolved_at?->toIso8601String(),
            'closed_at' => $thread->closed_at?->toIso8601String(),
            'assigned_admin_id' => $thread->assignee?->ulid,
            'assignees' => SupportService::staff()->orderBy('name')->get(['id', 'ulid', 'name'])->map(fn (User $admin) => ['id' => $admin->ulid, 'name' => $admin->name])->all(),
            'person' => [
                'id' => $user?->ulid,
                'name' => $user?->name,
                'email' => $user === null ? $thread->visitor_email : $user->email,
                'status' => $user?->status->value,
                'joined_at' => $user?->created_at?->toIso8601String(),
                'tickets' => $user === null ? 1 : SupportThread::query()->where('user_id', $user->id)->count(),
                'businesses' => $user?->suppliers->map(fn (Supplier $supplier) => ['id' => $supplier->ulid, 'name' => $supplier->name, 'status' => $supplier->status->value])->values()->all() ?? [],
            ],
            'messages' => $messages->map($this->message(...))->all(),
            'has_earlier' => $hasEarlier,
            'history' => AuditLog::query()->with('actor:id,name')->where('auditable_type', $thread->getMorphClass())->where('auditable_id', $thread->id)
                ->latest('id')->limit(self::HISTORY)->get()
                ->map(fn (AuditLog $log) => [
                    'action' => $log->action, 'actor' => $log->actor?->name,
                    'from' => $log->changes['from'] ?? null, 'to' => $log->changes['to'] ?? null, 'created_at' => $log->created_at?->toIso8601String(),
                ])->all(),
        ]]);
    }

    public function reply(AnswerSupportRequest $request, SupportThread $thread): JsonResponse
    {
        $then = SupportThreadStatus::from($request->validated('status') ?? SupportThreadStatus::WaitingForCustomer->value);
        $message = $this->support->reply($thread, $request->user(), $request->validated('body'), $request->file('files') ?? [], $then);

        return response()->json(['data' => $this->message($message->load(['attachments', 'sender:id,name']))], 201);
    }

    public function note(SupportMessageRequest $request, SupportThread $thread): JsonResponse
    {
        $message = $this->support->note($thread, $request->user(), $request->validated('body'), $request->file('files') ?? []);

        return response()->json(['data' => $this->message($message->load(['attachments', 'sender:id,name']))], 201);
    }

    public function update(UpdateSupportTicketRequest $request, SupportThread $thread): Response
    {
        $data = $request->validated();
        match (true) {
            isset($data['status']) => $this->support->changeStatus($thread, $request->user(), SupportThreadStatus::from($data['status']), $data['seen'] ?? null),
            isset($data['priority']) => $this->support->changePriority($thread, $request->user(), SupportPriority::from($data['priority'])),
            default => $this->support->assign($thread, $request->user(), $data['assigned_admin'] ?? null),
        };

        return response()->noContent();
    }

    public function download(Request $request, AuditLogger $audit, SupportThread $thread, string $attachment): StreamedResponse
    {
        $file = SupportAttachment::query()->where('ulid', $attachment)->whereIn('support_message_id', $thread->messages()->select('id'))->firstOrFail();
        $audit->record('support.file_downloaded', $request->user(), $thread);

        return MySupportTicketController::file($file);
    }

    /** Still to do and nobody's. @param Builder<SupportThread> $query @return Builder<SupportThread> */
    private static function unassigned(Builder $query): Builder
    {
        return $query->whereNull('assigned_admin_id')->whereNotIn('status', [SupportThreadStatus::Resolved, SupportThreadStatus::Closed]);
    }

    /** @return array<string, mixed> */
    private function summary(SupportThread $thread): array
    {
        $roles = $thread->user?->roles->pluck('name');

        return [
            'id' => $thread->ulid,
            'number' => $thread->ticket_number,
            'name' => $thread->user === null ? $thread->visitor_email : $thread->user->name,
            'user_type' => match (true) {
                $roles === null => 'visitor',
                $roles->intersect(['admin', 'super_admin'])->isNotEmpty() => 'admin',
                $roles->contains('supplier') => 'supplier',
                default => 'customer',
            },
            'category' => $thread->category->value,
            'subject' => $thread->subject,
            'priority' => $thread->priority->value,
            'status' => $thread->status->value,
            'assigned_admin' => $thread->assignee?->name,
            'unread' => $thread->unread_questions_count,
            'created_at' => $thread->created_at?->toIso8601String(),
            'updated_at' => $thread->updated_at?->toIso8601String(),
        ];
    }

    /** With the admin's name and internal notes, which the person never gets. @return array<string, mixed> */
    private function message(SupportMessage $message): array
    {
        return [...SupportMessageResource::fields($message), 'is_internal_note' => (bool) ($message->getAttributes()['is_internal_note'] ?? false), 'sender' => $message->sender?->name];
    }
}
