<?php

namespace App\Console\Commands;

use App\Models\SupplierVerification;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Audit\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PurgeSupplierVerificationEvidence extends Command
{
    protected $signature = 'verification:evidence-purge';

    protected $description = 'Delete private supplier verification evidence after its approved retention period';

    public function handle(AuditLogger $audit): int
    {
        $purged = 0;
        // A business deleted before a decision never gets a purge date, so its deletion date counts instead.
        $deletedBefore = now()->subDays(SupplierVerificationService::EVIDENCE_RETENTION_DAYS);

        SupplierVerification::query()
            ->where(fn ($due) => $due
                ->whereDate('evidence_purge_after', '<=', today())
                ->orWhere(fn ($open) => $open->whereNull('evidence_purge_after')->has('evidence')
                    ->whereHas('supplier', fn ($supplier) => $supplier->onlyTrashed()->where('deleted_at', '<=', $deletedBefore))))
            ->where('is_disputed', false)
            ->orderBy('id')
            ->chunkById(50, function ($records) use (&$purged, $audit): void {
                foreach ($records as $record) {
                    DB::transaction(function () use ($record, &$purged, $audit): void {
                        $locked = SupplierVerification::query()->whereKey($record->getKey())->lockForUpdate()->first();
                        if ($locked === null || $locked->is_disputed || $locked->evidence_purge_after?->isFuture()) {
                            return;
                        }

                        $count = 0;
                        foreach ($locked->evidence()->with('mediaAsset')->get() as $evidence) {
                            $asset = $evidence->mediaAsset;
                            if ($asset !== null) {
                                $disk = $asset->disk;
                                $path = $asset->path;
                                DB::afterCommit(fn () => Storage::disk($disk)->delete($path));
                                $asset->forceDelete();
                            }
                            $evidence->delete();
                            $count++;
                        }

                        $locked->forceFill(['evidence_purge_after' => null])->save();
                        $audit->record('supplier.verification.evidence_purged', null, $locked, changes: ['evidence_count' => $count]);
                        $purged += $count;
                    });
                }
            });

        $this->info("Purged {$purged} verification evidence item(s).");

        return self::SUCCESS;
    }
}
