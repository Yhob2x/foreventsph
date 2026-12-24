<?php

namespace App\Enums;

/** What someone may do in a plan. The owner is stored on the plan; members have one of the others. */
enum EventPlanRole: string
{
    case Owner = 'owner';
    /** Also invites and removes editors and viewers. Sharing, deleting and other administrators stay with the owner. */
    case Administrator = 'administrator';
    case Editor = 'editor';
    case Viewer = 'viewer';

    public function canEdit(): bool
    {
        return $this !== self::Viewer;
    }

    public function canManage(): bool
    {
        return $this === self::Owner || $this === self::Administrator;
    }
}
