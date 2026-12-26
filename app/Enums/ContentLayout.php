<?php

namespace App\Enums;

/** The drawn layouts of the Content Studio. A layout fits the kinds of data named in shapes(). */
enum ContentLayout: string
{
    case EditorialRanking = 'editorial_ranking';
    case SupplierSpotlight = 'supplier_spotlight';
    case FeaturedPortfolio = 'featured_portfolio';
    case MarketplaceStatistics = 'marketplace_statistics';
    case CategoryHighlight = 'category_highlight';
    case LocationHighlight = 'location_highlight';
    case EventTips = 'event_tips';
    case Announcement = 'announcement';
    case PromotionalBanner = 'promotional_banner';
    case EducationalCarousel = 'educational_carousel';

    /** @return list<string> kinds of data, see ContentType::shape() */
    public function shapes(): array
    {
        return match ($this) {
            self::EditorialRanking => ['ranking'],
            self::SupplierSpotlight => ['supplier'],
            self::FeaturedPortfolio => ['supplier'],
            self::MarketplaceStatistics => ['stats'],
            self::CategoryHighlight => ['category'],
            self::LocationHighlight => ['location'],
            self::EventTips, self::EducationalCarousel => ['points'],
            self::Announcement => ['message'],
            self::PromotionalBanner => ['message', 'category', 'location'],
        };
    }

    /** @return list<PromoRatio> */
    public function ratios(): array
    {
        return $this === self::EducationalCarousel ? [PromoRatio::Square] : PromoRatio::cases();
    }

    /** Photos the layout has room for. */
    public function photos(): int
    {
        return match ($this) {
            self::FeaturedPortfolio, self::CategoryHighlight => 3,
            self::SupplierSpotlight, self::LocationHighlight, self::Announcement, self::PromotionalBanner => 1,
            default => 0,
        };
    }

    /** Text fields the layout draws. @return list<string> */
    public function fields(): array
    {
        return ['headline', 'subtitle', ...match ($this) {
            self::EditorialRanking, self::MarketplaceStatistics => [],
            self::EventTips => ['points'],
            self::EducationalCarousel => ['points', 'cta'],
            self::PromotionalBanner => ['description', 'cta'],
            default => ['description'],
        }, 'footer'];
    }

    /** Parts an admin can leave out. The line that says how something was counted is never one of them. @return array<string, string> */
    public function sections(): array
    {
        return match ($this) {
            self::EditorialRanking => ['category' => 'Service of each supplier', 'town' => 'Town of each supplier'],
            self::SupplierSpotlight => ['logo' => 'Logo', 'intro' => 'Introduction from the profile', 'services' => 'Services', 'url' => 'Profile address'],
            self::FeaturedPortfolio => ['url' => 'Profile address'],
            self::CategoryHighlight, self::LocationHighlight => ['count' => 'Number of suppliers', 'lines' => 'List'],
            self::Announcement, self::PromotionalBanner, self::EventTips, self::EducationalCarousel => ['url' => 'Website address'],
            self::MarketplaceStatistics => [],
        };
    }
}
