<?php

namespace App\Enums;

use App\Support\Promo\EditorialPainter;
use App\Support\Promo\EssentialsPainter;
use App\Support\Promo\PromoPainter;
use App\Support\Promo\SignaturePainter;
use Illuminate\Support\Str;

/**
 * The registry of drawn layouts. Each case is a method of the same name (camel case) on its painter. A new layout
 * is a case, a row in LAYOUTS and that method; names, colours and starting texts belong to the templates.
 */
enum PromoComposition: string
{
    // Essentials
    case IntroCard = 'intro_card';
    case PhotoFrame = 'photo_frame';
    case PhotoGrid = 'photo_grid';
    case ServiceSpotlight = 'service_spotlight';
    case BookingNotice = 'booking_notice';
    case PackageList = 'package_list';
    case ContactCard = 'contact_card';
    case NewWork = 'new_work';
    case LetterIntro = 'letter_intro';
    case MenuBoard = 'menu_board';
    case SweetMenu = 'sweet_menu';
    case StagePoster = 'stage_poster';
    case MicOn = 'mic_on';
    case RentalTicket = 'rental_ticket';
    case LittleThanks = 'little_thanks';
    case ThroughLens = 'through_lens';
    case FreshCut = 'fresh_cut';
    case OpenDates = 'open_dates';
    case StyledDetails = 'styled_details';
    case GlamCall = 'glam_call';
    case RideReady = 'ride_ready';
    case SeasonGreeting = 'season_greeting';
    case ValentineNote = 'valentine_note';
    case FiestaFlags = 'fiesta_flags';
    case Graduation = 'graduation';
    // Editorial
    case EditorialCover = 'editorial_cover';
    case DebutIssue = 'debut_issue';
    case NightEdit = 'night_edit';
    case FilmStrip = 'film_strip';
    case RunOfShow = 'run_of_show';
    case BookingSteps = 'booking_steps';
    case CatalogueSheet = 'catalogue_sheet';
    case GearList = 'gear_list';
    case FleetSheet = 'fleet_sheet';
    case BeautyPortrait = 'beauty_portrait';
    case SeasonCampaign = 'season_campaign';
    case MoodBoard = 'mood_board';
    case TastingMenu = 'tasting_menu';
    // Signature
    case StorySpread = 'story_spread';
    case GrandVenue = 'grand_venue';
    case BotanicalArch = 'botanical_arch';
    case VelvetLetter = 'velvet_letter';
    case PaskongPinoy = 'paskong_pinoy';
    case HolidayTable = 'holiday_table';
    case NeonStage = 'neon_stage';
    case MarqueeAct = 'marquee_act';
    case GiftTag = 'gift_tag';
    case GiftBox = 'gift_box';
    case DessertTable = 'dessert_table';
    case LuxePackage = 'luxe_package';
    case WeddingSuite = 'wedding_suite';

    /** Text a layout can have room for. */
    public const TEXT_FIELDS = ['headline', 'subline', 'body', 'price', 'details', 'cta'];

    /** Painter, most photos it shows, its editable texts, whether it can be mirrored, and placeholder photos for the library (SamplePhoto). */
    private const LAYOUTS = [
        // Essentials
        'intro_card' => [EssentialsPainter::class, 1, 'headline subline body cta', true, 'dinner bouquet'],
        'photo_frame' => [EssentialsPainter::class, 1, 'headline subline', false, 'veil'],
        'photo_grid' => [EssentialsPainter::class, 4, 'headline subline', true, 'dinner bouquet cake plate'],
        'service_spotlight' => [EssentialsPainter::class, 1, 'headline subline body price cta', true, 'dinner'],
        'booking_notice' => [EssentialsPainter::class, 1, 'headline subline cta', true, 'dinner'],
        'package_list' => [EssentialsPainter::class, 1, 'headline subline price details cta', true, 'bouquet'],
        'contact_card' => [EssentialsPainter::class, 1, 'headline subline', true, 'dinner'],
        'new_work' => [EssentialsPainter::class, 2, 'headline subline', true, 'dinner bouquet'],
        'letter_intro' => [EssentialsPainter::class, 1, 'headline subline body cta', true, 'bouquet'],
        'menu_board' => [EssentialsPainter::class, 1, 'headline subline price details cta', false, 'plate'],
        'sweet_menu' => [EssentialsPainter::class, 1, 'headline subline price details cta', true, 'cake'],
        'stage_poster' => [EssentialsPainter::class, 1, 'headline subline cta', false, 'dinner'],
        'mic_on' => [EssentialsPainter::class, 1, 'headline subline cta', true, 'dinner'],
        'rental_ticket' => [EssentialsPainter::class, 1, 'headline subline price details cta', true, 'dinner'],
        'little_thanks' => [EssentialsPainter::class, 4, 'headline subline', false, 'plate bouquet cake dinner'],
        'through_lens' => [EssentialsPainter::class, 1, 'headline subline', true, 'veil'],
        'fresh_cut' => [EssentialsPainter::class, 2, 'headline subline', true, 'veil dinner'],
        'open_dates' => [EssentialsPainter::class, 1, 'headline subline cta', true, 'dinner'],
        'styled_details' => [EssentialsPainter::class, 4, 'headline subline', false, 'bouquet dinner cake plate'],
        'glam_call' => [EssentialsPainter::class, 1, 'headline subline body price cta', true, 'veil'],
        'ride_ready' => [EssentialsPainter::class, 1, 'headline subline body price cta', true, 'bouquet'],
        'season_greeting' => [EssentialsPainter::class, 1, 'headline subline cta', false, 'dinner'],
        'valentine_note' => [EssentialsPainter::class, 1, 'headline subline cta', true, 'bouquet'],
        'fiesta_flags' => [EssentialsPainter::class, 1, 'headline subline cta', false, 'plate'],
        'graduation' => [EssentialsPainter::class, 1, 'headline subline', true, 'dinner'],
        // Editorial
        'editorial_cover' => [EditorialPainter::class, 1, 'headline subline details cta', false, 'dinner'],
        'debut_issue' => [EditorialPainter::class, 1, 'headline subline details cta', false, 'veil'],
        'night_edit' => [EditorialPainter::class, 3, 'headline subline', true, 'bouquet veil dinner'],
        'film_strip' => [EditorialPainter::class, 3, 'headline subline cta', false, 'bouquet dinner veil'],
        'run_of_show' => [EditorialPainter::class, 1, 'headline subline details cta', true, 'dinner'],
        'booking_steps' => [EditorialPainter::class, 1, 'headline subline details cta', true, 'dinner'],
        'catalogue_sheet' => [EditorialPainter::class, 4, 'headline subline price details cta', false, 'dinner plate bouquet cake'],
        'gear_list' => [EditorialPainter::class, 4, 'headline subline price details cta', true, 'plate dinner veil bouquet'],
        'fleet_sheet' => [EditorialPainter::class, 4, 'headline subline price details cta', true, 'veil dinner plate bouquet'],
        'beauty_portrait' => [EditorialPainter::class, 2, 'headline subline cta', true, 'veil bouquet'],
        'season_campaign' => [EditorialPainter::class, 3, 'headline subline cta', false, 'veil bouquet dinner'],
        'mood_board' => [EditorialPainter::class, 5, 'headline subline', true, 'veil dinner bouquet plate cake'],
        'tasting_menu' => [EditorialPainter::class, 2, 'headline subline price details cta', true, 'plate dinner'],
        // Signature
        'story_spread' => [SignaturePainter::class, 3, 'headline subline', false, 'veil bouquet dinner'],
        'grand_venue' => [SignaturePainter::class, 2, 'headline subline cta', false, 'dinner bouquet'],
        'botanical_arch' => [SignaturePainter::class, 2, 'headline subline cta', true, 'bouquet veil'],
        'velvet_letter' => [SignaturePainter::class, 2, 'headline subline cta', false, 'veil bouquet'],
        'paskong_pinoy' => [SignaturePainter::class, 3, 'headline subline cta', false, 'dinner cake plate'],
        'holiday_table' => [SignaturePainter::class, 2, 'headline subline price details cta', true, 'dinner plate'],
        'neon_stage' => [SignaturePainter::class, 1, 'headline subline cta', false, 'dinner'],
        'marquee_act' => [SignaturePainter::class, 1, 'headline subline cta', false, 'dinner'],
        'gift_tag' => [SignaturePainter::class, 3, 'headline subline price cta', false, 'plate bouquet cake'],
        'gift_box' => [SignaturePainter::class, 3, 'headline subline price cta', false, 'plate dinner cake'],
        'dessert_table' => [SignaturePainter::class, 2, 'headline subline price cta', true, 'cake plate'],
        'luxe_package' => [SignaturePainter::class, 1, 'headline subline price details cta', false, 'dinner'],
        'wedding_suite' => [SignaturePainter::class, 1, 'headline subline price details cta', true, 'veil'],
    ];

    /** Layouts that start in black and white. */
    private const MONO = ['stage_poster', 'mic_on', 'neon_stage', 'luxe_package'];

    public function label(): string
    {
        return Str::headline($this->value);
    }

    /** @return class-string<PromoPainter> */
    public function painter(): string
    {
        return self::LAYOUTS[$this->value][0];
    }

    /** Most photos the layout shows. */
    public function photos(): int
    {
        return self::LAYOUTS[$this->value][1];
    }

    /** @return list<string> the editable text fields, a subset of TEXT_FIELDS */
    public function fields(): array
    {
        return explode(' ', self::LAYOUTS[$this->value][2]);
    }

    /** Has a second arrangement with its sides swapped; a centred layout would look the same. */
    public function mirrors(): bool
    {
        return self::LAYOUTS[$this->value][3];
    }

    /** @return list<string> */
    public function samples(): array
    {
        return explode(' ', self::LAYOUTS[$this->value][4]);
    }

    public function mono(): bool
    {
        return in_array($this->value, self::MONO, true);
    }
}
