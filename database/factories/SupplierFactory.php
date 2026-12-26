<?php

namespace Database\Factories;

use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\Supplier;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * Clearly fictitious suppliers for tests and local demos only. Never seeded in production,
 * never real businesses, no reviews or ratings (CLAUDE.md product rules).
 *
 * @extends Factory<Supplier>
 */
class SupplierFactory extends Factory
{
    public function definition(): array
    {
        $name = 'Test Supplier '.fake()->unique()->numberBetween(1000, 999999);

        return [
            'slug' => Str::slug($name),
            'name' => $name,
            'tagline' => null,
            'description' => null,
            'show_address' => false,
            'status' => SupplierStatus::Draft,
            'verification_status' => VerificationStatus::NotSubmitted,
            'completeness_score' => 0,
            'views_30d' => 0,
        ];
    }

    public function published(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => SupplierStatus::Published,
            'published_at' => now(),
            // Public suppliers need a Facebook link for Messenger inquiries (owner decision 2026-12-20).
            'facebook_url' => 'https://www.facebook.com/'.str_replace('-', '.', $attributes['slug']),
        ]);
    }
}
