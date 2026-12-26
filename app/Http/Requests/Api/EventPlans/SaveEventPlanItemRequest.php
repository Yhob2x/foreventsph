<?php

namespace App\Http\Requests\Api\EventPlans;

use App\Enums\EventPlanMilestoneKind;
use App\Enums\EventPlanPaymentStatus;
use App\Enums\EventPlanRunSheetStatus;
use App\Enums\EventPlanTaskPriority;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** One row of a plan's checklist, budget, payments, timeline, event day or inspiration board, by the `{list}` in the address. */
class SaveEventPlanItemRequest extends FormRequest
{
    /** Before the rules, so an invalid request does not tell a stranger that the plan exists. */
    public function authorize(): Response
    {
        return Gate::inspect('edit', $this->route('plan'));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $new = $this->isMethod('POST');
        $required = $new ? 'required' : 'sometimes';
        $notes = ['sometimes', 'nullable', 'string', 'max:2000'];
        $date = ['bail', 'sometimes', 'nullable', 'string', 'date_format:Y-m-d', 'after:2000-01-01', 'before:2100-01-01'];
        $amount = ['sometimes', 'nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'];
        $category = ['sometimes', 'nullable', 'string', Rule::exists('supplier_categories', 'slug')->where('is_active', true)];
        $completed = $new ? [] : ['completed' => ['sometimes', 'boolean']];

        return match ($this->route('list')) {
            'tasks' => [
                'title' => [$required, 'string', 'max:150'],
                'category' => [$required, 'string', 'max:60'],
                'supplier_category' => $category,
                'priority' => ['sometimes', Rule::enum(EventPlanTaskPriority::class)],
                'notes' => $notes,
                'due_date' => $date,
                'assignee' => ['sometimes', 'nullable', 'string', 'max:26'],
            ] + $completed,
            'budget-items' => [
                'name' => [$required, 'string', 'max:100'],
                'supplier_category' => $category,
                'planned_amount' => $amount,
                'quoted_amount' => $amount,
                'actual_amount' => $amount,
                'payment_status' => ['sometimes', Rule::enum(EventPlanPaymentStatus::class)],
                'quote_notes' => $notes,
            ],
            'milestones' => [
                'title' => [$required, 'string', 'max:150'],
                'kind' => ['sometimes', Rule::enum(EventPlanMilestoneKind::class)],
                'notes' => $notes,
                'due_date' => $date,
                'is_confirmed' => ['sometimes', 'boolean'],
            ] + $completed,
            'run-sheet' => [
                'starts_at' => ['bail', $required, 'string', 'date_format:H:i'],
                'ends_at' => ['bail', 'sometimes', 'nullable', 'string', 'date_format:H:i'],
                'is_next_day' => ['sometimes', 'boolean'],
                'title' => [$required, 'string', 'max:150'],
                'responsible' => ['sometimes', 'nullable', 'string', 'max:100'],
                'location' => ['sometimes', 'nullable', 'string', 'max:150'],
                'notes' => $notes,
                'status' => ['sometimes', Rule::enum(EventPlanRunSheetStatus::class)],
            ],
            'payments' => [
                'description' => [$required, 'string', 'max:150'],
                'amount' => [$required, 'numeric', 'decimal:0,2', 'min:0.01', 'max:9999999999.99'],
                'paid_on' => ['bail', $required, 'string', 'date_format:Y-m-d', 'after:2000-01-01', 'before:2100-01-01'],
                'budget_item' => ['sometimes', 'nullable', 'string', 'max:26'],
                'notes' => $notes,
            ],
            'inspirations' => ($new ? ['photo' => ['nullable', 'string', 'max:26']] : []) + [
                'title' => [$new ? 'required_without:photo' : 'sometimes', 'nullable', 'string', 'max:150'],
                'group' => ['sometimes', 'nullable', 'string', 'max:60'],
                'notes' => $notes,
                'supplier_category' => $category,
                'link_url' => ['sometimes', 'nullable', 'string', 'max:500', 'url:http,https', 'not_regex:~^https?://[^/?#]*@~i'],
            ],
        };
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'title.required' => 'Write a title.',
            'title.string' => 'Write a title.',
            'category.string' => 'Choose a group.',
            'name.string' => 'Write what this amount is for.',
            '*_amount.max' => 'Enter a smaller amount.',
            'amount' => 'Enter the amount in pesos, for example 5,000.',
            'description' => 'Write what this payment was for.',
            'paid_on' => 'Enter the date of the payment.',
            'starts_at' => 'Enter the time it starts, for example 14:30.',
            'ends_at' => 'Enter the time it ends, for example 15:00.',
            'link_url.url' => 'Enter a full web address, for example https://example.com/photo.',
            'title.required_without' => 'Write your idea.',
            'category.required' => 'Choose a group.',
            'name.required' => 'Write what this amount is for.',
            '*.decimal' => 'Enter an amount in pesos with at most 2 decimals.',
        ];
    }
}
