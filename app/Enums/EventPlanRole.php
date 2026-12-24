<?php

namespace App\Enums;

/** What someone may do in a plan. The owner is stored on the plan; members are editors or viewers. */
enum EventPlanRole: string
{
    case Owner = 'owner';
    case Editor = 'editor';
    case Viewer = 'viewer';

    public function canEdit(): bool
    {
        return $this !== self::Viewer;
    }
}
