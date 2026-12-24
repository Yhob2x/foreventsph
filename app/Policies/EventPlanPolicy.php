<?php

namespace App\Policies;

use App\Enums\EventPlanRole;
use App\Models\EventPlan;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Private plans: a stranger (admins included) gets a 404, a member without the right gets a 403. */
class EventPlanPolicy
{
    public function view(User $user, EventPlan $plan): Response
    {
        return $plan->roleOf($user) === null ? Response::denyAsNotFound() : Response::allow();
    }

    public function edit(User $user, EventPlan $plan): Response
    {
        $role = $plan->roleOf($user);

        return match (true) {
            $role === null => Response::denyAsNotFound(),
            $role->canEdit() => Response::allow(),
            default => Response::deny('You can view this plan but not change it. Ask its owner for editing access.'),
        };
    }

    /** Inviting and removing people. EventPlanMemberService decides which people. */
    public function manage(User $user, EventPlan $plan): Response
    {
        $role = $plan->roleOf($user);

        return match (true) {
            $role === null => Response::denyAsNotFound(),
            $role->canManage() => Response::allow(),
            default => Response::deny('Only the owner of this plan, or someone who can manage it, can do that.'),
        };
    }

    /** Publishing and deleting. */
    public function own(User $user, EventPlan $plan): Response
    {
        $role = $plan->roleOf($user);

        return match (true) {
            $role === null => Response::denyAsNotFound(),
            $role === EventPlanRole::Owner => Response::allow(),
            default => Response::deny('Only the owner of this plan can do that.'),
        };
    }
}
