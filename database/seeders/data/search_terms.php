<?php

/**
 * The search dictionary a new database starts with (WP-9.8): kind => [what it means => [what customers type]].
 * Inserted once by the migration that creates `search_terms`; admins change it afterwards under Admin → Search words,
 * so editing this file does not change an existing database.
 *
 * - alias: read as the other words instead ("make up" is "makeup").
 * - synonym: also means the other words; the typed word still counts ("food" is catering).
 * - correction: a spelling mistake; the customer is told ("Showing results for …").
 *
 * What it means must use words of a category, a category detail, an event type or a place.
 */
return [
    'alias' => [
        'makeup' => ['make up', 'hmua', 'mua', 'make up artist'],
        'hair makeup' => ['hair stylist', 'hairstylist', 'hairdresser', 'hair and makeup artist'],
        'photo booth' => ['photobooth', 'photo-booth'],
        'debut' => ['18th birthday', 'eighteenth birthday'],
        'venue' => ['events place', 'party place', 'event hall', 'reception hall', 'function room'],
        'kids' => ['kiddie'],
        'band' => ['banda'],
        'photography' => ['photo coverage', 'photo shoot', 'photoshoot', 'take picture', 'take photo', 'kuha ng litrato'],
        'videography' => ['video coverage', 'take video'],
        'catering' => ['food catering', 'food supplier', 'food service', 'food provider'],
        // "Someone who decorates wedding venues" asks for the stylist, not for the venue.
        'event styling' => ['venue styling', 'venue decoration', 'venue decorator', 'venue stylist', 'decorate venue', 'wedding styling', 'wedding stylist', 'event decorator', 'event decoration', 'party decoration'],
        'sounds lights' => ['lights and sounds', 'light and sound', 'sound system rental'],
        'host' => ['master of ceremony', 'tagapagdaloy'],
        'tables and chairs' => ['mesa at upuan', 'upuan', 'silya', 'lamesa', 'monobloc'],
        'gowns attire' => ['gown rental', 'barong rental', 'suit rental'],
    ],
    'synonym' => [
        'catering' => ['food', 'caterer', 'pagkain', 'pagkaon', 'kaon', 'kainan', 'handa', 'handaan', 'luto', 'tagaluto', 'kusinero', 'putahe', 'menu'],
        'photographer' => ['litratista', 'litrato', 'retrato', 'laragway', 'potograpo', 'pictorial', 'picture', 'portrait', 'prenup', 'prenuptial'],
        'videographer' => ['cinematographer', 'cinematography', 'film', 'sde'],
        'florist' => ['flower', 'bulaklak', 'bulak', 'bouquet'],
        'styling' => ['decorator', 'decoration', 'decorate', 'decorating', 'decor', 'dekorasyon', 'palamuti', 'stylist', 'balloon', 'lobo'],
        'coordinator' => ['planner', 'organizer', 'organiser', 'planning', 'coordination', 'tagaplano'],
        'venue' => ['place', 'lugar', 'bulwagan', 'hall'],
        'sounds' => ['audio', 'speaker', 'tunog', 'karaoke'],
        'lights' => ['ilaw'],
        'entertainment' => ['singer', 'musician', 'performer', 'mang-aawit'],
        'entertainment sounds' => ['music', 'musika', 'tugtugan', 'tugtog'],
        'cakes' => ['keyk', 'pastry', 'baker', 'bakery'],
        'dessert' => ['kakanin', 'panghimagas', 'sweets'],
        'rental' => ['paupahan', 'arkila', 'upa'],
        'souvenir' => ['giveaway', 'regalo', 'token', 'keepsake'],
        'transportation' => ['sasakyan', 'transport', 'vehicle', 'shuttle'],
        'wedding' => ['kasal', 'kasalan', 'bridal', 'nuptial'],
        'birthday' => ['kaarawan', 'kaadlawan', 'bertdey', 'bday'],
        'christening' => ['binyag', 'bunyag', 'baptism', 'baptismal', 'binyagan'],
        'debut' => ['debutante'],
    ],
    'correction' => [
        'photography' => ['photograpy', 'potography', 'photografy'],
        'videographer' => ['videografer', 'bidyograper'],
        'catering' => ['caterng', 'keytering'],
        'event styling' => ['eventstyling'],
    ],
];
