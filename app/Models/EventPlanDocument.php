<?php

namespace App\Models;

use App\Enums\EventPlanDocumentCategory;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A private file of a plan. Only EventPlanDocumentController gives it out; it is never published or copied. */
class EventPlanDocument extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return ['category' => EventPlanDocumentCategory::class, 'size_bytes' => 'integer'];
    }

    public function fileName(): string
    {
        return "{$this->name}.{$this->extension}";
    }

    /** @return BelongsTo<User, $this> */
    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by_user_id');
    }

    /** @return BelongsTo<EventPlanTask, $this> */
    public function task(): BelongsTo
    {
        return $this->belongsTo(EventPlanTask::class, 'event_plan_task_id');
    }

    /** @return BelongsTo<EventPlanBudgetItem, $this> */
    public function budgetItem(): BelongsTo
    {
        return $this->belongsTo(EventPlanBudgetItem::class, 'event_plan_budget_item_id');
    }
}
