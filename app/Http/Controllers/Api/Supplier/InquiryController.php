<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\InquiryMessageSender;
use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInquiryMessageRequest;
use App\Http\Resources\Supplier\SupplierInquiryResource;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Inquiries\InquiryMessageService;
use App\Support\Audit\AuditLogger;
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
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        $query = $this->visibleInquiries($supplier)->latest();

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
            $allowed = match ($current) {
                InquiryStatus::New => [InquiryStatus::Viewed],
                // One-step close with an outcome (subscription audit R8): no need to mark it responded first.
                InquiryStatus::Viewed => [InquiryStatus::Responded, InquiryStatus::Closed],
                InquiryStatus::Responded => [InquiryStatus::Closed],
                InquiryStatus::Closed => [],
            };

            // Junk is closed at once: going through "responded" would tell the sender that the supplier replied.
            $spam = $next === InquiryStatus::Closed && $current !== InquiryStatus::Closed && ($data['outcome'] ?? null) === InquiryOutcome::Spam->value;
            if (! $spam && ! in_array($next, $allowed, true)) {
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
                $item->closed_at = now();
                $item->outcome = $data['outcome'] ?? null;
                // Booked or not booked means the supplier talked to the customer, so it counts as a reply (BR-275).
                if ($item->responded_at === null && in_array($item->outcome, [InquiryOutcome::Booked, InquiryOutcome::NotBooked], true)) {
                    $item->responded_at = now();
                }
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
    private function visibleInquiries(Supplier $supplier): HasMany
    {
        return $supplier->inquiries()
            ->where('is_spam_flagged', false)
            ->with(['eventType', 'location', 'supplier'])
            ->withThread(InquiryMessageSender::Supplier);
    }
}
