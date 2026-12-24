<?php

namespace App\Http\Controllers\Api\EventPlans;

use App\Enums\EventPlanRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\EventPlans\EventPlanResource;
use App\Models\EventPlan;
use App\Services\EventPlans\EventPlanMemberService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** People in a plan (WP-6.1): the owner and administrators invite and remove, a member can leave, and the invite link page. */
class EventPlanMemberController extends Controller
{
    public function __construct(private readonly EventPlanMemberService $members) {}

    public function invite(Request $request, EventPlan $plan): JsonResponse
    {
        Gate::authorize('manage', $plan);
        $data = $request->validate(['email' => ['required', 'email:rfc', 'max:254'], 'role' => $this->roleRule()]);
        $token = $this->members->invite($plan, $request->user(), $data['email'], EventPlanRole::from($data['role']));

        // The link is shown this once; only its hash is stored.
        return EventPlanController::payload($plan)->additional(['invite_url' => url("/event-plans/invite/{$token}")])->response()->setStatusCode(201);
    }

    public function update(Request $request, EventPlan $plan, string $member): EventPlanResource
    {
        Gate::authorize('manage', $plan);
        $data = $request->validate(['role' => $this->roleRule()]);
        $this->members->setRole($plan, $request->user(), $member, EventPlanRole::from($data['role']));

        return EventPlanController::payload($plan);
    }

    public function destroy(Request $request, EventPlan $plan, string $member): EventPlanResource
    {
        Gate::authorize('manage', $plan);
        $this->members->remove($plan, $request->user(), $member);

        return EventPlanController::payload($plan);
    }

    public function leave(Request $request, EventPlan $plan): Response
    {
        Gate::authorize('view', $plan);
        $this->members->leave($plan, $request->user());

        return response()->noContent();
    }

    /** Whoever holds the link sees the plan's name and a masked email, so they pick the right account. */
    public function showInvite(string $token): JsonResponse
    {
        $invite = $this->members->findByToken($token);
        abort_if($invite === null || ! $invite->isPending(), 404); // an old link tells nothing about the plan
        [$local, $domain] = explode('@', $invite->email, 2) + [1 => ''];

        return response()->json(['data' => [
            'plan' => $invite->plan->title,
            'owner_name' => $invite->plan->owner?->name,
            'role' => $invite->role->value,
            'email_hint' => mb_substr($local, 0, 1).str_repeat('•', max(2, mb_strlen($local) - 1)).'@'.$domain,
        ]]);
    }

    public function accept(Request $request, string $token): JsonResponse
    {
        return response()->json(['data' => ['plan' => $this->members->accept($token, $request->user())->ulid]]);
    }

    /** @return list<mixed> */
    private function roleRule(): array
    {
        return ['required', Rule::in([EventPlanRole::Administrator->value, EventPlanRole::Editor->value, EventPlanRole::Viewer->value])];
    }
}
