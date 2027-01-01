<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\AvailabilityStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\BookDateRequest;
use App\Http\Requests\Supplier\EventsPerDayRequest;
use App\Http\Requests\Supplier\UpdateAvailabilityRequest;
use App\Models\Supplier;
use App\Models\SupplierAvailabilityDate;
use App\Services\Suppliers\AvailabilityService;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;

/** A business's own calendar (BR-097, WP-9.50), for its members only: it holds their private notes. */
class AvailabilityController extends Controller
{
    public function index(Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return $this->calendar($supplier);
    }

    public function update(UpdateAvailabilityRequest $request, Supplier $supplier, AvailabilityService $availability): JsonResponse
    {
        $data = $request->validated();
        $availability->set(
            $supplier,
            $request->user(),
            $data['dates'],
            AvailabilityStatus::tryFrom($data['status'] ?? ''),
            Arr::only($data, ['private_notes']),
            $request->boolean('keep_unavailable'),
        );

        return $this->calendar($supplier);
    }

    public function book(BookDateRequest $request, Supplier $supplier, AvailabilityService $availability): JsonResponse
    {
        $data = $request->validated();
        $availability->book($supplier, $request->user(), $data['date'], (int) $data['change'], Arr::only($data, ['private_notes']));

        return $this->calendar($supplier);
    }

    public function eventsPerDay(EventsPerDayRequest $request, Supplier $supplier, AvailabilityService $availability): JsonResponse
    {
        $perDay = $request->validated('events_per_day');
        $availability->setEventsPerDay($supplier, $request->user(), $perDay === null ? null : (int) $perDay);

        return $this->calendar($supplier->refresh());
    }

    /** From today on: at most DAYS_AHEAD + 1 rows. */
    private function calendar(Supplier $supplier): JsonResponse
    {
        return response()->json(['data' => [
            'events_per_day' => $supplier->events_per_day,
            'dates' => $supplier->availabilityDates()->where('availability_date', '>=', LocalDate::today())->orderBy('availability_date')->get()
                ->map(fn (SupplierAvailabilityDate $day) => ['date' => $day->availability_date, 'status' => $day->status->value, 'private_notes' => $day->private_notes, 'bookings' => $day->bookings,
                    // The freest status its bookings allow.
                    'from_bookings' => AvailabilityStatus::fromBookings($day->bookings, $supplier->events_per_day)->value]),
        ]]);
    }
}
