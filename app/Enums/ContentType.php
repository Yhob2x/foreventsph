<?php

namespace App\Enums;

/** Kinds of posts the Content Studio can make (owner request 2026-12-27). */
enum ContentType: string
{
    // Marketplace
    case TopSuppliers = 'top_suppliers';
    case TrendingSuppliers = 'trending_suppliers';
    case PopularServices = 'popular_services';
    case TrendingCategories = 'trending_categories';
    case NewSuppliers = 'new_suppliers';
    case MostViewedSuppliers = 'most_viewed_suppliers';
    case MostViewedPortfolios = 'most_viewed_portfolios';
    case MostInquiredSuppliers = 'most_inquired_suppliers';
    case MostActiveSuppliers = 'most_active_suppliers';
    case MarketplaceStatistics = 'marketplace_statistics';
    // Supplier promotion
    case SupplierSpotlight = 'supplier_spotlight';
    case SupplierOfTheMonth = 'supplier_of_the_month';
    case FeaturedPortfolio = 'featured_portfolio';
    case FeaturedService = 'featured_service';
    case NewlyVerified = 'newly_verified';
    case CategoryHighlight = 'category_highlight';
    case LocationHighlight = 'location_highlight';
    // Customer education
    case PlanningTips = 'planning_tips';
    case WeddingGuide = 'wedding_guide';
    case BirthdayGuide = 'birthday_guide';
    case GraduationGuide = 'graduation_guide';
    case QuestionsToAsk = 'questions_to_ask';
    case BudgetTips = 'budget_tips';
    case EventChecklist = 'event_checklist';
    // About foreventsPh
    case WhatIs = 'what_is';
    case FindSuppliers = 'find_suppliers';
    case DiscoverServices = 'discover_services';
    case ContactSuppliers = 'contact_suppliers';
    case WhyJoin = 'why_join';
    case Announcement = 'announcement';
    case NewFeature = 'new_feature';
    case Milestone = 'milestone';
    // Seasonal
    case SeasonWeddings = 'season_weddings';
    case SeasonBirthdays = 'season_birthdays';
    case SeasonGraduations = 'season_graduations';
    case SeasonCorporate = 'season_corporate';
    case SeasonHolidays = 'season_holidays';
    case SeasonFestivals = 'season_festivals';
    case SeasonLocal = 'season_local';

    public function category(): ContentCategory
    {
        return match ($this) {
            self::TopSuppliers, self::TrendingSuppliers, self::PopularServices, self::TrendingCategories, self::NewSuppliers, self::MostViewedSuppliers,
            self::MostViewedPortfolios, self::MostInquiredSuppliers, self::MostActiveSuppliers, self::MarketplaceStatistics => ContentCategory::Marketplace,
            self::SupplierSpotlight, self::SupplierOfTheMonth, self::FeaturedPortfolio, self::FeaturedService, self::NewlyVerified,
            self::CategoryHighlight, self::LocationHighlight => ContentCategory::Supplier,
            self::PlanningTips, self::WeddingGuide, self::BirthdayGuide, self::GraduationGuide, self::QuestionsToAsk, self::BudgetTips, self::EventChecklist => ContentCategory::Education,
            self::WhatIs, self::FindSuppliers, self::DiscoverServices, self::ContactSuppliers, self::WhyJoin, self::Announcement, self::NewFeature, self::Milestone => ContentCategory::Platform,
            default => ContentCategory::Seasonal,
        };
    }

    public function label(): string
    {
        return match ($this) {
            self::TopSuppliers => 'Top suppliers',
            self::TrendingSuppliers => 'Trending suppliers',
            self::PopularServices => 'Popular services',
            self::TrendingCategories => 'Trending categories',
            self::NewSuppliers => 'New suppliers',
            self::MostViewedSuppliers => 'Most viewed supplier profiles',
            self::MostViewedPortfolios => 'Most viewed portfolios',
            self::MostInquiredSuppliers => 'Most inquired-about suppliers',
            self::MostActiveSuppliers => 'Most active suppliers',
            self::MarketplaceStatistics => 'Marketplace statistics',
            self::SupplierSpotlight => 'Supplier spotlight',
            self::SupplierOfTheMonth => 'Supplier of the month',
            self::FeaturedPortfolio => 'Featured portfolio',
            self::FeaturedService => 'Featured service',
            self::NewlyVerified => 'Newly verified supplier',
            self::CategoryHighlight => 'Category highlight',
            self::LocationHighlight => 'Location highlight',
            self::PlanningTips => 'Event planning tips',
            self::WeddingGuide => 'Wedding preparation guide',
            self::BirthdayGuide => 'Birthday planning guide',
            self::GraduationGuide => 'Graduation event guide',
            self::QuestionsToAsk => 'Questions to ask a supplier',
            self::BudgetTips => 'Budget planning tips',
            self::EventChecklist => 'Event preparation checklist',
            self::WhatIs => 'What is foreventsPh?',
            self::FindSuppliers => 'How to find suppliers',
            self::DiscoverServices => 'How to discover event services',
            self::ContactSuppliers => 'How to contact suppliers',
            self::WhyJoin => 'Why suppliers should join',
            self::Announcement => 'Announcement',
            self::NewFeature => 'New feature',
            self::Milestone => 'Milestone',
            self::SeasonWeddings => 'Weddings',
            self::SeasonBirthdays => 'Birthdays',
            self::SeasonGraduations => 'Graduations',
            self::SeasonCorporate => 'Corporate events',
            self::SeasonHolidays => 'Holidays',
            self::SeasonFestivals => 'Festivals',
            self::SeasonLocal => 'Local celebrations',
        };
    }

    /** The kind of data behind it, which decides the layouts that fit. */
    public function shape(): string
    {
        return match ($this) {
            self::MarketplaceStatistics => 'stats',
            self::SupplierSpotlight, self::SupplierOfTheMonth, self::FeaturedPortfolio, self::FeaturedService, self::NewlyVerified => 'supplier',
            self::CategoryHighlight => 'category',
            self::LocationHighlight => 'location',
            self::Announcement, self::NewFeature, self::Milestone => 'message',
            default => match ($this->category()) {
                ContentCategory::Marketplace => 'ranking',
                ContentCategory::Seasonal => 'message',
                default => 'points',
            },
        };
    }

    /** What the list can be counted by; the first is the usual one. @return list<ContentMetric> */
    public function metrics(): array
    {
        return match ($this) {
            self::TopSuppliers => [ContentMetric::ProfileViews, ContentMetric::Inquiries, ContentMetric::NewWork],
            self::TrendingSuppliers, self::MostViewedSuppliers => [ContentMetric::ProfileViews],
            self::PopularServices, self::TrendingCategories => [ContentMetric::Searches, ContentMetric::ProfileViews, ContentMetric::Inquiries],
            self::NewSuppliers => [ContentMetric::Published],
            self::MostViewedPortfolios => [ContentMetric::PortfolioViews],
            self::MostInquiredSuppliers => [ContentMetric::Inquiries],
            self::MostActiveSuppliers => [ContentMetric::NewWork],
            default => [],
        };
    }

    /** Compared with the period before. */
    public function isTrend(): bool
    {
        return in_array($this, [self::TrendingSuppliers, self::TrendingCategories], true);
    }

    public function ranksCategories(): bool
    {
        return in_array($this, [self::PopularServices, self::TrendingCategories], true);
    }

    /** Choices of step 2. @return list<string> */
    public function filters(): array
    {
        return match (true) {
            $this === self::MostViewedPortfolios => ['location', 'category', 'size', 'left_out'],
            $this->ranksCategories() => ['period', 'metric', 'size'],
            $this->shape() === 'ranking' => ['period', 'metric', 'location', 'category', 'size', 'left_out'],
            $this === self::MarketplaceStatistics => ['period', 'location'],
            $this === self::NewlyVerified => ['period', 'supplier'],
            $this === self::FeaturedPortfolio => ['supplier', 'album'],
            $this === self::FeaturedService => ['supplier', 'service'],
            $this->shape() === 'supplier' => ['supplier'],
            $this === self::CategoryHighlight => ['category', 'location'],
            $this === self::LocationHighlight => ['location'],
            $this === self::EventChecklist => ['event'],
            $this === self::Milestone => ['milestone'],
            default => [],
        };
    }

    /** The studio does not make up news: these start with empty texts the admin writes. */
    public function startsEmpty(): bool
    {
        return in_array($this, [self::Announcement, self::NewFeature], true);
    }
}
