<?php

namespace App\Enums;

/** What a business says about one date (BR-097). A date without a row is "not set": never the same as available. */
enum AvailabilityStatus: string
{
    case Available = 'available';
    case Limited = 'limited';
    case Unavailable = 'unavailable';

    /** What the counted bookings alone say (WP-9.51): full is unavailable, one place left is limited. */
    public static function fromBookings(int $bookings, ?int $perDay): self
    {
        return match (true) {
            $perDay === null || $bookings === 0 => self::Available,
            $bookings >= $perDay => self::Unavailable,
            $bookings === $perDay - 1 => self::Limited,
            default => self::Available,
        };
    }

    public function stricterThan(self $other): bool
    {
        return array_search($this, self::cases(), true) > array_search($other, self::cases(), true);
    }

    public function orStricter(self $other): self
    {
        return $other->stricterThan($this) ? $other : $this;
    }
}
