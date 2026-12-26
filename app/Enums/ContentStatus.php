<?php

namespace App\Enums;

/** Where a social media post stands in the Content Studio (WP-9.19). */
enum ContentStatus: string
{
    /** Made from recorded data, not changed yet. */
    case Generated = 'generated';
    /** Changed by an admin after that. */
    case Draft = 'draft';
    case InReview = 'in_review';
    case Approved = 'approved';
    /** Approved, with a planned date. Nothing is posted automatically. */
    case Scheduled = 'scheduled';
    case Published = 'published';
    case Archived = 'archived';

    /** Texts, design and data can still change. */
    public const EDITABLE = [self::Generated, self::Draft, self::InReview];

    /** The pictures are frozen and can be downloaded. */
    public const FROZEN = [self::Approved, self::Scheduled, self::Published];

    public function isEditable(): bool
    {
        return in_array($this, self::EDITABLE, true);
    }

    public function isFrozen(): bool
    {
        return in_array($this, self::FROZEN, true);
    }
}
