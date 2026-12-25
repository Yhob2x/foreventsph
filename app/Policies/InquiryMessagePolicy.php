<?php

namespace App\Policies;

use App\Enums\InquiryMessageSender;
use App\Models\InquiryMessage;
use App\Models\LeadDistribution;
use App\Models\SupplierInquiry;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Messages on an inquiry (WP-2.6, US-M18-01) or an offer (WP-8.3): only the customer who sent the inquiry or request,
 * and accepted members of the addressed supplier. Everyone else gets 404. The caller names the side it acts for, so an account
 * that is both a customer and a supplier never speaks for the wrong side. Whether the thread still takes
 * messages (closed, spam, suspended) is a state check in InquiryMessageService.
 */
class InquiryMessagePolicy
{
    public function __construct(private readonly SupplierPolicy $suppliers) {}

    public function viewAny(User $user, SupplierInquiry|LeadDistribution $thread, InquiryMessageSender $side): Response
    {
        return $this->isParty($user, $thread, $side) ? Response::allow() : Response::denyAsNotFound();
    }

    public function create(User $user, SupplierInquiry|LeadDistribution $thread, InquiryMessageSender $side): Response
    {
        return $this->viewAny($user, $thread, $side);
    }

    /** Only the side that received the message reports it. */
    public function report(User $user, InquiryMessage $message): Response
    {
        $thread = $message->thread();

        return match (true) {
            $thread === null || ($thread instanceof SupplierInquiry && $thread->trashed()) => Response::denyAsNotFound(),
            $this->isParty($user, $thread, $message->sender_role->other()) => Response::allow(),
            $this->isParty($user, $thread, $message->sender_role) => Response::deny('You can only report messages you received.'),
            default => Response::denyAsNotFound(),
        };
    }

    private function isParty(User $user, SupplierInquiry|LeadDistribution $thread, InquiryMessageSender $side): bool
    {
        if ($side === InquiryMessageSender::Customer) {
            $customer = $thread instanceof SupplierInquiry ? $thread->customer_user_id : $thread->eventRequest?->customer_user_id;

            return $customer !== null && $customer === $user->id;
        }

        // Spam-flagged inquiries are hidden from the supplier.
        return ! ($thread instanceof SupplierInquiry && $thread->is_spam_flagged) && $thread->supplier !== null && $this->suppliers->role($user, $thread->supplier) !== null;
    }
}
