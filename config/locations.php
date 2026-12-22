<?php

return [
    /*
    | Market scope (MASTER_BLUEPRINT §1.3): Kabankalan City first, then Negros-wide.
    | Only these provinces are imported from the official PSGC datafile.
    */
    'provinces' => ['Negros Occidental', 'Negros Oriental'],

    /*
    | Independent cities (e.g. highly urbanized cities) are coded outside any province in
    | PSGC. Map them, by a lowercase fragment of their PSGC name, to the province they sit in
    | geographically so "covers the whole province" search works (§7.3).
    */
    'independent_cities' => [
        'bacolod' => 'Negros Occidental',
    ],

    /*
    | Slugs of locations active at launch. Every other row is imported inactive and is
    | activated by an admin when the validation gate is met (OD-19).
    */
    'launch_active_slugs' => ['kabankalan-city'],

    'data_file' => database_path('seeders/data/psgc-negros.csv'),
];
