<?php

/** Premium designs shaped around one trade or offer. */
return [
    'premium-trade-tasting-menu' => [
        'name' => 'Tasting Menu',
        'description' => 'A refined menu card over your food photo, with your courses listed one by one.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'package', 'composition' => 'tasting_menu',
        'look' => ['paper' => '#FBF7EE', 'ink' => '#2A2A22', 'muted' => '#625D50', 'accent' => '#9A6B2F', 'soft' => '#2F3A2C', 'font' => 'Italiana-Regular'],
        'copy' => [
            'headline' => 'A table worth remembering', 'subline' => 'A menu for your guests, prepared by {name}.',
            'details' => ['Welcome drinks', 'Soup and salad', 'Main course', 'Rice and sides', 'Dessert'], 'cta' => 'Ask about our menu',
        ],
        'categories' => ['catering'],
    ],
    'premium-trade-holiday-table' => [
        'name' => 'Holiday Table',
        'description' => 'A festive menu card in deep red and gold for December gatherings.',
        'tier' => 'premium', 'collection' => 'seasons', 'purpose' => 'seasonal', 'composition' => 'tasting_menu',
        'look' => ['paper' => '#5E1220', 'ink' => '#FFF6E6', 'muted' => '#EBD3C4', 'accent' => '#E7BE6B', 'soft' => '#173227', 'font' => 'GreatVibes-Regular'],
        'copy' => [
            'headline' => 'Gather for Christmas', 'subline' => 'Holiday food for family and company parties.',
            'details' => ['Holiday roast', 'Pasta or noodles', 'Party trays', 'Something sweet'], 'cta' => 'Plan your holiday menu',
        ],
        'categories' => ['catering', 'cakes-desserts'],
        'available_from' => '2026-11-01', 'available_until' => '2026-12-31', 'repeats_yearly' => true,
    ],
    'premium-trade-run-of-show' => [
        'name' => 'Run of Show',
        'description' => 'Your event flow as a winding path with a numbered stop for each part.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'service', 'composition' => 'run_of_show',
        'look' => ['paper' => '#FFFDF9', 'ink' => '#26303B', 'muted' => '#5C6570', 'accent' => '#C2563A', 'soft' => '#F6E7DC', 'font' => 'DMSerifDisplay-Regular'],
        'copy' => [
            'headline' => 'Every part of your day, in order', 'subline' => 'You enjoy the celebration. We watch the program.',
            'details' => ['Planning meeting', 'Supplier coordination', 'Venue preparation', 'Program and guests', 'Closing and pack-up'], 'cta' => 'Plan with us',
        ],
        'categories' => ['event-coordinators'],
    ],
    'premium-trade-booking-steps' => [
        'name' => 'Booking Steps',
        'description' => 'A bold zigzag guide that shows clients how to book you.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'booking', 'composition' => 'run_of_show',
        'look' => ['paper' => '#14213D', 'ink' => '#FFFFFF', 'muted' => '#C6CEDE', 'accent' => '#FCA311', 'soft' => '#1F3157', 'font' => 'Anton-Regular'],
        'copy' => [
            'headline' => 'How to book us', 'subline' => 'Clear steps from your first message to your event day.',
            'details' => ['Send us your date', 'Tell us what you need', 'Get your quotation', 'Confirm your booking'], 'cta' => 'Start with a message',
        ],
    ],
    'premium-trade-neon-stage' => [
        'name' => 'Neon Stage',
        'description' => 'A glowing neon sign under stage lights for sound and light providers.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'service', 'composition' => 'neon_stage',
        'look' => ['paper' => '#0B0A1C', 'ink' => '#F4F3FF', 'muted' => '#B9B6D6', 'accent' => '#FF3DA5', 'soft' => '#2FD9F4', 'font' => 'Monoton-Regular'],
        'copy' => ['headline' => 'Feel the sound', 'subline' => 'Sound and lights for parties, programs and concerts.', 'cta' => 'Ask for a setup'],
        'categories' => ['sounds-lights'],
    ],
    'premium-trade-marquee' => [
        'name' => 'Marquee Act',
        'description' => 'A theatre front with curtains, bulbs and your act in big letters.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'booking', 'composition' => 'marquee_act',
        'look' => ['paper' => '#6B0F1A', 'ink' => '#FFF7E8', 'muted' => '#F0D2C4', 'accent' => '#F2B632', 'soft' => '#FFF9EA', 'font' => 'Anton-Regular'],
        'copy' => ['headline' => 'Now taking the stage', 'subline' => 'Hosting and live entertainment for your celebration.', 'cta' => 'Book the act'],
        'categories' => ['hosts-entertainment'],
    ],
    'premium-trade-rental-catalogue' => [
        'name' => 'Rental Catalogue',
        'description' => 'A clean product sheet with four photos and a numbered item list.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'package', 'composition' => 'catalogue_sheet',
        'look' => ['paper' => '#FFFFFF', 'ink' => '#1C2321', 'muted' => '#59625E', 'accent' => '#0F766E', 'soft' => '#DCEBE7', 'font' => 'Poppins-SemiBold'],
        'copy' => [
            'headline' => 'Everything for the setup', 'subline' => 'Rent what your event needs from one place.',
            'details' => ['Tables and chairs', 'Tents and canopies', 'Linens and covers', 'Plates and glassware', 'Delivery and pick-up'], 'cta' => 'Check your date',
        ],
        'categories' => ['rentals'],
    ],
    'premium-trade-gear-list' => [
        'name' => 'Gear List',
        'description' => 'A dark technical sheet for equipment, with grid lines and camera marks on the photos.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'service', 'composition' => 'catalogue_sheet',
        'look' => ['paper' => '#0F1720', 'ink' => '#F2F7FA', 'muted' => '#AEBFCB', 'accent' => '#C8F23C', 'soft' => '#24384A', 'font' => 'Anton-Regular'],
        'copy' => [
            'headline' => 'The gear behind your event', 'subline' => 'What we bring and set up for you.',
            'details' => ['Speakers and mixer', 'Wireless microphones', 'Stage lighting', 'Screen and projector'], 'cta' => 'Ask what is included',
        ],
        'categories' => ['sounds-lights', 'rentals', 'videography'],
    ],
    'premium-trade-fleet-sheet' => [
        'name' => 'Fleet Sheet',
        'description' => 'A navy product sheet with four vehicle photos and a list of what you drive.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'service', 'composition' => 'catalogue_sheet',
        'look' => ['paper' => '#F4F7FA', 'ink' => '#10233A', 'muted' => '#4B5D70', 'accent' => '#C9821A', 'soft' => '#DDE6EF', 'font' => 'Anton-Regular'],
        'copy' => [
            'headline' => 'Get everyone there', 'subline' => 'Vehicles for the couple, the family and your guests.',
            'details' => ['Bridal car', 'Vans', 'Coaster or bus', 'Pick-up and drop-off'], 'cta' => 'Ask about your date',
        ],
        'categories' => ['transportation'],
    ],
    'premium-trade-gift-tags' => [
        'name' => 'Gift Tags',
        'description' => 'Your souvenirs shown as paper tags hanging from a cord.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'service', 'composition' => 'gift_tag',
        'look' => ['paper' => '#E9D8BF', 'ink' => '#3B2A1E', 'muted' => '#5F4A39', 'accent' => '#A63D2F', 'soft' => '#F7EFE2', 'font' => 'DMSerifDisplay-Italic'],
        'copy' => ['headline' => 'Little gifts, warm thanks', 'subline' => 'Souvenirs and giveaways your guests can take home.', 'cta' => 'See your options'],
        'categories' => ['souvenirs'],
    ],
    'premium-trade-christmas-tags' => [
        'name' => 'Christmas Giveaways',
        'description' => 'Hanging gift tags on evergreen for Christmas giveaways and party favors.',
        'tier' => 'premium', 'collection' => 'seasons', 'purpose' => 'seasonal', 'composition' => 'gift_tag',
        'look' => ['paper' => '#12392F', 'ink' => '#FFF8EA', 'muted' => '#D3E0D5', 'accent' => '#E9B949', 'soft' => '#FBF3E2', 'font' => 'GreatVibes-Regular'],
        'copy' => ['headline' => 'Wrapped with joy', 'subline' => 'Christmas giveaways for family, friends and co-workers.', 'cta' => 'Order for Christmas'],
        'categories' => ['souvenirs', 'cakes-desserts'],
        'available_from' => '2026-10-15', 'available_until' => '2026-12-25', 'repeats_yearly' => true,
    ],
    'premium-trade-dessert-table' => [
        'name' => 'Dessert Table',
        'description' => 'A playful dessert table with icing, sprinkles and your cakes on stands.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'service', 'composition' => 'dessert_table',
        'look' => ['paper' => '#FFF1EC', 'ink' => '#4A1F2D', 'muted' => '#75505B', 'accent' => '#D6336C', 'soft' => '#FFD3DA', 'font' => 'AbrilFatface-Regular'],
        'copy' => ['headline' => 'Save room for something sweet', 'subline' => 'Cakes and desserts made for your celebration.', 'cta' => 'Order your cake'],
        'categories' => ['cakes-desserts'],
    ],
    'premium-trade-black-label' => [
        'name' => 'Black Label Package',
        'description' => 'A black and gold package presentation with inclusions and your price.',
        'tier' => 'premium', 'collection' => 'signature', 'purpose' => 'package', 'composition' => 'luxe_package',
        'look' => ['paper' => '#12110F', 'ink' => '#FAF5EA', 'muted' => '#CBC3B3', 'accent' => '#D4AF6A', 'soft' => '#2B2721', 'font' => 'Marcellus-Regular'],
        'copy' => [
            'headline' => 'The complete celebration', 'subline' => 'One package, prepared with care by {name}.',
            'details' => ['Planning and consultation', 'Full event-day service', 'Setup and pack-up', 'Support before the event'], 'cta' => 'Ask for the package',
        ],
    ],
    'premium-trade-wedding-suite' => [
        'name' => 'Wedding Suite',
        'description' => 'A romantic arch and script design for a wedding package.',
        'tier' => 'premium', 'collection' => 'editorial', 'purpose' => 'package', 'composition' => 'luxe_package',
        'look' => ['paper' => '#2B1B2E', 'ink' => '#FFF6F2', 'muted' => '#DCC8D3', 'accent' => '#EBB8A6', 'soft' => '#46304A', 'font' => 'GreatVibes-Regular'],
        'copy' => [
            'headline' => 'From vows to last dance', 'subline' => 'A wedding package for your whole day.',
            'details' => ['Preparation', 'Ceremony', 'Reception', 'After the event'], 'cta' => 'Tell us your date',
        ],
        'categories' => ['photography', 'videography', 'venues', 'event-coordinators', 'event-styling-florists', 'hair-makeup'],
    ],
];
