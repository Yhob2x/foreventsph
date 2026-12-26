<?php

namespace App\Enums;

/** What a ranking counts. Every one is recorded activity; there is no rating and no score. */
enum ContentMetric: string
{
    case ProfileViews = 'profile_views';
    case Inquiries = 'inquiries';
    case NewWork = 'new_work';
    case Searches = 'searches';
    case PortfolioViews = 'portfolio_views';
    case Published = 'published';

    public function label(): string
    {
        return match ($this) {
            self::ProfileViews => 'Profile views',
            self::Inquiries => 'Inquiries',
            self::NewWork => 'Days with new work',
            self::Searches => 'Searches',
            self::PortfolioViews => 'Portfolio photo views',
            self::Published => 'Date joined',
        };
    }

    /** In the sentence "Ranked by …" on the picture. */
    public function phrase(): string
    {
        return match ($this) {
            self::ProfileViews => 'profile views',
            self::Inquiries => 'number of people who sent an inquiry',
            self::NewWork => 'days with new work added',
            self::Searches => 'searches on foreventsPh',
            self::PortfolioViews => 'photo views',
            self::Published => 'date published',
        };
    }

    public function source(): string
    {
        return match ($this) {
            self::ProfileViews => 'Daily profile view counts (supplier_daily_stats)',
            self::Inquiries => 'Inquiries sent through foreventsPh (supplier_inquiries)',
            self::NewWork => 'Public portfolio photos and videos (portfolio_items)',
            self::Searches => 'Search log (search_logs)',
            self::PortfolioViews => 'Photo view totals (portfolio_items)',
            self::Published => 'Publication dates of business profiles (suppliers)',
        };
    }

    public function calculation(): string
    {
        return match ($this) {
            self::ProfileViews => 'Sum of daily profile views in the period. A visitor counts once per business and day; detected bots and the business\'s own team do not count, and visits from paid Featured places are subtracted.',
            self::Inquiries => 'Number of different people who sent the business an inquiry in the period. The same account, email address, mobile number or guest connection counts once. Spam and the business\'s own team do not count.',
            self::NewWork => 'Number of days in the period on which the business added a photo or video that is public now. Many uploads on one day count as one day.',
            self::Searches => 'Number of searches in the period that asked for the service, by filter or by words.',
            self::PortfolioViews => 'Sum of the views of the album\'s public photos since they were published. A visitor counts once per photo and day. Views are kept as a total, so they cannot be limited to a period.',
            self::Published => 'Businesses first published in the period, newest first. This is a list, not a ranking.',
        };
    }
}
