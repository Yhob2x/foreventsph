<?php

namespace App\Http\Resources;

use App\Models\SupportAttachment;
use App\Models\SupportMessage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One support message as the person sees it (WP-9.15, WP-9.18). Never names the admin who answered. Give it only
 * messages of SupportThread::publicMessages; as a last guard it refuses an internal note.
 *
 * @mixin SupportMessage
 */
class SupportMessageResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        abort_if((bool) ($this->resource->getAttributes()['is_internal_note'] ?? false), 500);

        return self::fields($this->resource);
    }

    /** What both sides see. @return array<string, mixed> */
    public static function fields(SupportMessage $message): array
    {
        return [
            'id' => $message->ulid,
            'from' => $message->from_admin ? 'admin' : 'person',
            'body' => $message->body,
            'created_at' => $message->created_at?->toIso8601String(),
            'attachments' => $message->relationLoaded('attachments')
                ? $message->attachments->map(fn (SupportAttachment $file) => ['id' => $file->ulid, 'file_name' => $file->fileName(), 'size_bytes' => (int) $file->size_bytes])->all() : [],
        ];
    }
}
