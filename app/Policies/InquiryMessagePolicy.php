<?php

namespace App\Policies;

use App\Enums\InquiryMessageSender;
use App\Models\InquiryMessage;
use App\Models\SupplierInquiry;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Inquiry messages (WP-2.6, US-M18-01): only the customer who sent the inquiry and accepted members of
 * the addressed supplier. Everyone else gets 404. The caller names the side it acts for, so an account
 * that is both a customer and a supplier never speaks for the wrong side. Whether the thread still takes
 * messages (closed, spam, suspended) is a state check in InquiryMessageService.
 */
class InquiryMessagePolicy
{
    public function __construct(private readonly SupplierPolicy $suppliers) {}

    public function viewAny(User $user, SupplierInquiry $inquiry, InquiryMessageSender $side): Response
    {
        return $this->isParty($user, $inquiry, $side) ? Response::allow() : Response::denyAsNotFound();
    }

    public function create(User $user, SupplierInquiry $inquiry, InquiryMessageSender $side): Response
    {
        return $this->viewAny($user, $inquiry, $side);
    }

    /** Only the side that received the message reports it. */
    public function report(User $user, InquiryMessage $message): Response
    {
        $inquiry = $message->inquiry;

        return match (true) {
            $inquiry === null => Response::denyAsNotFound(),
            $this->isParty($user, $inquiry, $message->sender_role->other()) => Response::allow(),
            $this->isParty($user, $inquiry, $message->sender_role) => Response::deny('You can only report messages you received.'),
            default => Response::denyAsNotFound(),
        };
    }

    private function isParty(User $user, SupplierInquiry $inquiry, InquiryMessageSender $side): bool
    {
        if ($side === InquiryMessageSender::Customer) {
            return $inquiry->customer_user_id !== null && $inquiry->customer_user_id === $user->id;
        }

        // Spam-flagged inquiries are hidden from the supplier.
        return ! $inquiry->is_spam_flagged && $inquiry->supplier !== null && $this->suppliers->role($user, $inquiry->supplier) !== null;
    }
}
