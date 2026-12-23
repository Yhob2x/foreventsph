<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Enums\VerificationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SupplierMessageRequest;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\SupplierMessage;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

/** Admin email to suppliers (WP-2.7a): find a supplier, count recipients, send. */
class SupplierMessageController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function suppliers(Request $request): JsonResponse
    {
        $q = $request->validate(['q' => ['required', 'string', 'min:2', 'max:100']])['q'];
        $like = '%'.addcslashes($q, '%_\\').'%';

        return response()->json(['data' => Supplier::query()->where('name', 'like', $like)
            ->orderBy('name')->limit(10)->get(['ulid', 'slug', 'name'])
            ->map(fn (Supplier $s) => ['id' => $s->ulid, 'slug' => $s->slug, 'name' => $s->name])]);
    }

    public function count(SupplierMessageRequest $request): JsonResponse
    {
        [$recipients] = $this->recipients($request);

        return response()->json(['data' => ['recipients' => $recipients->count()]]);
    }

    public function store(SupplierMessageRequest $request): JsonResponse
    {
        [$recipients, $supplier] = $this->recipients($request);
        $users = $recipients->get();
        if ($users->isEmpty()) {
            throw ValidationException::withMessages(['audience' => 'No suppliers match this audience.']);
        }

        $data = $request->validated();
        Notification::send($users, new SupplierMessage($data['subject'], $data['body']));
        // Never the addresses or the body: the audit log is not a mail archive.
        $this->audit->record('suppliers.messaged', $request->user(), $supplier, changes: array_filter([
            'audience' => $data['audience'],
            'category' => $supplier ? null : ($data['category'] ?? null),
            'location' => $supplier ? null : ($data['location'] ?? null),
            'subject' => $data['subject'], 'recipients' => $users->count(),
        ], fn ($value) => $value !== null));

        return response()->json(['data' => ['recipients' => $users->count()]], 202);
    }

    /**
     * Active member users of non-deleted suppliers in the audience. whereHas yields each user once,
     * so a member of several matching suppliers gets one email.
     *
     * @return array{0: Builder<User>, 1: Supplier|null}
     */
    private function recipients(SupplierMessageRequest $request): array
    {
        $audience = $request->validated('audience');
        $supplier = $audience === 'supplier'
            ? Supplier::where('ulid', $request->validated('supplier'))->firstOrFail()
            : null;

        $query = User::query()->where('status', UserStatus::Active)
            ->whereHas('suppliers', function (Builder $q) use ($audience, $supplier, $request) {
                match ($audience) {
                    'verification_pending' => $q->whereIn('verification_status', [VerificationStatus::Pending, VerificationStatus::NeedsInfo]),
                    'verified' => $q->where('verification_status', VerificationStatus::Verified),
                    'draft' => $q->where('status', SupplierStatus::Draft),
                    'supplier' => $q->whereKey($supplier->id),
                    default => $q,
                };
                if ($audience !== 'supplier') {
                    $q->matchingDiscovery($request->safe()->only(['category', 'location']));
                }
            });

        return [$query, $supplier];
    }
}
