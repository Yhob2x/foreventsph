<?php

/** The free templates. Copy says nothing a supplier may not be able to stand behind: no prices, numbers or claims. */
$look = fn (string $paper, string $ink, string $muted, string $accent, string $soft, string $font) => compact('paper', 'ink', 'muted', 'accent', 'soft', 'font');

return [
    // Essentials
    'free-hello' => [
        'name' => 'Hello there',
        'description' => 'Introduce your business with one photo in an arch and a few friendly lines.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'introduction', 'composition' => 'intro_card',
        'look' => $look('#FFFFFF', '#14213D', '#4A5672', '#0057FF', '#DCE8FF', 'Poppins-SemiBold'),
        'copy' => [
            'headline' => 'Hello, we are {name}',
            'subline' => 'Here to help with your next event',
            'body' => 'Tell us about your celebration and we will talk through what you need.',
            'cta' => 'Send us a message',
        ],
    ],
    'free-gallery-frame' => [
        'name' => 'On the wall',
        'description' => 'One photo of your work, matted and framed like a gallery print.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'portfolio', 'composition' => 'photo_frame',
        'look' => $look('#EFEAE1', '#2B2622', '#655C52', '#A4583A', '#FFFFFF', 'DMSerifDisplay-Regular'),
        'copy' => ['headline' => 'A look at our work', 'subline' => 'Real moments from events we have been part of.'],
    ],
    'free-photo-mosaic' => [
        'name' => 'Photo mosaic',
        'description' => 'Up to four photos edge to edge around one color tile for your message.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'portfolio', 'composition' => 'photo_grid',
        'look' => $look('#FFFFFF', '#12312B', '#4B625C', '#0F5C4D', '#D5E9E2', 'Poppins-SemiBold'),
        'copy' => ['headline' => 'See what we do', 'subline' => 'A few favorites from our portfolio. Visit our profile for more.'],
    ],
    'free-service-spotlight' => [
        'name' => 'Service spotlight',
        'description' => 'Put one service in front with a photo, a short description and your price.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'service', 'composition' => 'service_spotlight',
        'look' => $look('#FFFBF5', '#2A1B3D', '#5F5270', '#F26B3A', '#FFE0D1', 'Poppins-SemiBold'),
        'copy' => [
            'headline' => 'Let us take care of it',
            'subline' => '{category} for your event',
            'body' => 'Send us your date and place, and we will tell you how we can help.',
            'cta' => 'Ask about this service',
        ],
    ],
    'free-now-booking' => [
        'name' => 'Now booking',
        'description' => 'A wall calendar that tells people you are open for bookings.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'booking', 'composition' => 'booking_notice',
        'look' => $look('#FFFFFF', '#1D2B2A', '#52625F', '#0B7A75', '#D8EDEA', 'Anton-Regular'),
        'copy' => ['headline' => 'Now accepting bookings', 'subline' => 'Planning an event? Send us your date and we will check it for you.', 'cta' => 'Message us your date'],
    ],
    'free-package-ticket' => [
        'name' => 'Package ticket',
        'description' => 'Your package on a ticket, with the price on top and the inclusions below.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'package', 'composition' => 'package_list',
        'look' => $look('#FFFFFF', '#1F2348', '#565B7C', '#4338CA', '#E3E4FB', 'DMSerifDisplay-Regular'),
        'copy' => ['headline' => 'Everything in one package', 'subline' => 'See what is included, then ask us anything.', 'cta' => 'Ask about this package'],
    ],
    'free-contact-card' => [
        'name' => 'Contact card',
        'description' => 'All your contact details in large, easy-to-read rows with a QR code.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'contact', 'composition' => 'contact_card',
        'look' => $look('#FFFFFF', '#20231D', '#565B52', '#1F3A5F', '#D9E3EF', 'Marcellus-Regular'),
        'copy' => ['headline' => 'Get in touch', 'subline' => 'Message us about your event. We are happy to answer your questions.'],
    ],
    'free-new-work' => [
        'name' => 'Fresh from our last event',
        'description' => 'Announce new work with one large photo and a second one laid over its corner.',
        'tier' => 'free', 'collection' => 'essentials', 'purpose' => 'new_work', 'composition' => 'new_work',
        'look' => $look('#FFFFFF', '#1B1B1B', '#5A5A5A', '#FFC93C', '#F1EEE6', 'AbrilFatface-Regular'),
        'copy' => ['headline' => 'New in our portfolio', 'subline' => 'Take a look at our newest work.'],
    ],

    // Made for your trade
    'free-planner-welcome' => [
        'name' => 'Planner welcome',
        'description' => 'A calm introduction for event coordinators and planners.',
        'tier' => 'free', 'collection' => 'trade-starters', 'purpose' => 'introduction', 'composition' => 'intro_card',
        'look' => $look('#F7F3EC', '#33402F', '#5C6555', '#B5654A', '#DFE5D3', 'DMSerifDisplay-Regular'),
        'copy' => [
            'headline' => 'You celebrate, we coordinate',
            'subline' => 'Event coordination in {location}',
            'body' => 'From the first plan to the last guest, we help keep your day on track.',
            'cta' => 'Tell us your plans',
        ],
        'categories' => ['event-coordinators'],
    ],
    'free-menu-board' => [
        'name' => 'Menu board',
        'description' => 'A printed-menu look for caterers, with your dishes listed beside a plated photo.',
        'tier' => 'free', 'collection' => 'trade-starters', 'purpose' => 'package', 'composition' => 'menu_board',
        'look' => $look('#FBF6EA', '#3A2417', '#6B5444', '#9C3D1F', '#EFE0C4', 'DMSerifDisplay-Regular'),
        'copy' => ['headline' => 'Good food for your guests', 'subline' => 'Catering for birthdays, weddings and family gatherings', 'cta' => 'Ask for our menu'],
        'categories' => ['catering'],
    ],
    'free-sweet-menu' => [
        'name' => 'Sweet menu',
        'description' => 'A soft pink menu for cakes, pastries and dessert tables.',
        'tier' => 'free', 'collection' => 'trade-starters', 'purpose' => 'package', 'composition' => 'menu_board',
        'look' => $look('#FFF5F6', '#4B1F33', '#7A4A5E', '#C2386B', '#FAD3DC', 'AbrilFatface-Regular'),
        'copy' => ['headline' => 'Something sweet for your day', 'subline' => 'Cakes and desserts made for your celebration', 'cta' => 'Ask about flavors'],
        'categories' => ['cakes-desserts'],
    ],
    'free-stage-lights' => [
        'name' => 'Stage lights',
        'description' => 'A loud poster with stage beams for sounds and lights providers.',
        'tier' => 'free', 'collection' => 'trade-starters', 'purpose' => 'service', 'composition' => 'stage_poster',
        'look' => $look('#0D1020', '#FFFFFF', '#B9C0DA', '#21D4FD', '#1C2340', 'Anton-Regular'),
        'copy' => ['headline' => 'Bring the party to life', 'subline' => 'Sounds and lights for your event', 'cta' => 'Ask about our setup'],
        'categories' => ['sounds-lights'],
    ],
    'free-mic-on' => [
        'name' => 'Mic on',
        'description' => 'A warm show poster for hosts, singers, bands and performers.',
        'tier' => 'free', 'collection' => 'trade-starters', 'purpose' => 'booking', 'composition' => 'stage_poster',
        'look' => $look('#2A0A18', '#FFF3E2', '#E0BFC0', '#FFB627', '#4B1630', 'AbrilFatface-Regular'),
        'copy' => ['headline' => 'Now taking bookings', 'subline' => 'Hosting and entertainment for your program', 'cta' => 'Check your date with us'],
        'categories' => ['hosts-entertainment'],
    ],
    'free-rental-ticket' => [
        'name' => 'Rental ticket',
        'description' => 'A bold yellow ticket that lists what customers can rent from you.',
        'tier' => 'free', 'collection' => 'trade-starters', 'purpose' => 'package', 'composition' => 'package_list',
        'look' => $look('#FFFFFF', '#1A1A1A', '#555555', '#1A1A1A', '#FFD21F', 'Anton-Regular'),
        'copy' => ['headline' => 'Rent it for your event', 'subline' => 'Tell us what you need and where to bring it.', 'cta' => 'Ask what is available'],
        'categories' => ['rentals'],
    ],
    'free-little-thanks' => [
        'name' => 'Little thanks',
        'description' => 'A photo mosaic in warm kraft tones for souvenirs and giveaways.',
        'tier' => 'free', 'collection' => 'trade-starters', 'purpose' => 'portfolio', 'composition' => 'photo_grid',
        'look' => $look('#FBF4E9', '#3B2A1E', '#6B5747', '#E9C9A0', '#F3E0C8', 'DMSerifDisplay-Italic'),
        'copy' => ['headline' => 'Small gifts for your guests', 'subline' => 'Souvenirs and giveaways for your celebration'],
        'categories' => ['souvenirs'],
    ],

    // Seasons
    'free-christmas-lights' => [
        'name' => 'Christmas lights',
        'description' => 'A Christmas greeting with string lights and a wreath around your photo.',
        'tier' => 'free', 'collection' => 'seasons', 'purpose' => 'seasonal', 'composition' => 'season_greeting',
        'look' => $look('#0E3B2E', '#FFF8E7', '#CFE0D3', '#E8B84A', '#1F6149', 'DMSerifDisplay-Regular'),
        'copy' => ['headline' => 'Merry Christmas from {name}', 'subline' => 'Planning a party or reunion this season? We would love to help.', 'cta' => 'Message us your date'],
        'available_from' => '2026-10-01', 'available_until' => '2027-01-06', 'repeats_yearly' => true,
    ],
    'free-valentines' => [
        'name' => 'With love',
        'description' => 'A soft red and pink greeting for Valentine\'s Day.',
        'tier' => 'free', 'collection' => 'seasons', 'purpose' => 'seasonal', 'composition' => 'season_greeting',
        'look' => $look('#FFF3F1', '#5A1026', '#7D4351', '#D6304F', '#FBC4C6', 'DMSerifDisplay-Italic'),
        'copy' => ['headline' => 'Celebrate love with us', 'subline' => 'For dinners, proposals and the days you want to remember', 'cta' => 'Plan it with us'],
        'available_from' => '2027-01-15', 'available_until' => '2027-02-15', 'repeats_yearly' => true,
    ],
    'free-fiesta' => [
        'name' => 'Fiesta flags',
        'description' => 'Bright banderitas for fiesta season and summer celebrations.',
        'tier' => 'free', 'collection' => 'seasons', 'purpose' => 'seasonal', 'composition' => 'season_greeting',
        'look' => $look('#FFF8DC', '#0B3C6F', '#1F6F78', '#E4482D', '#FFCB3D', 'Anton-Regular'),
        'copy' => ['headline' => 'Happy fiesta!', 'subline' => 'Celebrating with family and friends? Let us help you get ready.', 'cta' => 'Message us today'],
        'available_from' => '2027-04-01', 'available_until' => '2027-06-15', 'repeats_yearly' => true,
    ],
    'free-graduation' => [
        'name' => 'Graduation day',
        'description' => 'A navy and gold frame for graduation and moving-up celebrations.',
        'tier' => 'free', 'collection' => 'seasons', 'purpose' => 'seasonal', 'composition' => 'photo_frame',
        'look' => $look('#12224A', '#FFFFFF', '#CBD5EE', '#F2C14E', '#F7F3E6', 'Marcellus-Regular'),
        'copy' => ['headline' => 'Congratulations, graduates!', 'subline' => 'Celebrating a graduation? Tell us about your plans.'],
        'available_from' => '2027-03-15', 'available_until' => '2027-07-31', 'repeats_yearly' => true,
    ],
];
