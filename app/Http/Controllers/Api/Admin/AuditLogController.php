<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\ContentReport;
use App\Models\EditorialPick;
use App\Models\EventType;
use App\Models\FeaturedPlacement;
use App\Models\LeadDistribution;
use App\Models\Location;
use App\Models\ModerationAction;
use App\Models\MonthlyRanking;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\PromoCollection;
use App\Models\PromoTemplate;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPackage;
use App\Models\SupplierProposal;
use App\Models\SupplierService;
use App\Models\SupplierSubscription;
use App\Models\SupplierVerification;
use App\Models\SupplierVerificationEvidence;
use App\Models\User;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class AuditLogController extends Controller
{
    /** Records named after the supplier they belong to. */
    private const OF_A_SUPPLIER = [
        PortfolioItem::class, PortfolioAlbum::class, SupplierService::class, SupplierPackage::class,
        SupplierVerification::class, SupplierProposal::class, LeadDistribution::class,
        SupplierSubscription::class, SubscriptionPayment::class, FeaturedPlacement::class, EditorialPick::class, ContentReport::class,
        ModerationAction::class,
    ];

    /** Records that have a name of their own. */
    private const NAMED = [
        Supplier::class, User::class, SupplierCategory::class, EventType::class, Location::class,
        SubscriptionPlan::class, PromoTemplate::class, PromoCollection::class,
    ];

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'action' => ['nullable', 'string', 'max:100'],
            'actor' => ['nullable', 'string', 'max:100'],
            // Manila calendar days, both included.
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $query = AuditLog::query()->with('actor:id,name,email')->latest('id');
        if (! empty($filters['action'])) {
            $query->where('action', 'like', '%'.addcslashes($filters['action'], '%_\\\\').'%');
        }
        if (! empty($filters['from'])) {
            $query->where('created_at', '>=', Carbon::parse($filters['from'], LocalDate::TIMEZONE)->utc());
        }
        if (! empty($filters['to'])) {
            $query->where('created_at', '<', Carbon::parse($filters['to'], LocalDate::TIMEZONE)->addDay()->utc());
        }
        if (($actor = trim($filters['actor'] ?? '')) !== '') {
            $like = '%'.addcslashes($actor, '%_\\').'%';
            $query->whereHas('actor', fn ($q) => $q->where(fn ($q) => $q->where('name', 'like', $like)->orWhere('email', 'like', $like)));
        }

        $page = $query->with(['auditable' => function (MorphTo $morph) {
            // A deleted record is exactly what an admin may need to trace, so its name stays readable.
            $morph->withTrashed()->morphWith([
                ...array_fill_keys(self::OF_A_SUPPLIER, ['supplier' => fn ($q) => $q->withTrashed()]),
                SupplierVerificationEvidence::class => ['verification.supplier' => fn ($q) => $q->withTrashed()],
                ModerationAction::class => ['supplier' => fn ($q) => $q->withTrashed(), 'user'],
            ]);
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
            'subject' => $this->subject($log),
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
    private function subject(AuditLog $log): ?string
    {
        $record = $log->auditable;
        if ($record instanceof ModerationAction && $record->supplier_id === null) {
            return $record->user?->name;
        }
        if ($record !== null && in_array($record::class, self::OF_A_SUPPLIER, true)) {
            // Raw attributes: reading a column the model does not have throws outside production.
            $columns = $record->getAttributes();
            $own = $columns['name'] ?? $columns['title'] ?? $columns['caption'] ?? null;

            return implode(' · ', array_filter([$record->getRelationValue('supplier')?->name, $own])) ?: null;
        }

        return match (true) {
            // Deleted for good, such as a category or a template collection: the entry kept its name.
            $record === null => $log->changes['before']['name'] ?? null,
            $record instanceof SupplierVerificationEvidence => $record->verification?->supplier?->name,
            $record instanceof MonthlyRanking => Carbon::parse("{$record->month}-01")->format('F Y'),
            default => in_array($record::class, self::NAMED, true) ? $record->name : null,
        };
    }
}
