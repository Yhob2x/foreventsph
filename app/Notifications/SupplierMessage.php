<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** A plain-text notice an admin sends to supplier members (WP-2.7a). */
class SupplierMessage extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly string $subject, public readonly string $body) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        // Own views, not line(): the Markdown mail layout would turn links, images and headings in the
        // admin's text into live markup. The HTML view escapes the text and keeps its line breaks.
        return (new MailMessage)->subject($this->subject)->view(
            ['mail.supplier-message', 'mail.supplier-message-text'],
            ['subject' => $this->subject, 'paragraphs' => preg_split('/\R{2,}/', trim($this->body))],
        );
    }
}
