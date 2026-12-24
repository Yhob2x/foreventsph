<?php

namespace Tests\Concerns;

use App\Models\EventPlan;
use App\Models\EventPlanTemplate;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/** Event plans for the WP-6.1 tests: call setUpMatching() in setUp(). */
trait PlannerFixtures
{
    use MatchingFixtures, PublicPortfolioFixtures {
        PublicPortfolioFixtures::publicSupplier as private;
        PublicPortfolioFixtures::memberOf as private;
    }

    protected function plan(array $data = [], ?User $owner = null): EventPlan
    {
        $id = $this->actingAs($owner ?? $this->customer)->postJson('/api/v1/me/event-plans', $data + [
            'request_key' => (string) Str::uuid(), 'title' => 'Our garden wedding', 'event_type' => 'wedding',
            'event_date' => now('Asia/Manila')->addDays(400)->toDateString(), 'location' => 'kabankalan-city', 'guest_count' => 120, 'budget_total' => '250000.00',
        ])->assertCreated()->json('data.id');

        return EventPlan::query()->where('ulid', $id)->sole();
    }

    protected function on(EventPlan $plan, string $path = ''): string
    {
        return "/api/v1/me/event-plans/{$plan->ulid}{$path}";
    }

    /** An accepted member with the given role. */
    protected function planMember(EventPlan $plan, string $role, string $email): User
    {
        $user = $this->user('customer', $email, ucfirst($role).' Person');
        $plan->members()->make()->forceFill(['user_id' => $user->id, 'email' => $email, 'role' => $role, 'accepted_at' => now()])->save();

        return $user;
    }

    protected function publish(EventPlan $plan, array $options = [], ?User $owner = null): TestResponse
    {
        $options += ['visibility' => 'unlisted', 'creator_name' => 'Bea', 'include_budget' => true, 'include_suppliers' => true, 'include_inspiration' => true, 'consent' => true];
        $this->actingAs($owner ?? $this->customer);
        if (! isset($options['preview_key'])) {
            $preview = $this->postJson($this->on($plan, '/publication/preview'), $options);
            if ($preview->status() === 422) {
                return $preview; // the preview already refuses contact details
            }
            $options['preview_key'] = (string) $preview->json('data.preview_key');
        }

        return $this->postJson($this->on($plan, '/publication'), $options);
    }

    protected function published(EventPlan $plan, array $options = [], ?User $owner = null): EventPlanTemplate
    {
        $this->publish($plan, $options, $owner)->assertOk();

        return EventPlanTemplate::query()->where('event_plan_id', $plan->id)->sole();
    }

    protected function copyPlan(EventPlanTemplate $template, User $user, array $data = []): TestResponse
    {
        return $this->actingAs($user)->postJson("/api/v1/event-plans/{$template->slug}/copy", $data + ['request_key' => (string) Str::uuid(), 'title' => 'My copy']);
    }

    protected function photoOf(Supplier $supplier): PortfolioItem
    {
        return $this->publicPhoto($supplier);
    }
}
