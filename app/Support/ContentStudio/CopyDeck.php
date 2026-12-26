<?php

namespace App\Support\ContentStudio;

use App\Enums\ContentMetric;
use App\Enums\ContentType;
use App\Services\EventPlans\EventPlanStarter;

/**
 * Starting texts of a post, all editable. General planning advice and what the site does today: no figures, prices or
 * events are made up here. Announcements and new features start empty.
 */
final class CopyDeck
{
    public const FOOTER = 'Discover event suppliers on foreventsPh';

    /**
     * @param  array<string, mixed>  $payload  the data snapshot
     * @param  array<string, mixed>  $filters
     * @return array{headline: string, subtitle: string, description: string, points: list<string>, cta: string, footer: string}
     */
    public static function for(ContentType $type, array $payload, array $filters): array
    {
        [$headline, $subtitle, $rest] = match ($payload['shape']) {
            'ranking' => self::ranking($type, $payload, $filters),
            'stats' => ['foreventsPh in numbers', implode(' · ', array_filter([$payload['location'], $payload['period']['label']])), []],
            'supplier' => self::supplier($type, $payload),
            'category' => ['Looking for '.mb_strtolower($payload['name']).'?', $payload['location'] ?? 'Negros', ['description' => 'See their work, services and starting prices, then send a message.']],
            'location' => ['Planning an event here?', 'Services you can find in '.$payload['name'], ['description' => 'Browse by service, look at real work and message suppliers.']],
            default => self::text($type, $filters),
        };

        return ['headline' => $headline, 'subtitle' => $subtitle] + $rest + ['description' => '', 'points' => [], 'cta' => '', 'footer' => self::FOOTER];
    }

    /** @return array{string, string, array<string, mixed>} */
    private static function ranking(ContentType $type, array $payload, array $filters): array
    {
        $what = $payload['category'] === null ? 'event suppliers' : mb_strtolower($payload['category']).' suppliers';
        $metric = ContentMetric::tryFrom($filters['metric'] ?? '') ?? $type->metrics()[0];
        $byMetric = match ($metric) {
            ContentMetric::Inquiries => 'Most inquired-about '.$what,
            ContentMetric::NewWork => 'Most active '.$what,
            default => 'Most viewed '.$what,
        };
        $headline = match ($type) {
            // "Top" alone would sound like a rating, so the headline names what was counted.
            ContentType::TopSuppliers => $byMetric,
            ContentType::TrendingSuppliers => 'Trending '.$what,
            ContentType::NewSuppliers => 'New '.$what,
            ContentType::PopularServices => match ($metric) {
                ContentMetric::Inquiries => 'Most inquired-about event services', ContentMetric::ProfileViews => 'Most viewed event services', default => 'Most searched event services',
            },
            ContentType::TrendingCategories => 'Trending event services',
            ContentType::MostViewedPortfolios => 'Most viewed portfolios',
            default => $byMetric,
        };

        return [$headline, implode(' · ', array_filter([$payload['location'] ?? 'Negros', $payload['period']['label'] ?? null])), []];
    }

    /** @return array{string, string, array<string, mixed>} */
    private static function supplier(ContentType $type, array $payload): array
    {
        return [match ($type) {
            ContentType::SupplierOfTheMonth => 'Supplier of the month',
            // "Featured" is the paid place on foreventsPh.
            ContentType::FeaturedPortfolio => 'Portfolio spotlight',
            ContentType::FeaturedService => 'Service spotlight',
            ContentType::NewlyVerified => 'Newly verified',
            default => 'Supplier spotlight',
        }, match ($type) {
            ContentType::FeaturedPortfolio, ContentType::FeaturedService => $payload['item'] ?? '',
            ContentType::SupplierOfTheMonth => $payload['month'],
            default => '',
        }, []];
    }

    /** @return array{string, string, array<string, mixed>} */
    private static function text(ContentType $type, array $filters): array
    {
        return match ($type) {
            ContentType::PlanningTips => ['Plan your event with less stress', 'Steps that help with any celebration', ['points' => [
                'Decide what the event must have, and what would only be nice to have.',
                'Set the date and an estimated guest count before you look for a venue.',
                'Write down a total budget and keep part of it for surprises.',
                'Look at the past work of each supplier, not only one photo.',
                'Ask what is included in the price, and get it in writing.',
                'Confirm times and contact persons with everyone in the last two weeks.',
            ], 'cta' => 'Find suppliers on foreventsPh']],
            ContentType::WeddingGuide => ['Preparing for your wedding', 'What to settle first', ['points' => [
                'Ask your church, officiant or civil registrar what the ceremony requires.',
                'Choose the venue and date together, because one decides the other.',
                'Book the suppliers who take only one event a day early.',
                'Schedule a makeup trial and a food tasting before you decide.',
                'Send invitations with a date by which guests should reply.',
                'Give one person the program and the supplier contacts for the day.',
            ], 'cta' => 'Find wedding suppliers']],
            ContentType::BirthdayGuide => ['Planning a birthday party', 'A simple order that works', ['points' => [
                'Start with the guest list. It decides the venue and the food.',
                'Pick one theme or color, so decorations are easy to choose.',
                'Match the program to the age of the guests.',
                'Order the cake early and agree on the pick-up or delivery time.',
                'Plan where children can play and who watches them.',
                'Take the family photo before the food is served.',
            ], 'cta' => 'Find party suppliers']],
            ContentType::GraduationGuide => ['Celebrating a graduation', 'Get ready before the ceremony day', ['points' => [
                'Check the ceremony date and time with the school first.',
                'Many families celebrate in the same weeks, so book early.',
                'Decide between a meal at home, a restaurant and a rented place.',
                'Ask guests about food they cannot eat.',
                'Prepare a short program: a welcome, a message and a prayer or toast.',
                'Take portraits before the ceremony, while everyone is ready.',
            ], 'cta' => 'Find suppliers for the day']],
            ContentType::QuestionsToAsk => ['Before you book a supplier', 'Questions worth asking', ['points' => [
                'Are you available on my date, and for how many hours?',
                'What exactly is included in this price?',
                'Can I see photos of a complete event you worked on?',
                'How much is the down payment, and when is the rest due?',
                'What happens if the date changes or the event is cancelled?',
                'Who will be there on the day, and how can I reach them?',
            ], 'cta' => 'Ask suppliers on foreventsPh']],
            ContentType::BudgetTips => ['Keep your event on budget', 'Decide before you spend', ['points' => [
                'Write the total first, then divide it. Not the other way around.',
                'Put the things guests will remember at the top of the list.',
                'Ask for the price per head and the smallest guest count.',
                'Ask about transport, overtime and corkage fees before you sign.',
                'Write down every down payment and the date the rest is due.',
                'Keep some money aside for costs nobody expected.',
            ], 'cta' => 'Compare starting prices']],
            // The planner's own list, longest lead time first: the same tasks a new plan starts with.
            ContentType::EventChecklist => ['Event preparation checklist', 'From the foreventsPh event planner', ['points' => collect(EventPlanStarter::for($filters['event'] ?? 'other')['tasks'])
                ->sortByDesc(fn (array $task) => $task[2])->map(fn (array $task) => $task[1])->filter(fn (string $title) => mb_strlen($title) <= ContentDesign::POINT_LENGTH)
                ->take(ContentDesign::MAX_POINTS)->values()->all(), 'cta' => 'Plan your event on foreventsPh']],
            ContentType::WhatIs => ['What is foreventsPh?', 'One place to find event suppliers in Negros', ['points' => [
                'See photos of real work from local event suppliers.',
                'Browse by service, town and type of event.',
                'Read what each supplier offers and their starting prices.',
                'Message a supplier without paying foreventsPh.',
                'Keep your tasks, budget and guests in the event planner.',
            ], 'cta' => 'Visit foreventsPh']],
            ContentType::FindSuppliers => ['How to find a supplier', 'On foreventsPh', ['points' => [
                'Open foreventsPh and type the service you need.',
                'Choose your town and your type of event.',
                'Look through the photos and open the profiles you like.',
                'Compare services, packages and starting prices.',
                'Save your choices and send each one a message.',
            ], 'cta' => 'Start your search']],
            ContentType::DiscoverServices => ['Discover event services', 'Not sure what you need yet?', ['points' => [
                'Scroll through photos of real events for ideas.',
                'Open a photo to see who made it.',
                'Use the service list to see everything an event may need.',
                'Follow a sample event plan and change it to fit yours.',
            ], 'cta' => 'Look for ideas']],
            ContentType::ContactSuppliers => ['How to contact a supplier', 'It takes a few minutes', ['points' => [
                'Open the supplier\'s profile and choose to send an inquiry.',
                'Write your date, place and estimated number of guests.',
                'Say what you need and ask what is included.',
                'Read the answer, then agree on details directly with the supplier.',
            ], 'cta' => 'Send your first inquiry']],
            ContentType::WhyJoin => ['Do you work in events?', 'Show your work on foreventsPh', ['points' => [
                'Create a free profile with your photos and services.',
                'Let customers in Negros find you by service and town.',
                'Receive inquiries with the date, place and guest count.',
                'Send quotations and answer customers from one page.',
                'Ask for verification, so customers know the business is real.',
            ], 'cta' => 'Add your business']],
            ContentType::Milestone => ['Thank you for being part of it', 'foreventsPh milestone', ['description' => 'To the suppliers who share their work and the people who plan with them: thank you.']],
            ContentType::SeasonWeddings => ['Planning a wedding?', 'Find your suppliers early', ['description' => 'Look through real weddings and message the suppliers whose work you like.', 'cta' => 'Find wedding suppliers']],
            ContentType::SeasonBirthdays => ['A birthday is coming up?', 'Cakes, food, venues and more', ['description' => 'Find people near you who can help with the party.', 'cta' => 'Find party suppliers']],
            ContentType::SeasonGraduations => ['Graduation season', 'Celebrate the hard work', ['description' => 'Find food, photos and a place for the celebration.', 'cta' => 'Plan the celebration']],
            ContentType::SeasonCorporate => ['Planning a company event?', 'From meetings to year-end parties', ['description' => 'Find venues, catering, sounds and hosts in one place.', 'cta' => 'Find event suppliers']],
            ContentType::SeasonHolidays => ['Getting together for the holidays?', 'Plan the gathering early', ['description' => 'Find food, venues and entertainment for family and company parties.', 'cta' => 'Find holiday suppliers']],
            ContentType::SeasonFestivals => ['Fiesta season', 'Get your event ready', ['description' => 'Find sounds, lights, food and decorations from suppliers in Negros.', 'cta' => 'Find suppliers']],
            ContentType::SeasonLocal => ['Celebrating in your town?', 'Work with suppliers near you', ['description' => 'See who offers event services in your town and message them.', 'cta' => 'Find suppliers near you']],
            default => ['', '', []],
        };
    }
}
