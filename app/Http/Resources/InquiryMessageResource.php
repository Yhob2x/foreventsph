<?php

namespace App\Http\Resources;

use App\Models\InquiryMessage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One inquiry message for either party (WP-2.6). Names the side, never the member who typed it, and
 * never whether the other side has read it. A message an admin removed has no text.
 *
 * @mixin InquiryMessage
 */
class InquiryMessageResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->ulid,
            'from' => $this->sender_role->value,
            'body' => $this->trashed() ? null : $this->body,
            'removed' => $this->trashed(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
