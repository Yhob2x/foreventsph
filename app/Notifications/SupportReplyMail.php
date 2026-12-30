<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * An admin's answer to a visitor without an account (WP-9.15). It holds the answer itself: the chat stays in the browser
 * it was started in, so the email may be the only way to read it.
 */
class SupportReplyMail extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly string $body)
    {
        $this->afterCommit();
    }

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)->subject('Answer to your question | foreventsPh')->view(['mail.supplier-message', 'mail.supplier-message-text'],
            ['subject' => 'Answer to your question', 'paragraphs' => [$this->body, 'You get this email because this address was left in the Help chat. To write again, open Help.'],
                'action' => ['label' => 'Open Help', 'url' => url('/contact')]]);
    }
}
