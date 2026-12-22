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
        $mail = (new MailMessage)->subject($this->subject)->greeting('Hello from foreventsPh');

        // One line() per paragraph; line() escapes HTML, so the admin's text is never rendered as markup.
        foreach (preg_split('/\R{2,}/', trim($this->body)) as $paragraph) {
            $mail->line($paragraph);
        }

        return $mail->salutation('The foreventsPh team');
    }
}
