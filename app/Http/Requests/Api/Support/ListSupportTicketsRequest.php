<?php

namespace App\Http\Requests\Api\Support;

use App\Enums\SupportCategory;
use App\Enums\SupportPriority;
use App\Enums\SupportThreadStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Filters of the admin's ticket list. */
class ListSupportTicketsRequest extends FormRequest
{
    /** Views that are not one status. */
    public const VIEWS = ['needs_answer', 'unassigned', 'all'];

    /** Sort key and its column; priority is ranked in the controller. */
    public const SORTS = ['number' => 'ticket_number', 'subject' => 'subject', 'priority' => 'priority', 'status' => 'status', 'created' => 'created_at', 'updated' => 'updated_at'];

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['nullable', Rule::in([...self::VIEWS, ...array_column(SupportThreadStatus::cases(), 'value')])],
            'category' => ['nullable', Rule::enum(SupportCategory::class)],
            'priority' => ['nullable', Rule::enum(SupportPriority::class)],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'q' => ['nullable', 'string', 'max:100'],
            'sort' => ['nullable', Rule::in(array_keys(self::SORTS))],
            'direction' => ['nullable', Rule::in(['asc', 'desc'])],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
