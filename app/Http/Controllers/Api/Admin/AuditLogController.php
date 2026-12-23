<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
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

        $page = $query->with('auditable')->paginate(50)->through(fn (AuditLog $log, int $index) => [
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
}
