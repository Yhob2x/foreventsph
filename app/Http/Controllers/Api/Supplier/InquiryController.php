<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\InquiryMessageSender;
use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInquiryMessageRequest;
use App\Http\Resources\Supplier\SupplierInquiryResource;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Inquiries\InquiryMessageService;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class InquiryController extends Controller
{
    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        $data = $request->validate([
            'status' => ['sometimes', Rule::enum(InquiryStatus::class)],
            'inquiry' => ['sometimes', 'string', 'max:26'],
            'filtered' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        $query = $this->visibleInquiries($supplier, (bool) ($data['filtered'] ?? false))->latest();

        if (isset($data['status'])) {
            $query->where('status', $data['status']);
        }

        if (isset($data['inquiry'])) {
            $query->where('ulid', $data['inquiry']);
        }

        $page = $query->paginate($data['per_page'] ?? 20);

        return response()->json([
            'data' => SupplierInquiryResource::collection($page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                // Held back by the spam check; the supplier can look and move one to the inbox.
                'filtered' => $supplier->inquiries()->where('is_spam_flagged', true)->count(),
                // Opened before, with a customer message nobody read yet. New ones are counted by their status.
                'unread_messages' => $supplier->inquiries()->where('is_spam_flagged', false)->where('status', '!=', InquiryStatus::New)
                    ->whereHas('messages', fn ($q) => $q->where('sender_role', InquiryMessageSender::Customer)->whereNull('read_at'))->count(),
                // Opened, but never marked as answered, and the event is still ahead. Those with an unread message are counted above.
                'unanswered' => $supplier->inquiries()->where('is_spam_flagged', false)->where('status', InquiryStatus::Viewed)
                    ->where(fn ($q) => $q->whereNull('event_date')->orWhereDate('event_date', '>=', LocalDate::today()))
                    ->whereDoesntHave('messages', fn ($q) => $q->where('sender_role', InquiryMessageSender::Customer)->whereNull('read_at'))->count(),
            ],
        ]);
    }

    public function show(Supplier $supplier, string $inquiry): JsonResponse
    {
        Gate::authorize('view', $supplier);

        $item = $this->visibleInquiries($supplier)->where('ulid', $inquiry)->firstOrFail();

        return response()->json(['data' => new SupplierInquiryResource($item)]);
    }

    public function update(Request $request, Supplier $supplier, string $inquiry, AuditLogger $audit): JsonResponse
    {
        Gate::authorize('update', $supplier);
        if ($supplier->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }

        $data = $request->validate([
            'status' => ['required', Rule::enum(InquiryStatus::class)],
            'outcome' => ['sometimes', 'nullable', Rule::enum(InquiryOutcome::class)],
        ]);

        if (isset($data['outcome']) && $data['status'] !== InquiryStatus::Closed->value) {
            throw ValidationException::withMessages([
                'outcome' => 'An outcome can only be recorded when closing an inquiry.',
            ]);
        }

        $item = DB::transaction(function () use ($supplier, $inquiry, $data, $request, $audit) {
            $item = $this->visibleInquiries($supplier)
                ->where('ulid', $inquiry)
                ->lockForUpdate()
                ->firstOrFail();

            $current = $item->status;
            $next = InquiryStatus::from($data['status']);

            // Opening an inquiry marks it viewed; opening it again changes nothing.
            if ($next === InquiryStatus::Viewed && $current !== InquiryStatus::New) {
                return $item->load(['eventType', 'location']);
            }

            // Closing works from any open status, in one step. It never sets "responded": that would tell
            // the sender the supplier replied.
            $allowed = match ($current) {
                InquiryStatus::New => [InquiryStatus::Viewed, InquiryStatus::Closed],
                InquiryStatus::Viewed => [InquiryStatus::Responded, InquiryStatus::Closed],
                InquiryStatus::Responded => [InquiryStatus::Closed],
                InquiryStatus::Closed => [],
            };
            if (! in_array($next, $allowed, true)) {
                throw ValidationException::withMessages([
                    'status' => 'This inquiry cannot move from its current status to the requested status.',
                ]);
            }

            $item->status = $next;

            if ($next === InquiryStatus::Viewed) {
                $item->viewed_at = now();
            } elseif ($next === InquiryStatus::Responded) {
                $item->responded_at = now();
            } elseif ($next === InquiryStatus::Closed) {
                $item->viewed_at ??= now();
                $item->closed_at = now();
                $item->outcome = $data['outcome'] ?? null;
            }

            $item->save();

            // The customer's own inquiry history shows the same marks (WP-2.6); never implies a booking.
            if ($item->customer_user_id !== null && in_array($next, [InquiryStatus::Viewed, InquiryStatus::Responded], true)) {
                InAppNotice::toUser(
                    User::find($item->customer_user_id),
                    $next === InquiryStatus::Viewed ? 'inquiry.seen' : 'inquiry.replied',
                    $next === InquiryStatus::Viewed ? 'Supplier saw your inquiry' : 'Supplier marked your inquiry as replied',
                    $next === InquiryStatus::Viewed
                        ? "{$supplier->name} opened your inquiry."
                        : "{$supplier->name} marked your inquiry as replied. Check your email, phone or Messenger for their reply.",
                    '/account/inquiries',
                );
            }

            $audit->record(
                'supplier_inquiry.status_changed',
                $request->user(),
                $item,
                changes: ['status' => ['from' => $current->value, 'to' => $next->value]],
            );

            return $item->load(['eventType', 'location']);
        });

        return response()->json(['data' => new SupplierInquiryResource($item)]);
    }

    /** The spam check was wrong: the inquiry moves to the inbox and counts like any other from now on. */
    public function release(Request $request, Supplier $supplier, string $inquiry, AuditLogger $audit): JsonResponse
    {
        Gate::authorize('update', $supplier);
        if ($supplier->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }

        $item = DB::transaction(function () use ($request, $supplier, $inquiry, $audit) {
            $item = $this->visibleInquiries($supplier, true)->where('ulid', $inquiry)->lockForUpdate()->firstOrFail();
            $item->forceFill(['is_spam_flagged' => false])->save();
            $audit->record('supplier_inquiry.moved_to_inbox', $request->user(), $item);

            return $item;
        });

        return response()->json(['data' => new SupplierInquiryResource($item)]);
    }

    /** Messages with the customer inside one inquiry (WP-2.6), newest first. */
    public function messages(Supplier $supplier, string $inquiry, InquiryMessageService $messages): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return $messages->thread($this->visibleInquiries($supplier)->where('ulid', $inquiry)->firstOrFail(), InquiryMessageSender::Supplier);
    }

    public function sendMessage(StoreInquiryMessageRequest $request, Supplier $supplier, string $inquiry, InquiryMessageService $messages): JsonResponse
    {
        Gate::authorize('update', $supplier);

        return $messages->send(
            $this->visibleInquiries($supplier)->where('ulid', $inquiry)->firstOrFail(),
            $request->user(), InquiryMessageSender::Supplier, $request->validated('body'),
        );
    }

    /** @return HasMany<SupplierInquiry, Supplier> */
    private function visibleInquiries(Supplier $supplier, bool $filtered = false): HasMany
    {
        return $supplier->inquiries()
            ->where('is_spam_flagged', $filtered)
            ->with(['eventType', 'location', 'supplier', 'package', 'plan.members'])
            ->withThread(InquiryMessageSender::Supplier);
    }
}
