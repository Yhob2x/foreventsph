<?php

namespace App\Enums;

use App\Support\Promo\FreePainter;
use App\Support\Promo\PremiumGalleryPainter;
use App\Support\Promo\PremiumTradePainter;
use App\Support\Promo\PromoPainter;
use Illuminate\Support\Str;

/** The drawn layouts a template can use. Each case is a method of the same name (camel case) on its painter. */
enum PromoComposition: string
{
    // Free
    case IntroCard = 'intro_card';
    case PhotoFrame = 'photo_frame';
    case PhotoGrid = 'photo_grid';
    case ServiceSpotlight = 'service_spotlight';
    case BookingNotice = 'booking_notice';
    case PackageList = 'package_list';
    case ContactCard = 'contact_card';
    case NewWork = 'new_work';
    case SeasonGreeting = 'season_greeting';
    case MenuBoard = 'menu_board';
    case StagePoster = 'stage_poster';
    // Premium, led by pictures
    case EditorialCover = 'editorial_cover';
    case StorySpread = 'story_spread';
    case FilmStrip = 'film_strip';
    case GrandVenue = 'grand_venue';
    case BotanicalArch = 'botanical_arch';
    case MoodBoard = 'mood_board';
    case BeautyPortrait = 'beauty_portrait';
    case SeasonCampaign = 'season_campaign';
    // Premium, led by an offer or a trade
    case TastingMenu = 'tasting_menu';
    case RunOfShow = 'run_of_show';
    case NeonStage = 'neon_stage';
    case MarqueeAct = 'marquee_act';
    case CatalogueSheet = 'catalogue_sheet';
    case GiftTag = 'gift_tag';
    case DessertTable = 'dessert_table';
    case LuxePackage = 'luxe_package';

    /** Text the layout has room for. */
    public const TEXT_FIELDS = ['headline', 'subline', 'body', 'price', 'details', 'cta'];

    public function label(): string
    {
        return Str::headline($this->value);
    }

    /** Most photos the layout shows. */
    public function photos(): int
    {
        return match ($this) {
            self::NewWork, self::GrandVenue, self::BotanicalArch, self::BeautyPortrait, self::TastingMenu, self::DessertTable => 2,
            self::StorySpread, self::FilmStrip, self::SeasonCampaign, self::GiftTag => 3,
            self::PhotoGrid, self::CatalogueSheet => 4,
            self::MoodBoard => 5,
            default => 1,
        };
    }

    /** @return list<string> the editable text fields, a subset of TEXT_FIELDS */
    public function fields(): array
    {
        return match ($this) {
            self::IntroCard => ['headline', 'subline', 'body', 'cta'],
            self::PhotoFrame, self::PhotoGrid, self::NewWork, self::ContactCard, self::StorySpread, self::MoodBoard => ['headline', 'subline'],
            self::ServiceSpotlight => ['headline', 'subline', 'body', 'price', 'cta'],
            self::PackageList, self::MenuBoard, self::TastingMenu, self::LuxePackage, self::CatalogueSheet => ['headline', 'subline', 'price', 'details', 'cta'],
            self::RunOfShow => ['headline', 'subline', 'details', 'cta'],
            self::GiftTag, self::DessertTable => ['headline', 'subline', 'price', 'cta'],
            self::EditorialCover => ['headline', 'subline', 'details', 'cta'],
            default => ['headline', 'subline', 'cta'],
        };
    }

    /** @return class-string<PromoPainter> */
    public function painter(): string
    {
        return match ($this) {
            self::IntroCard, self::PhotoFrame, self::PhotoGrid, self::ServiceSpotlight, self::BookingNotice, self::PackageList,
            self::ContactCard, self::NewWork, self::SeasonGreeting, self::MenuBoard, self::StagePoster => FreePainter::class,
            self::EditorialCover, self::StorySpread, self::FilmStrip, self::GrandVenue, self::BotanicalArch, self::MoodBoard,
            self::BeautyPortrait, self::SeasonCampaign => PremiumGalleryPainter::class,
            default => PremiumTradePainter::class,
        };
    }
}
