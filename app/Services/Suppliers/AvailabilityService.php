<?php

namespace App\Services\Suppliers;

use App\Enums\AvailabilityStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\Supplier;
use App\Models\SupplierAvailabilityDate;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Support\Facades\DB;

/** The calendar a business keeps itself (BR-097, WP-9.50). No admin step: a change counts in search at once. */
class AvailabilityService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Gives every date the same status; null clears them, with their notes and bookings. Doing it twice changes nothing.
     * A date never gets freer than its bookings allow (WP-9.51): a full one stays unavailable.
     *
     * @param  list<string>  $dates  validated, Y-m-d
     * @param  array{private_notes?: ?string}  $notes  without the key, saved notes stay
     * @param  bool  $keepUnavailable  leave dates marked unavailable as they are
     */
    public function set(Supplier $supplier, User $actor, array $dates, ?AvailabilityStatus $status, array $notes = [], bool $keepUnavailable = false): void
    {
        $dates = array_values(array_unique($dates));
        sort($dates);

        DB::transaction(function () use ($supplier, $actor, $dates, $status, $notes, $keepUnavailable): void {
            $locked = $this->lock($supplier);
            $saved = $locked->availabilityDates()->whereIn('availability_date', $dates)->get()->keyBy('availability_date');

            if ($status === null) {
                $changed = $saved->keys()->all();
                $locked->availabilityDates()->whereIn('availability_date', $changed)->delete();
            } else {
                $now = now();
                $rows = [];
                foreach ($dates as $date) {
                    $day = $saved->get($date);
                    if ($keepUnavailable && $day?->status === AvailabilityStatus::Unavailable) {
                        continue;
                    }
                    $allowed = $status->orStricter(AvailabilityStatus::fromBookings($day->bookings ?? 0, $locked->events_per_day));
                    if ($day === null || $day->status !== $allowed || ($notes !== [] && $day->private_notes !== $notes['private_notes'])) {
                        $rows[] = ['supplier_id' => $locked->id, 'availability_date' => $date, 'status' => $allowed->value, 'created_at' => $now, 'updated_at' => $now] + $notes;
                    }
                }
                SupplierAvailabilityDate::query()->upsert($rows, ['supplier_id', 'availability_date'], ['status', 'updated_at', ...array_keys($notes)]);
                $changed = array_column($rows, 'availability_date');
            }

            if ($changed !== []) {
                // Never the note: it can name a customer.
                $this->audit->record('supplier.availability_changed', $actor, $locked, changes: ['status' => $status->value ?? 'cleared', 'from' => $changed[0], 'to' => end($changed), 'dates' => count($changed)]);
            }
        });
    }

    /**
     * One booking more or less on a date (WP-9.51). A step, not a total: two people adding one at the same time add two.
     *
     * @param  array{private_notes?: ?string}  $notes
     */
    public function book(Supplier $supplier, User $actor, string $date, int $change, array $notes = []): void
    {
        DB::transaction(function () use ($supplier, $actor, $date, $change, $notes): void {
            $locked = $this->lock($supplier);
            $perDay = $locked->events_per_day;
            if ($perDay === null) {
                throw new ApiException(409, 'EVENTS_PER_DAY_NOT_SET', 'First say how many events you can take in one day.');
            }
            $day = $locked->availabilityDates()->where('availability_date', $date)->first() ?? $locked->availabilityDates()->make(['availability_date' => $date, 'status' => AvailabilityStatus::Available]);
            $bookings = ($day->bookings ?? 0) + $change;
            if ($bookings < 0) {
                throw new ApiException(409, 'NO_BOOKINGS', 'This date has no bookings to take out.');
            }
            if ($change > 0 && $bookings > $perDay) {
                throw new ApiException(409, 'DATE_FULL', 'This date is already full.');
            }
            $this->count($day, $bookings, $perDay, $perDay);
            $day->fill($notes)->save();
            $this->audit->record('supplier.bookings_changed', $actor, $locked, changes: ['date' => $date, 'bookings' => $bookings]);
        });
    }

    /** How many events the business takes in one day; null stops counting, and every date keeps its status. */
    public function setEventsPerDay(Supplier $supplier, User $actor, ?int $perDay): void
    {
        DB::transaction(function () use ($supplier, $actor, $perDay): void {
            $locked = $this->lock($supplier);
            $before = $locked->events_per_day;
            if ($before === $perDay) {
                return;
            }
            $locked->forceFill(['events_per_day' => $perDay])->save();
            if ($perDay !== null) {
                $locked->availabilityDates()->where('availability_date', '>=', LocalDate::today())->where('bookings', '>', 0)->get()
                    ->each(function (SupplierAvailabilityDate $day) use ($before, $perDay): void {
                        $this->count($day, $day->bookings, $before, $perDay);
                        $day->save();
                    });
            }
            $this->audit->record('supplier.events_per_day_changed', $actor, $locked, changes: ['from' => $before, 'to' => $perDay]);
        });
    }

    /** The status follows the bookings, unless the business itself had set a stricter one: its own "no" always wins. */
    private function count(SupplierAvailabilityDate $day, int $bookings, ?int $perDayBefore, int $perDay): void
    {
        $counted = AvailabilityStatus::fromBookings($bookings, $perDay);
        $byHand = $day->status->stricterThan(AvailabilityStatus::fromBookings($day->bookings ?? 0, $perDayBefore));
        $day->forceFill(['bookings' => $bookings, 'status' => $byHand ? $counted->orStricter($day->status) : $counted]);
    }

    private function lock(Supplier $supplier): Supplier
    {
        $locked = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
        if ($locked->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }

        return $locked;
    }
}
