<?php

namespace App\Enums;

/** How a dictionary entry changes a search (WP-9.8). */
enum SearchTermKind: string
{
    /** Also means the other words; the typed word still counts. */
    case Synonym = 'synonym';
    /** Read as the other words instead. */
    case Alias = 'alias';
    /** A spelling mistake: read as the other words, and the customer is told. */
    case Correction = 'correction';
}
