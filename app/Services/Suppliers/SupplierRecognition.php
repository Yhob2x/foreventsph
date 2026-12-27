<?php

namespace App\Services\Suppliers;

use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\Supplier;

/**
 * Supplier levels and factual badges (recognition audit R-1, R-2; owner decisions D-1 to D-7, 2026-12-24).
 * Everything comes from recorded data; nothing is bought, and none of it changes search order (D-5, blueprint §7.4).
 * No rating badges before reviews exist (OD-14). Levels are shown to the supplier only (D-3).
 */
final class SupplierRecognition
{
    /** Days without an edit or upload before a supplier stops counting as active. */
    public const ACTIVE_DAYS = 30;

    /** Days after publishing that a supplier counts as new. */
    public const NEWCOMER_DAYS = 60;

    /**
     * Level thresholds. Provisional (D-6): set before real suppliers exist; the owner tunes them from real data.
     *
     * @var array<int, array{name: string, completeness?: int, verified?: bool, days_published?: int, works?: int, response_rate?: float, active?: bool}>
     */
    public const LEVELS = [
        1 => ['name' => 'Newcomer'],
        2 => ['name' => 'Emerging', 'completeness' => 60],
        3 => ['name' => 'Established', 'completeness' => 100, 'verified' => true, 'days_published' => 90],
        4 => ['name' => 'Professional', 'completeness' => 100, 'verified' => true, 'days_published' => 180, 'works' => 12, 'response_rate' => 0.8],
        5 => ['name' => 'Elite', 'completeness' => 100, 'verified' => true, 'days_published' => 365, 'works' => 24, 'response_rate' => 0.9, 'active' => true],
    ];

    /** Badge wording; the description is the rule, shown when the badge is hovered or tapped. */
    public const BADGES = [
        'verified' => ['label' => 'Verified', 'description' => 'An admin checked evidence that this business is real and operating. It is not a quality guarantee.'],
        'complete_profile' => ['label' => 'Complete profile', 'description' => 'Every part of the profile is filled in, with a logo and at least 3 photos of work.'],
        'active' => ['label' => 'Active', 'description' => 'Updated the profile or portfolio in the last 30 days.'],
        'newcomer' => ['label' => 'New on foreventsPh', 'description' => 'Published in the last 60 days.'],
        'one_year' => ['label' => '1 year on foreventsPh', 'description' => 'Published for at least a year and still active.'],
    ];

    /** Badges an admin may remove (D-7). Verified is not one: it is withdrawn by revoking the verification. */
    public const REVOCABLE = ['complete_profile', 'active', 'newcomer', 'one_year'];

    /**
     * Badges shown now, Verified first: earned and not removed by an admin. Reads columns only, so lists can use it
     * without extra queries.
     *
     * @return list<array{key: string, label: string, description: string}>
     */
    public function badges(Supplier $supplier): array
    {
        $badges = [];
        foreach ($this->badgeStates($supplier) as $key => $state) {
            if ($state['earned'] && ! $state['revoked']) {
                $badges[] = ['key' => $key, 'label' => $state['label'], 'description' => $state['description']];
            }
        }

        return $badges;
    }

    /**
     * Every badge with whether the supplier meets its rule and whether an admin removed it (admin review).
     *
     * @return array<string, array{label: string, description: string, earned: bool, revoked: bool}>
     */
    public function badgeStates(Supplier $supplier): array
    {
        $published = $supplier->status === SupplierStatus::Published ? $supplier->published_at : null;
        $earned = [
            'verified' => $supplier->verification_status === VerificationStatus::Verified,
            'complete_profile' => (int) $supplier->completeness_score >= 100,
            'active' => $this->isActive($supplier),
            'newcomer' => $published !== null && $published->gt(now()->subDays(self::NEWCOMER_DAYS)),
            'one_year' => $published !== null && $published->lte(now()->subYear()) && $this->isActive($supplier),
        ];
        $revoked = $supplier->revoked_badges ?? [];

        $states = [];
        foreach (self::BADGES as $key => $badge) {
            $states[$key] = [...$badge, 'earned' => $earned[$key], 'revoked' => in_array($key, $revoked, true)];
        }

        return $states;
    }

    /**
     * Current level, and what the next one needs. Each requirement names the screen that fixes it (`action`), or none
     * when only time or customers can meet it.
     *
     * @return array{level: array{number: int, name: string}, next: array{number: int, name: string, met: int, total: int, requirements: list<array{key: string, label: string, met: bool, action: ?string}>}|null}
     */
    public function level(Supplier $supplier): array
    {
        $works = $supplier->portfolioItems()->publicWork()->count();
        $current = 1;
        $next = null;
        foreach (self::LEVELS as $number => $rule) {
            if ($number === 1) {
                continue;
            }
            $requirements = $this->requirements($supplier, $rule, $works);
            $met = count(array_filter($requirements, fn (array $r) => $r['met']));
            if ($met === count($requirements)) {
                $current = $number;

                continue;
            }
            $next = ['number' => $number, 'name' => $rule['name'], 'met' => $met, 'total' => count($requirements), 'requirements' => $requirements];
            break;
        }

        return ['level' => ['number' => $current, 'name' => self::LEVELS[$current]['name']], 'next' => $next];
    }

    /** Active in the last ACTIVE_DAYS; lead matching uses the same rule (BR-155). */
    public function isActive(Supplier $supplier): bool
    {
        return $supplier->last_activity_at !== null && $supplier->last_activity_at->gt(now()->subDays(self::ACTIVE_DAYS));
    }

    /** @return list<array{key: string, label: string, met: bool, action: ?string}> */
    private function requirements(Supplier $supplier, array $rule, int $works): array
    {
        $published = $supplier->status === SupplierStatus::Published ? $supplier->published_at : null;
        $list = [['key' => 'published', 'label' => 'Profile published', 'met' => $published !== null, 'action' => $published ? null : 'publish']];
        if (isset($rule['completeness'])) {
            $list[] = ['key' => 'completeness', 'label' => $rule['completeness'] >= 100 ? 'Profile 100% complete' : "Profile at least {$rule['completeness']}% complete", 'met' => (int) $supplier->completeness_score >= $rule['completeness'], 'action' => 'profile'];
        }
        if ($rule['verified'] ?? false) {
            $list[] = ['key' => 'verified', 'label' => 'Verified business', 'met' => $supplier->verification_status === VerificationStatus::Verified, 'action' => 'verification'];
        }
        if (isset($rule['days_published'])) {
            $months = intdiv($rule['days_published'], 30);
            $label = $months >= 12 ? '1 year on foreventsPh' : "{$months} months on foreventsPh";
            $list[] = ['key' => 'days_published', 'label' => $label, 'met' => $published !== null && $published->lte(now()->subDays($rule['days_published'])), 'action' => null];
        }
        if (isset($rule['works'])) {
            $list[] = ['key' => 'works', 'label' => "{$rule['works']} public photos or videos ({$works} now)", 'met' => $works >= $rule['works'], 'action' => 'photos'];
        }
        if (isset($rule['response_rate'])) {
            $percent = (int) round($rule['response_rate'] * 100);
            // Null until the sample is large enough (BR-275): not met yet, and nothing to fix but answering customers.
            $list[] = ['key' => 'response_rate', 'label' => "Answer at least {$percent}% of inquiries and leads", 'met' => $supplier->response_rate !== null && (float) $supplier->response_rate >= $rule['response_rate'], 'action' => 'inquiries'];
        }
        if ($rule['active'] ?? false) {
            $list[] = ['key' => 'active', 'label' => 'Update your profile or photos in the last 30 days', 'met' => $this->isActive($supplier), 'action' => 'photos'];
        }

        return $list;
    }
}
