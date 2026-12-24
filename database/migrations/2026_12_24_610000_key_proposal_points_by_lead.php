<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Proposal points are now earned once per lead, not per proposal (owner decision 2026-12-24), so a send, withdraw and
 * send again loop cannot earn twice. Moves rows already recorded per proposal onto their lead; a second row for the same
 * lead came from that loop and is dropped.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('supplier_point_events')->where('source_type', 'supplier_proposal')->orderBy('id')->get() as $event) {
            $lead = DB::table('supplier_proposals')->where('id', $event->source_id)->value('lead_distribution_id');
            $taken = DB::table('supplier_point_events')->where('supplier_id', $event->supplier_id)
                ->where('source_type', 'lead_distribution')->where('source_id', $lead)->exists();
            $row = DB::table('supplier_point_events')->where('id', $event->id);
            $lead === null || $taken ? $row->delete() : $row->update(['source_type' => 'lead_distribution', 'source_id' => $lead]);
        }
    }

    public function down(): void
    {
        // Not reversible: the per-proposal key is the loophole this closes.
    }
};
