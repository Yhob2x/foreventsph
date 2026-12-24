<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanMilestoneKind;
use App\Models\EventPlanStarterList;

/**
 * The checklist, timeline and budget lines a new plan starts with, by event type. A type that is not listed here
 * starts with the `other` lists. Days are common planning lead times the customer can change, not rules; no prices
 * or budget shares are suggested. An admin can replace the lists of a type (WP-6.7); the standard ones stay here.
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
        'debut' => [
            'tasks' => [
                ['Venue', 'Choose the venue', 210, 'venues'],
                ['Coordination', 'Decide whether you need a coordinator', 180, 'event-coordinators'],
                ['Photo and video', 'Choose a photographer', 150, 'photography'],
                ['Photo and video', 'Choose a videographer', 150, 'videography'],
                ['Food', 'Choose a caterer and plan the menu', 150, 'catering'],
                ['Food', 'Order the cake', 45, 'cakes-desserts'],
                ['Attire and beauty', 'Choose the gown and the attire of the court', 120, null],
                ['Attire and beauty', 'Choose a makeup artist and schedule a trial', 90, 'hair-makeup'],
                ['Decor', 'Plan the decorations and theme', 120, 'event-styling-florists'],
                ['Program', 'Choose who gives the 18 roses, candles and treasures', 75, null],
                ['Program', 'Arrange sounds and lighting', 90, 'sounds-lights'],
                ['Program', 'Plan the program and choose a host', 75, 'hosts-entertainment'],
                ['Program', 'Plan and rehearse the cotillion', 60, null],
                ['Guests', 'Write the guest list', 150, null],
                ['Guests', 'Design and send the invitations', 45, null],
                ['Guests', 'Prepare the souvenirs', 45, 'souvenirs'],
                ['Guests', 'Confirm the final guest count', 14, null],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 120],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 45],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 14],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 7],
                [EventPlanMilestoneKind::Milestone, 'Rehearsal', 2],
            ],
            'budget' => [
                ['Venue', 'venues'], ['Catering', 'catering'], ['Photography', 'photography'], ['Videography', 'videography'],
                ['Coordination', 'event-coordinators'], ['Gown and attire', null], ['Hair and makeup', 'hair-makeup'], ['Decorations and flowers', 'event-styling-florists'],
                ['Sounds and lighting', 'sounds-lights'], ['Host and entertainment', 'hosts-entertainment'], ['Cake', 'cakes-desserts'], ['Invitations', null],
                ['Souvenirs', 'souvenirs'], ['Extra for the unexpected', null],
            ],
        ],
        'birthday' => [
            'tasks' => [
                ['Venue', 'Choose the venue, or decide to celebrate at home', 75, 'venues'],
                ['Food', 'Choose a caterer or plan the food', 60, 'catering'],
                ['Food', 'Order the cake', 21, 'cakes-desserts'],
                ['Decor', 'Choose the theme and decorations', 45, 'event-styling-florists'],
                ['Decor', 'Arrange tables, chairs and equipment', 30, 'rentals'],
                ['Program', 'Plan games and the program, and choose a host', 30, 'hosts-entertainment'],
                ['Program', 'Arrange sounds and lighting', 30, 'sounds-lights'],
                ['Photo and video', 'Choose a photographer', 45, 'photography'],
                ['Guests', 'Write the guest list', 45, null],
                ['Guests', 'Send the invitations', 21, null],
                ['Guests', 'Prepare giveaways or loot bags', 14, 'souvenirs'],
                ['Guests', 'Confirm the final guest count', 7, null],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 30],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 21],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 7],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 3],
            ],
            'budget' => [
                ['Venue', 'venues'], ['Food and drinks', 'catering'], ['Cake', 'cakes-desserts'], ['Decorations', 'event-styling-florists'],
                ['Tables, chairs and equipment', 'rentals'], ['Host and entertainment', 'hosts-entertainment'], ['Sounds and lighting', 'sounds-lights'], ['Photography', 'photography'],
                ['Giveaways', 'souvenirs'], ['Invitations', null], ['Extra for the unexpected', null],
            ],
        ],
        'christening' => [
            'tasks' => [
                ['Ceremony', 'Ask your church what the baptism requires', 75, null],
                ['Ceremony', 'Prepare and submit the requirements', 45, null],
                ['Ceremony', 'Ask the godparents', 60, null],
                ['Venue', 'Choose the reception venue', 60, 'venues'],
                ['Food', 'Choose a caterer and plan the menu', 45, 'catering'],
                ['Food', 'Order the cake', 14, 'cakes-desserts'],
                ['Attire', 'Choose the baptismal clothes', 30, null],
                ['Decor', 'Plan the decorations', 30, 'event-styling-florists'],
                ['Photo and video', 'Choose a photographer', 45, 'photography'],
                ['Guests', 'Write the guest list', 45, null],
                ['Guests', 'Send the invitations', 21, null],
                ['Guests', 'Prepare the souvenirs', 21, 'souvenirs'],
                ['Guests', 'Confirm the final guest count', 7, null],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::Milestone, 'Church date confirmed', 45],
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 30],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 21],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 7],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 3],
            ],
            'budget' => [
                ['Church fees and donation', null], ['Venue', 'venues'], ['Catering', 'catering'], ['Cake', 'cakes-desserts'],
                ['Baptismal clothes', null], ['Decorations', 'event-styling-florists'], ['Photography', 'photography'], ['Souvenirs', 'souvenirs'],
                ['Invitations', null], ['Extra for the unexpected', null],
            ],
        ],
        'anniversary' => [
            'tasks' => [
                ['Venue', 'Choose the venue', 120, 'venues'],
                ['Ceremony', 'Arrange a renewal of vows or thanksgiving Mass, if you want one', 90, null],
                ['Food', 'Choose a caterer and plan the menu', 90, 'catering'],
                ['Food', 'Order the cake', 30, 'cakes-desserts'],
                ['Decor', 'Plan the decorations and flowers', 60, 'event-styling-florists'],
                ['Program', 'Plan the program and choose a host', 45, 'hosts-entertainment'],
                ['Program', 'Arrange sounds and lighting', 45, 'sounds-lights'],
                ['Program', 'Collect photos and messages from family', 45, null],
                ['Photo and video', 'Choose a photographer', 75, 'photography'],
                ['Guests', 'Write the guest list', 75, null],
                ['Guests', 'Send the invitations', 30, null],
                ['Guests', 'Confirm the final guest count', 10, null],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 60],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 30],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 10],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 5],
            ],
            'budget' => [
                ['Venue', 'venues'], ['Catering', 'catering'], ['Cake', 'cakes-desserts'], ['Decorations and flowers', 'event-styling-florists'],
                ['Host and entertainment', 'hosts-entertainment'], ['Sounds and lighting', 'sounds-lights'], ['Photography', 'photography'], ['Attire', null],
                ['Invitations', null], ['Extra for the unexpected', null],
            ],
        ],
        'graduation' => [
            'tasks' => [
                ['Venue', 'Choose the venue, or decide to celebrate at home', 45, 'venues'],
                ['Food', 'Choose a caterer or plan the food', 30, 'catering'],
                ['Food', 'Order the cake', 14, 'cakes-desserts'],
                ['Decor', 'Plan the decorations', 21, 'event-styling-florists'],
                ['Decor', 'Arrange tables, chairs and equipment', 21, 'rentals'],
                ['Program', 'Arrange sounds and lighting', 21, 'sounds-lights'],
                ['Photo and video', 'Choose a photographer', 30, 'photography'],
                ['Guests', 'Write the guest list', 30, null],
                ['Guests', 'Send the invitations', 14, null],
                ['Guests', 'Confirm the final guest count', 5, null],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 21],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 14],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 5],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 3],
            ],
            'budget' => [
                ['Venue', 'venues'], ['Food and drinks', 'catering'], ['Cake', 'cakes-desserts'], ['Decorations', 'event-styling-florists'],
                ['Tables, chairs and equipment', 'rentals'], ['Sounds and lighting', 'sounds-lights'], ['Photography', 'photography'], ['Attire', null],
                ['Extra for the unexpected', null],
            ],
        ],
        'corporate' => [
            'tasks' => [
                ['Planning', 'Write down the goal of the event and who approves the budget', 120, null],
                ['Venue', 'Choose the venue', 90, 'venues'],
                ['Coordination', 'Decide whether you need a coordinator', 90, 'event-coordinators'],
                ['Food', 'Choose a caterer and plan the menu', 60, 'catering'],
                ['Program', 'Write the program and invite the speakers', 60, null],
                ['Program', 'Choose a host or performers', 45, 'hosts-entertainment'],
                ['Program', 'Arrange sounds, lighting and screens', 45, 'sounds-lights'],
                ['Decor', 'Plan the stage, signs and registration area', 45, 'event-styling-florists'],
                ['Decor', 'Arrange tables, chairs and equipment', 30, 'rentals'],
                ['Photo and video', 'Choose a photographer or videographer', 45, 'photography'],
                ['Guests', 'Write the list of participants', 60, null],
                ['Guests', 'Send the invitations', 30, null],
                ['Guests', 'Prepare name tags, kits or giveaways', 21, 'souvenirs'],
                ['Guests', 'Confirm the final guest count', 7, null],
                ['Transportation', 'Arrange transportation', 21, 'transportation'],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::Milestone, 'Budget approved', 90],
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 45],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 30],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 7],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 5],
                [EventPlanMilestoneKind::Milestone, 'Technical run-through', 1],
            ],
            'budget' => [
                ['Venue', 'venues'], ['Catering', 'catering'], ['Sounds, lighting and screens', 'sounds-lights'], ['Host, speakers and entertainment', 'hosts-entertainment'],
                ['Stage and decorations', 'event-styling-florists'], ['Tables, chairs and equipment', 'rentals'], ['Coordination', 'event-coordinators'], ['Photo and video', 'photography'],
                ['Kits and giveaways', 'souvenirs'], ['Transportation', 'transportation'], ['Permits and fees', null], ['Extra for the unexpected', null],
            ],
        ],
        'other' => [
            'tasks' => [
                ['Venue', 'Choose the venue', 90, 'venues'],
                ['Food', 'Choose a caterer or plan the food', 60, 'catering'],
                ['Decor', 'Plan the decorations', 45, 'event-styling-florists'],
                ['Decor', 'Arrange tables, chairs and equipment', 30, 'rentals'],
                ['Program', 'Plan the program', 45, null],
                ['Program', 'Arrange sounds and lighting', 30, 'sounds-lights'],
                ['Photo and video', 'Choose a photographer', 45, 'photography'],
                ['Guests', 'Write the guest list', 60, null],
                ['Guests', 'Send the invitations', 30, null],
                ['Guests', 'Confirm the final guest count', 7, null],
            ],
            'milestones' => [
                [EventPlanMilestoneKind::SupplierDeadline, 'Main suppliers chosen', 45],
                [EventPlanMilestoneKind::Milestone, 'Invitations sent', 30],
                [EventPlanMilestoneKind::Milestone, 'Final guest count', 7],
                [EventPlanMilestoneKind::SupplierDeadline, 'Confirm times and details with every supplier', 5],
            ],
            'budget' => [
                ['Venue', 'venues'], ['Food and drinks', 'catering'], ['Decorations', 'event-styling-florists'], ['Tables, chairs and equipment', 'rentals'],
                ['Sounds and lighting', 'sounds-lights'], ['Photography', 'photography'], ['Invitations', null], ['Extra for the unexpected', null],
            ],
        ],
    ];

    /** @return array{tasks: list<array{string, string, int, ?string}>, milestones: list<array{EventPlanMilestoneKind, string, int}>, budget: list<array{string, ?string}>} */
    public static function for(string $eventType): array
    {
        $lists = EventPlanStarterList::query()->whereHas('eventType', fn ($type) => $type->where('slug', $eventType))->first()?->content;
        if ($lists === null) {
            return self::TYPES[$eventType] ?? self::TYPES['other'];
        }

        return [
            'tasks' => array_map(fn (array $row) => [$row['group'], $row['title'], (int) $row['days_before'], $row['supplier_category']], $lists['tasks']),
            'milestones' => array_map(fn (array $row) => [EventPlanMilestoneKind::from($row['kind']), $row['title'], (int) $row['days_before']], $lists['milestones']),
            'budget' => array_map(fn (array $row) => [$row['name'], $row['supplier_category']], $lists['budget']),
        ];
    }

    /**
     * The same lists with named fields, as an admin reads and saves them.
     *
     * @param  array{tasks: list<array{string, string, int, ?string}>, milestones: list<array{EventPlanMilestoneKind, string, int}>, budget: list<array{string, ?string}>}  $starter
     * @return array<string, list<array<string, mixed>>>
     */
    public static function toLists(array $starter): array
    {
        return [
            'tasks' => array_map(fn (array $row) => array_combine(['group', 'title', 'days_before', 'supplier_category'], $row), $starter['tasks']),
            'milestones' => array_map(fn (array $row) => ['kind' => $row[0]->value, 'title' => $row[1], 'days_before' => $row[2]], $starter['milestones']),
            'budget' => array_map(fn (array $row) => array_combine(['name', 'supplier_category'], $row), $starter['budget']),
        ];
    }

    /**
     * What the customer asked to start with. A service they did not pick takes its tasks and budget lines along;
     * "services" keeps only the tasks for services; "empty" starts without any list.
     *
     * @param  'full'|'services'|'empty'  $checklist
     * @param  list<string>|null  $services  supplier category slugs, or null for all
     * @return array{tasks: list<array{string, string, int, ?string}>, milestones: list<array{EventPlanMilestoneKind, string, int}>, budget: list<array{string, ?string}>}
     */
    public static function chosen(string $eventType, string $checklist, ?array $services): array
    {
        if ($checklist === 'empty') {
            return ['tasks' => [], 'milestones' => [], 'budget' => []];
        }
        $starter = self::for($eventType);
        $wanted = fn (?string $service): bool => $service === null || $services === null || in_array($service, $services, true);

        return [
            'tasks' => array_values(array_filter($starter['tasks'], fn (array $task) => $wanted($task[3]) && ($checklist !== 'services' || $task[3] !== null))),
            'milestones' => $starter['milestones'],
            'budget' => array_values(array_filter($starter['budget'], fn (array $line) => $wanted($line[1]))),
        ];
    }
}
