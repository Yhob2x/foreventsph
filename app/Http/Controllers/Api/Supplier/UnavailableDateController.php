<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Models\SupplierUnavailableDate;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Carbon\CarbonPeriod;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** The dates a business cannot take (BR-097, WP-9.20), kept by its own members. */
class UnavailableDateController extends Controller
{
    public function index(Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return $this->dates($supplier);
    }

    /** Marks or frees one date or a range. Marking twice, or freeing a free date, changes nothing. */
    public function update(Request $request, Supplier $supplier, AuditLogger $audit): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $today = LocalDate::today();
        $data = $request->validate([
            'from' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:'.$today, 'before_or_equal:'.LocalDate::now()->addDays(SupplierUnavailableDate::DAYS_AHEAD)->toDateString()],
            'to' => ['bail', 'nullable', 'date_format:Y-m-d', 'after_or_equal:from', 'before_or_equal:'.LocalDate::now()->addDays(SupplierUnavailableDate::DAYS_AHEAD)->toDateString()],
            'unavailable' => ['required', 'boolean'],
        ], [
            'from.after_or_equal' => 'Choose today or a later date.',
            'from.before_or_equal' => 'Choose a date within the next two years.',
            'to.after_or_equal' => 'The last date must be the first date or later.',
            'to.before_or_equal' => 'Choose a date within the next two years.',
        ]);
        $to = $data['to'] ?? $data['from'];

        DB::transaction(function () use ($supplier, $request, $audit, $data, $to): void {
            $locked = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            $in = fn () => $locked->unavailableDates()->whereDate('date', '>=', $data['from'])->whereDate('date', '<=', $to);
            if ($data['unavailable']) {
                $known = $in()->get()->map(fn (SupplierUnavailableDate $day) => $day->date->toDateString())->all();
                $new = array_diff(array_map(fn ($day) => $day->toDateString(), CarbonPeriod::create($data['from'], $to)->toArray()), $known);
                $changed = count($new);
                $locked->unavailableDates()->createMany(array_map(fn (string $day) => ['date' => $day], array_values($new)));
            } else {
                $changed = $in()->delete();
            }
            if ($changed > 0) {
                $audit->record($data['unavailable'] ? 'supplier.dates_blocked' : 'supplier.dates_freed', $request->user(), $locked, changes: ['from' => $data['from'], 'to' => $to]);
            }
        });

        return $this->dates($supplier);
    }

    private function dates(Supplier $supplier): JsonResponse
    {
        return response()->json(['data' => $supplier->unavailableDates()->whereDate('date', '>=', LocalDate::today())->orderBy('date')->get()
            ->map(fn (SupplierUnavailableDate $day) => $day->date->toDateString())]);
    }
}
