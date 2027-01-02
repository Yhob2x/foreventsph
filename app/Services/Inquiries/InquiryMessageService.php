<?php

namespace App\Services\Inquiries;

use App\Enums\InquiryMessageSender;
use App\Enums\InquiryStatus;
use App\Exceptions\ApiException;
use App\Http\Resources\InquiryMessageResource;
use App\Models\InquiryMessage;
use App\Models\LeadDistribution;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\Privacy\ContactMask;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * The message thread of one inquiry (WP-2.6, REQ-M18-02) or of one lead with an offer (WP-8.3, BR-171), shared by the
 * customer and supplier endpoints. Not a general chat: text only, while the inquiry or the offer is open. On a lead the
 * supplier reads the customer's phone numbers and emails only after the customer shared their contact.
 * A supplier's message on an inquiry also marks it "responded" (owner decision 2027-01-02, BR-115).
 */
class InquiryMessageService
{
    /** Per sender. The route limiter (AppServiceProvider) uses the same number. */
    public const HOURLY_LIMIT = 30;

    private const PER_PAGE = 30;

    public function __construct(private readonly AuditLogger $audit) {}

    /** Newest first, with removed messages as placeholders. Reading marks the other side's messages read. */
    public function thread(SupplierInquiry|LeadDistribution $on, InquiryMessageSender $reader): JsonResponse
    {
        Gate::authorize('viewAny', [InquiryMessage::class, $on, $reader]);
        $page = $on->messages()->withTrashed()->orderByDesc('created_at')->orderByDesc('id')->paginate(self::PER_PAGE);
        // A member who can only view (BR-032) cannot answer, so the message stays unread for those who can.
        if ($reader === InquiryMessageSender::Customer || Gate::allows('update', $on->supplier)) {
            // Only up to the newest message shown: one that arrives meanwhile stays unread.
            $on->messages()->where('id', '<=', $page->getCollection()->max('id') ?? 0)
                ->where('sender_role', $reader->other())->whereNull('read_at')->update(['read_at' => now()]);
        }

        if ($reader === InquiryMessageSender::Supplier && $on instanceof LeadDistribution && ! $on->showsContact()) {
            $page->getCollection()->where('sender_role', InquiryMessageSender::Customer)->each(fn (InquiryMessage $message) => $message->body = ContactMask::mask($message->body));
        }
        if ($reader === InquiryMessageSender::Supplier && $on->supplier->hidesCustomerContact()) {
            $page->getCollection()->each(fn (InquiryMessage $message) => $message->body = ContactMask::mask($message->body)); // shown only, never saved
        }

        return response()->json([
            'data' => InquiryMessageResource::collection($page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'can_send' => $on->acceptsMessages(),
            ],
        ]);
    }

    public function send(SupplierInquiry|LeadDistribution $on, User $sender, InquiryMessageSender $side, string $body): JsonResponse
    {
        Gate::authorize('create', [InquiryMessage::class, $on, $side]);

        $message = DB::transaction(function () use ($on, $sender, $side, $body) {
            // Both locks come before any plain read (MySQL fixes its view of the data at the first one), and in this order:
            // closing an inquiry or withdrawing an offer locks that row first too. The row, so a message cannot slip in while it closes; the
            // sender, because the route limiter counts after the response and parallel sends could all pass it.
            $locked = $on->newQuery()->whereKey($on->id)->lockForUpdate()->firstOrFail();
            User::query()->whereKey($sender->id)->lockForUpdate()->first();
            if (InquiryMessage::withTrashed()->where('sender_user_id', $sender->id)->where('created_at', '>', now()->subHour())->count() >= self::HOURLY_LIMIT) {
                throw new ApiException(429, 'RATE_LIMITED', 'You have sent many messages in the last hour. Please try again later.');
            }
            if (! $locked->acceptsMessages()) {
                throw new ApiException(409, 'INQUIRY_MESSAGES_CLOSED', $on instanceof LeadDistribution ? 'This offer no longer takes messages.' : 'This inquiry no longer takes messages.');
            }
            $alreadyWaiting = $locked->messages()->where('sender_role', $side)->whereNull('read_at')->exists();
            $message = new InquiryMessage;
            $message->forceFill([
                $on instanceof LeadDistribution ? 'lead_distribution_id' : 'supplier_inquiry_id' => $locked->id,
                'sender_user_id' => $sender->id,
                'sender_role' => $side,
                'body' => $body,
            ])->save();
            if ($locked instanceof SupplierInquiry && $side === InquiryMessageSender::Supplier && $locked->status !== InquiryStatus::Responded) {
                $before = $locked->status; // new or viewed: a closed one takes no messages
                $locked->forceFill(['status' => InquiryStatus::Responded, 'viewed_at' => $locked->viewed_at ?? now(), 'responded_at' => now()])->save();
                $this->audit->record('supplier_inquiry.status_changed', $sender, $locked, changes: ['status' => ['from' => $before->value, 'to' => InquiryStatus::Responded->value]]);
            }
            // One notice until the other side opens the thread, so a burst of messages is not a burst of notices.
            if (! $alreadyWaiting) {
                $what = $on instanceof LeadDistribution ? 'offer' : 'inquiry';
                // A supplier's answer to an inquiry is also emailed (WP-9.35), so it has a type of its own.
                $type = $what === 'inquiry' && $side === InquiryMessageSender::Supplier ? 'inquiry.reply' : "{$what}.message";
                $this->notify($locked, $side->other(), $type, "New message on an {$what}", $side === InquiryMessageSender::Customer
                    ? "A customer sent {$locked->supplier->name} a message on ".($what === 'offer' ? 'your offer.' : 'their inquiry.')
                    : "{$locked->supplier->name} sent you a message on ".($what === 'offer' ? 'their offer.' : 'your inquiry.'));
            }

            return $message;
        }, 3); // deleting an account locks the customer first, then their leads; MySQL then ends one of the two

        return response()->json(['data' => new InquiryMessageResource($message)], 201);
    }

    /** In the app, and by email for the types in InAppNotice::EMAILED; never the message text (REQ-M19-02). */
    public function notify(SupplierInquiry|LeadDistribution $on, InquiryMessageSender $recipient, string $type, string $title, string $body): void
    {
        if ($recipient === InquiryMessageSender::Customer) {
            $on instanceof LeadDistribution
                ? InAppNotice::toUser($on->eventRequest?->customer, $type, $title, $body, $on->supplier === null ? '/account/event-requests' : "/account/proposals/{$on->latestOffer?->ulid}")
                : InAppNotice::toUser($on->customer, $type, $title, $body, "/account/inquiries?inquiry={$on->ulid}");
        } elseif ($on->supplier !== null) {
            $on instanceof LeadDistribution
                ? InAppNotice::toSupplier($on->supplier, $type, $title, $body, 'leads', ['lead' => $on->ulid])
                : InAppNotice::toSupplier($on->supplier, $type, $title, $body, 'inquiries', ['inquiry' => $on->ulid]);
        }
    }
}
