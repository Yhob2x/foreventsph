<?php

namespace App\Jobs;

use App\Models\Supplier;
use App\Services\Entitlements\EntitlementService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/** After an admin opens or closes a place: choose again which places count for the businesses that saved it (BR-062, open ones first). */
class ApplyServiceAreaCaps implements ShouldQueue
{
    use Queueable;

    public function __construct(public int $locationId) {}

    public function handle(EntitlementService $entitlements): void
    {
        Supplier::query()->whereHas('allServiceAreas', fn (Builder $q) => $q->whereKey($this->locationId))
            ->select('id')->chunkById(200, function ($suppliers) use ($entitlements) {
                foreach ($suppliers as $supplier) {
                    DB::transaction(function () use ($entitlements, $supplier) {
                        $locked = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
                        $locked->applyServiceAreaCap($entitlements->limit($locked, 'service_areas.max'));
                    });
                }
            });
    }
}
