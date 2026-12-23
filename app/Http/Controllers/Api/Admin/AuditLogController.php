<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\EventType;
use App\Models\LeadDistribution;
use App\Models\Location;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPackage;
use App\Models\SupplierProposal;
use App\Models\SupplierService;
use App\Models\SupplierVerification;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    /** Records named after the supplier they belong to. */
    private const OF_A_SUPPLIER = [
        PortfolioItem::class, PortfolioAlbum::class, SupplierService::class, SupplierPackage::class,
        SupplierVerification::class, SupplierProposal::class, LeadDistribution::class,
    ];

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'action' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $query = AuditLog::query()->with('actor:id,name,email')->latest('id');
        if (! empty($filters['action'])) {
            $query->where('action', 'like', '%'.addcslashes($filters['action'], '%_\\\\').'%');
        }
        if (! empty($filters['from'])) {
            $query->where('created_at', '>=', $filters['from']);
        }
        if (! empty($filters['to'])) {
            $query->where('created_at', '<=', $filters['to'].' 23:59:59');
        }

        $page = $query->with(['auditable' => function (MorphTo $morph) {
            // A deleted record is exactly what an admin may need to trace, so its name stays readable.
            $morph->withTrashed()->morphWith(array_fill_keys(self::OF_A_SUPPLIER, ['supplier' => fn ($q) => $q->withTrashed()]));
        }])->paginate(50)->through(fn (AuditLog $log, int $index) => [
            'row_ref' => hash('sha256', implode('|', [
                $log->created_at?->format('Y-m-d H:i:s.u') ?? '',
                $log->action,
                $log->auditable_type ?? '',
                $log->auditable?->ulid ?? '',
                (string) $index,
            ])),
            'actor' => $log->actor?->name,
            'actor_email' => $log->actor?->email,
            'actor_role' => $log->actor_role,
            'action' => $log->action,
            'auditable_type' => $log->auditable_type,
            'subject' => $this->subject($log->auditable),
            'auditable_ref' => $log->auditable?->ulid ?? null, // categories, event types and places have none
            'reason' => $log->reason,
            'changes' => $log->changes,
            'request_id' => $log->request_id,
            'created_at' => $log->created_at?->toIso8601String(),
        ]);

        return response()->json(['data' => $page->items(), 'meta' => [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
        ]]);
    }

    /** Who or what the action was about, in names an admin knows. Customer inquiries and requests stay unnamed. */
    private function subject(?Model $record): ?string
    {
        if ($record !== null && in_array($record::class, self::OF_A_SUPPLIER, true)) {
            // Raw attributes: reading a column the model does not have throws outside production.
            $columns = $record->getAttributes();
            $own = $columns['name'] ?? $columns['title'] ?? $columns['caption'] ?? null;

            return implode(' · ', array_filter([$record->getRelationValue('supplier')?->name, $own])) ?: null;
        }

        return $record instanceof Supplier || $record instanceof User || $record instanceof SupplierCategory || $record instanceof EventType || $record instanceof Location
            ? $record->name
            : null;
    }
}
