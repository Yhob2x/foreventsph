<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * The email of an in-app notice (WP-9.14): the same display-safe text and a link, so never contact details, messages or
 * budgets. Sent by the worker after the change is saved, so a slow mail server never holds up or undoes the change.
 */
class NoticeMail extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly string $title, public readonly string $body, public readonly string $link)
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
        return (new MailMessage)->subject("{$this->title} | foreventsPh")->view(['mail.supplier-message', 'mail.supplier-message-text'],
            ['subject' => $this->title, 'paragraphs' => [$this->body], 'action' => ['label' => 'Open foreventsPh', 'url' => url($this->link)]]);
    }
}
