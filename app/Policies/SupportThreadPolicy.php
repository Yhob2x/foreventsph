<?php

namespace App\Policies;

use App\Models\SupportThread;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** The person's side of a support ticket (WP-9.18): their own only, anything else does not exist. Admins come in through `can:support.manage` on their own routes. */
class SupportThreadPolicy
{
    public function view(User $user, SupportThread $thread): Response
    {
        return $thread->user_id === $user->id ? Response::allow() : Response::denyAsNotFound();
    }
}
