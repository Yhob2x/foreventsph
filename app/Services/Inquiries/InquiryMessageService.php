<?php

namespace App\Services\Inquiries;

use App\Enums\InquiryMessageSender;
use App\Exceptions\ApiException;
use App\Http\Resources\InquiryMessageResource;
use App\Models\InquiryMessage;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Privacy\ContactMask;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * The message thread of one inquiry (WP-2.6, REQ-M18-02), shared by the customer and supplier endpoints.
 * Not a general chat: text only, inside an inquiry that has a customer account and is still open.
 * Sending never changes the inquiry status; "responded" stays the supplier's own mark.
 */
class InquiryMessageService
{
    /** Per sender. The route limiter (AppServiceProvider) uses the same number. */
    public const HOURLY_LIMIT = 30;

    private const PER_PAGE = 30;

    /** Newest first, with removed messages as placeholders. Reading marks the other side's messages read. */
    public function thread(SupplierInquiry $inquiry, InquiryMessageSender $reader): JsonResponse
    {
        Gate::authorize('viewAny', [InquiryMessage::class, $inquiry, $reader]);
        $page = $inquiry->messages()->withTrashed()->orderByDesc('created_at')->orderByDesc('id')->paginate(self::PER_PAGE);
        // A member who can only view (BR-032) cannot answer, so the message stays unread for those who can.
        if ($reader === InquiryMessageSender::Customer || Gate::allows('update', $inquiry->supplier)) {
            // Only up to the newest message shown: one that arrives meanwhile stays unread.
            $inquiry->messages()->where('id', '<=', $page->getCollection()->max('id') ?? 0)
                ->where('sender_role', $reader->other())->whereNull('read_at')->update(['read_at' => now()]);
        }

        if ($reader === InquiryMessageSender::Supplier && $inquiry->supplier->hidesCustomerContact()) {
            $page->getCollection()->each(fn (InquiryMessage $message) => $message->body = ContactMask::mask($message->body)); // shown only, never saved
        }

        return response()->json([
            'data' => InquiryMessageResource::collection($page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'can_send' => $inquiry->acceptsMessages(),
            ],
        ]);
    }

    public function send(SupplierInquiry $inquiry, User $sender, InquiryMessageSender $side, string $body): JsonResponse
    {
        Gate::authorize('create', [InquiryMessage::class, $inquiry, $side]);

        $message = DB::transaction(function () use ($inquiry, $sender, $side, $body) {
            // Both locks come before any plain read (MySQL fixes its view of the data at the first one), and in this order:
            // closing an inquiry locks the inquiry first too. The inquiry, so a message cannot slip in while it closes; the
            // sender, because the route limiter counts after the response and parallel sends could all pass it.
            $locked = SupplierInquiry::query()->whereKey($inquiry->id)->lockForUpdate()->firstOrFail();
            User::query()->whereKey($sender->id)->lockForUpdate()->first();
            if (InquiryMessage::withTrashed()->where('sender_user_id', $sender->id)->where('created_at', '>', now()->subHour())->count() >= self::HOURLY_LIMIT) {
                throw new ApiException(429, 'RATE_LIMITED', 'You have sent many messages in the last hour. Please try again later.');
            }
            if (! $locked->acceptsMessages()) {
                throw new ApiException(409, 'INQUIRY_MESSAGES_CLOSED', 'This inquiry no longer takes messages.');
            }
            $alreadyWaiting = $locked->messages()->where('sender_role', $side)->whereNull('read_at')->exists();
            $message = new InquiryMessage;
            $message->forceFill([
                'supplier_inquiry_id' => $locked->id,
                'sender_user_id' => $sender->id,
                'sender_role' => $side,
                'body' => $body,
            ])->save();
            // One notice until the other side opens the thread, so a burst of messages is not a burst of notices.
            if (! $alreadyWaiting) {
                $this->notify($locked, $side->other(), 'inquiry.message', 'New message on an inquiry', $side === InquiryMessageSender::Customer
                    ? "A customer sent {$locked->supplier->name} a message on their inquiry."
                    : "{$locked->supplier->name} sent you a message on your inquiry.");
            }

            return $message;
        });

        return response()->json(['data' => new InquiryMessageResource($message)], 201);
    }

    /** In-app only (OD-16 open), and never the message text (REQ-M19-02). */
    public function notify(SupplierInquiry $inquiry, InquiryMessageSender $recipient, string $type, string $title, string $body): void
    {
        if ($recipient === InquiryMessageSender::Customer) {
            InAppNotice::toUser($inquiry->customer, $type, $title, $body, "/account/inquiries?inquiry={$inquiry->ulid}");
        } elseif ($inquiry->supplier !== null) {
            InAppNotice::toSupplier($inquiry->supplier, $type, $title, $body, 'inquiries', ['inquiry' => $inquiry->ulid]);
        }
    }
}
