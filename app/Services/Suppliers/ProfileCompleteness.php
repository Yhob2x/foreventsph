<?php

namespace App\Services\Suppliers;

use App\Enums\MediaProcessingStatus;
use App\Enums\PortfolioItemType;
use App\Models\CategoryAttribute;
use App\Models\Supplier;
use App\Support\Suppliers\FacebookMessengerUrl;

/**
 * Profile completeness (REQ-M09-05, §7.4). Each item says what is missing so the supplier knows
 * what to add before submitting for review. Weights total 100 and are rebalanced as M10 ships.
 */
final class ProfileCompleteness
{
    public const DESCRIPTION_MIN_LENGTH = 80;

    public const MIN_PHOTOS = 3;

    /** @var array<string, array{label: string, weight: int}> */
    private const ITEMS = [
        'tagline' => ['label' => 'Add a short tagline', 'weight' => 4],
        'description' => ['label' => 'Describe your business in at least 80 characters', 'weight' => 16],
        'base_location' => ['label' => 'Choose where your business is based', 'weight' => 8],
        'categories' => ['label' => 'Choose at least one category', 'weight' => 16],
        'service_areas' => ['label' => 'Choose at least one service area', 'weight' => 16],
        'contact' => ['label' => 'Add your Facebook link (required: customers message you on Messenger)', 'weight' => 4],
        'event_types' => ['label' => 'Choose the events you serve', 'weight' => 4],
        'photos' => ['label' => 'Add at least 3 photos to your portfolio', 'weight' => 16],
        'logo' => ['label' => 'Add your logo', 'weight' => 6],
        // One item, so a supplier with one service is not pushed to invent a package.
        'offerings' => ['label' => 'Add at least one service or package', 'weight' => 10],
    ];

    /**
     * @return array{score: int, missing: list<array{key: string, label: string}>}
     */
    public function evaluate(Supplier $supplier): array
    {
        $done = [
            'tagline' => filled($supplier->tagline),
            'description' => mb_strlen(trim((string) $supplier->description)) >= self::DESCRIPTION_MIN_LENGTH,
            'base_location' => $supplier->base_location_id !== null,
            'categories' => $supplier->categories()->where('supplier_categories.is_active', true)->exists(),
            'service_areas' => $supplier->serviceAreas()->where('locations.is_active', true)->exists(),
            'contact' => FacebookMessengerUrl::fromFacebookUrl($supplier->facebook_url) !== null,
            'event_types' => $supplier->eventTypes()->where('event_types.is_active', true)->exists(),
            'photos' => $this->hasEnoughPhotos($supplier),
            'logo' => $supplier->logo_media_asset_id !== null,
            'offerings' => $supplier->services()->where('is_active', true)->exists()
                || $supplier->packages()->where('is_active', true)->exists(),
        ];

        $score = 0;
        $missing = [];
        foreach (self::ITEMS as $key => $item) {
            if ($done[$key]) {
                $score += $item['weight'];
            } else {
                $missing[] = ['key' => $key, 'label' => $item['label']];
            }
        }

        // Not scored (WP-2.12): details for the main category, only when it has active details and none are set.
        $main = $supplier->categories()->where('supplier_categories.is_active', true)
            ->orderByDesc('supplier_category_assignments.is_primary')->orderBy('supplier_category_assignments.sort_order')->first();
        if ($main !== null) {
            $attributeIds = CategoryAttribute::query()->where('supplier_category_id', $main->id)
                ->where('scope', 'supplier')->where('is_active', true)->pluck('id');
            if ($attributeIds->isNotEmpty() && ! $supplier->attributeValues()->whereIn('category_attribute_id', $attributeIds)->exists()) {
                $missing[] = ['key' => 'attributes', 'label' => "Add details for {$main->name}"];
            }
        }

        return ['score' => min(100, $score), 'missing' => $missing];
    }

    /** Only photos customers can see: visible, approved and processed (not video links). */
    public function hasEnoughPhotos(Supplier $supplier): bool
    {
        return $supplier->portfolioItems()->publicWork()->where('item_type', PortfolioItemType::Image)->count() >= self::MIN_PHOTOS;
    }

    /** The profile picture and the cover photo, both processed: what a profile needs to go live. */
    public function hasProfileImages(Supplier $supplier): bool
    {
        return $supplier->logo()->where('processing_status', MediaProcessingStatus::Ready)->exists()
            && $supplier->cover()->where('processing_status', MediaProcessingStatus::Ready)->exists();
    }

    /** Recomputes and stores `completeness_score`; returns the evaluation. */
    public function refresh(Supplier $supplier): array
    {
        $result = $this->evaluate($supplier);
        $supplier->forceFill(['completeness_score' => $result['score'], 'last_activity_at' => now()])->saveQuietly();

        return $result;
    }
}
