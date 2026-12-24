<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanMilestoneKind;

/**
 * The checklist, timeline and budget lines a new plan starts with, by event type. A plan can only be made for an
 * event type listed here: to open planning for debuts, add a `debut` entry. Days are common planning lead times
 * the customer can change, not rules; no prices or budget shares are suggested.
 */
final class EventPlanStarter
{
    /**
     * tasks: [group, title, days before the event, supplier category slug or null]
     * milestones: [kind, title, days before the event]
     * budget: [name, supplier category slug or null]
     *
     * @var array<string, array{tasks: list<array{string, string, int, ?string}>, milestones: list<array{EventPlanMilestoneKind, string, int}>, budget: list<array{string, ?string}>}>
     */
    private const TYPES = [
        'wedding' => [
            'tasks' => [
                ['Ceremony', 'Ask your church, officiant or civil registrar what the ceremony requires', 270, null],
                ['Ceremony', 'Prepare and submit the ceremony requirements', 90, null],
                ['Venue', 'Choose the ceremony and reception venues', 270, 'venues'],
                ['Coordination', 'Decide whether you need a coordinator', 240, 'event-coordinators'],
                ['Photo and video', 'Choose a photographer', 210, 'photography'],
                ['Photo and video', 'Choose a videographer', 210, 'videography'],
                ['Food', 'Choose a caterer and plan the menu', 180, 'catering'],
                ['Food', 'Order the cake', 60, 'cakes-desserts'],
                ['Attire and beauty', 'Choose the attire for the couple and entourage', 180, null],
                ['Attire and beauty', 'Choose a makeup artist and schedule a trial', 120, 'hair-makeup'],
                ['Decor', 'Plan the decorations and theme', 150, 'event-styling-florists'],
                ['Decor', 'Choose the flowers and bouquets', 90, 'event-styling-florists'],
                ['Program', 'Arrange sounds and lighting', 120, 'sounds-lights'],
                ['Program', 'Plan the program and choose a host', 90, 'hosts-entertainment'],
                ['Guests', 'Write the guest list', 210, null],
                ['Guests', 'Design and send the invitations', 75, null],
                ['Guests', 'Arrange rooms for guests from out of town', 60, null],
                ['Guests', 'Confirm the final guest count', 21, null],
                ['Transportation', 'Arrange transportation for the couple and entourage', 60, 'transportation'],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 150],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 60],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 21],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 14],
                [EventPlanMilestoneKind::Milestone, 'Rehearsal', 1],
            ],
            'budget' => [
                ['Venue', 'venues'], ['Catering', 'catering'], ['Photography', 'photography'], ['Videography', 'videography'],
                ['Coordination', 'event-coordinators'], ['Attire', null], ['Hair and makeup', 'hair-makeup'],
                ['Decorations and flowers', 'event-styling-florists'], ['Sounds and lighting', 'sounds-lights'], ['Cake', 'cakes-desserts'],
                ['Invitations', null], ['Transportation', 'transportation'], ['Guest accommodation', null], ['Ceremony fees', null], ['Extra for the unexpected', null],
            ],
        ],
    ];

    /** @return list<string> event type slugs */
    public static function types(): array
    {
        return array_keys(self::TYPES);
    }

    /** @return array{tasks: list<array{string, string, int, ?string}>, milestones: list<array{EventPlanMilestoneKind, string, int}>, budget: list<array{string, ?string}>} */
    public static function for(string $eventType): array
    {
        return self::TYPES[$eventType];
    }
}
