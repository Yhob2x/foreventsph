<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\ModerationActionType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Moderation\ModerationActionService;
use App\Services\Suppliers\SupplierRecognition;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SupplierReviewController extends Controller
{
    public function __construct(
        private readonly SupplierVerificationService $reviews,
        private readonly AuditLogger $audit,
        private readonly ModerationActionService $decisions,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(array_column(SupplierStatus::cases(), 'value'))],
            'q' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:160'],
            'plan' => ['nullable', 'string', 'max:64'],
            'verification' => ['nullable', Rule::enum(VerificationStatus::class)],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $query = Supplier::query()->with(['baseLocation:id,name', 'categories', 'serviceAreas'])
            ->withCount(['services', 'packages', 'portfolioItems']);
        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['q'])) {
            $query->where('name', 'like', '%'.addcslashes($filters['q'], '%_\\').'%');
        }
        // The directory's filters (WP-9.33): the base town, and the plan that counts now.
        $query->when($filters['category'] ?? null, fn (Builder $q, string $slug) => $q->whereHas('categories', fn (Builder $c) => $c->where('slug', $slug)))
            ->when($filters['location'] ?? null, fn (Builder $q, string $slug) => $q->whereHas('baseLocation', fn (Builder $l) => $l->where('slug', $slug)))
            ->when($filters['verification'] ?? null, fn (Builder $q, string $status) => $q->where('verification_status', $status));
        $plans = SubscriptionPlan::query()->orderBy('id')->get(['id', 'code', 'name', 'is_default']);
        if ($plan = $plans->firstWhere('code', $filters['plan'] ?? null)) {
            // The default plan has no subscription row.
            $plan->is_default
                ? $query->whereDoesntHave('subscriptions', fn (Builder $s) => $s->current())
                : $query->whereHas('subscriptions', fn (Builder $s) => $s->current()->where('subscription_plan_id', $plan->id));
        }
        // Whoever waits longest comes first.
        if (($filters['status'] ?? null) === SupplierStatus::PendingReview->value) {
            $query->oldest('submitted_at')->orderBy('id');
        } else {
            $query->latest('submitted_at')->orderByDesc('id');
        }

        $page = $query->paginate(20)->through(fn (Supplier $supplier) => $this->summary($supplier));

        return response()->json(['data' => $page->items(), 'meta' => [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
        ], 'plans' => $plans->map->only(['code', 'name'])->all()]);
    }

    public function show(Request $request, string $supplier): JsonResponse
    {
        $record = Supplier::query()->with(['baseLocation:id,name', 'categories', 'serviceAreas', 'eventTypes', 'services', 'packages', 'portfolioItems.mediaAsset', 'members', 'logo', 'cover'])
            ->where('ulid', $supplier)->firstOrFail();
        $this->audit->record('supplier.publication.review_viewed', $request->user(), $record, changes: [
            'status' => $record->status->value,
        ]);
        // Only publicly visible photos can be picked for Best of foreventsPh (WP-2.4).
        $public = PortfolioItem::query()->publiclyVisible()->where('supplier_id', $record->id)->pluck('id')->flip();

        return response()->json(['data' => [
            ...$this->summary($record),
            'description' => $record->description,
            'tagline' => $record->tagline,
            'address_line' => $record->address_line,
            'logo_url' => $this->imageUrl($record->logo),
            'cover_url' => $this->imageUrl($record->cover),
            'service_areas' => $record->serviceAreas->pluck('name'),
            // Who is behind the business, with the way to their account (Users).
            'members' => $record->members->map(fn (User $member) => [
                'id' => $member->ulid, 'name' => $member->name, 'email' => $member->email,
                'role' => $member->pivot->role->value, 'account_status' => $member->status->value,
            ])->sortBy(fn (array $member) => $member['role'] === SupplierMemberRole::Owner->value ? 0 : 1)->values(),
            'public_email' => $record->public_email,
            'public_phone' => $record->public_phone,
            'website_url' => $record->website_url,
            'facebook_url' => $record->facebook_url,
            'instagram_url' => $record->instagram_url,
            'tiktok_url' => $record->tiktok_url,
            'shared_contacts' => $this->reviews->sharedContacts($record),
            'event_types' => $record->eventTypes->pluck('name'),
            'services' => $record->services->map(fn ($item) => ['id' => $item->ulid, 'removed' => $item->removed_at !== null, 'name' => $item->name, 'description' => $item->description, 'is_active' => $item->is_active]),
            'packages' => $record->packages->map(fn ($item) => ['id' => $item->ulid, 'removed' => $item->removed_at !== null, 'is_active' => $item->is_active, 'name' => $item->name, 'description' => $item->description, 'price_type' => $item->price_type->value, 'price_from' => $item->price_from, 'price_to' => $item->price_to, 'price_basis' => $item->priceBasis()]),
            // Admins review every photo, hidden ones included (WP-2.3a).
            'portfolio' => $record->portfolioItems->map(fn ($item) => [
                'id' => $item->ulid,
                'thumb_url' => $item->mediaAsset?->publicVariants()['thumb']['url'] ?? $item->mediaAsset?->publicVariants()['card']['url'] ?? null,
                'video_url' => $item->external_video_url,
                'caption' => $item->caption,
                'alt_text' => $item->alt_text,
                'visibility' => $item->visibility->value,
                'moderation_status' => $item->moderation_status->value,
                'type' => $item->item_type->value,
                'processing_status' => $item->mediaAsset?->processing_status?->value,
                'variants' => $item->mediaAsset?->publicVariants() ?? [],
                'publicly_visible' => $public->has($item->id),
                'curated' => $item->curated_at !== null,
            ]),
            // Badges with their rule and whether an admin removed one (recognition audit R-2, D-7).
            'badges' => collect(app(SupplierRecognition::class)->badgeStates($record))
                ->map(fn (array $state, string $key) => ['key' => $key, ...$state, 'revocable' => in_array($key, SupplierRecognition::REVOCABLE, true)])->values(),
        ]]);
    }

    /** Removes a badge from a supplier, or gives it back (D-7). Always with a written reason; the supplier reads the reason of a removal. */
    public function badge(Request $request, string $supplier, string $badge, SupplierRecognition $recognition): JsonResponse
    {
        abort_unless(in_array($badge, SupplierRecognition::REVOCABLE, true), 404);
        $data = $request->validate([
            'revoked' => ['required', 'boolean'],
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        $record = DB::transaction(function () use ($request, $supplier, $badge, $data) {
            $record = Supplier::where('ulid', $supplier)->lockForUpdate()->firstOrFail();
            $revoked = collect($record->revoked_badges ?? []);
            if ($revoked->contains($badge) === $data['revoked']) {
                throw new ApiException(409, 'BADGE_UNCHANGED', 'Another admin already did this. Reload the page.');
            }
            $revoked = $data['revoked'] ? $revoked->push($badge) : $revoked->reject(fn ($key) => $key === $badge);
            $record->forceFill(['revoked_badges' => $revoked->isEmpty() ? null : $revoked->values()->all()])->saveQuietly();
            $this->audit->record($data['revoked'] ? 'supplier.badge_revoked' : 'supplier.badge_restored', $request->user(), $record,
                reason: $data['reason'], changes: ['badge' => $badge]);
            $about = ['supplier_id' => $record->id, 'badge' => $badge];
            $label = SupplierRecognition::BADGES[$badge]['label'];
            if ($data['revoked']) {
                $this->decisions->record(ModerationActionType::BadgeRemoved, $about, $request->user(), $data['reason']);
                InAppNotice::toSupplier($record, 'supplier.badge_revoked', 'A badge was removed', "{$record->name} no longer shows the badge “{$label}”. The reason is on your dashboard.", '');
            } else {
                $this->decisions->lift([ModerationActionType::BadgeRemoved], $about);
                InAppNotice::toSupplier($record, 'supplier.badge_restored', 'A badge was restored', "{$record->name} can show the badge “{$label}” again.", '');
            }

            return $record;
        });

        return response()->json(['data' => ['key' => $badge, 'revoked' => $data['revoked'], 'badges' => $recognition->badges($record)]]);
    }

    public function publish(Request $request, string $supplier): JsonResponse
    {
        return $this->decide($request, $supplier, 'publish', false);
    }

    public function unpublish(Request $request, string $supplier): JsonResponse
    {
        return $this->decide($request, $supplier, 'unpublish', true);
    }

    public function reject(Request $request, string $supplier): JsonResponse
    {
        return $this->decide($request, $supplier, 'reject', true);
    }

    public function suspend(Request $request, string $supplier): JsonResponse
    {
        return $this->decide($request, $supplier, 'suspend', true);
    }

    public function reinstate(Request $request, string $supplier): JsonResponse
    {
        $publish = $request->validate(['publish' => ['sometimes', 'boolean']])['publish'] ?? false;

        return $this->decide($request, $supplier, $publish ? 'reinstate_publish' : 'reinstate', true);
    }

    private function decide(Request $request, string $ulid, string $action, bool $requiresReason): JsonResponse
    {
        $data = $request->validate([
            'reason' => [$requiresReason ? 'required' : 'nullable', 'string', 'min:5', 'max:2000'],
            // The name and Facebook link the admin was looking at.
            'seen' => ['sometimes', 'array:name,facebook_url'],
            'seen.name' => ['required_with:seen', 'string'],
            'seen.facebook_url' => ['nullable', 'string'],
        ]);
        $record = Supplier::where('ulid', $ulid)->firstOrFail();
        $seen = isset($data['seen']) ? ['name' => $data['seen']['name'], 'facebook_url' => $data['seen']['facebook_url'] ?? null] : null;
        $updated = $this->reviews->publicationDecision($record, $request->user(), $action, $data['reason'] ?? null, seen: $seen);

        return response()->json(['data' => $this->summary($updated)]);
    }

    private function imageUrl(?MediaAsset $image): ?string
    {
        $variants = $image?->publicVariants() ?? [];

        return $variants['card']['url'] ?? $variants['large']['url'] ?? $variants['thumb']['url'] ?? null;
    }

    private function summary(Supplier $supplier): array
    {
        return [
            'id' => $supplier->ulid,
            'name' => $supplier->name,
            'slug' => $supplier->slug,
            'status' => $supplier->status->value,
            'paused' => $supplier->paused_at !== null,
            'status_reason' => $supplier->status_reason,
            // Published but not public: what it still needs, in words.
            'missing_for_visibility' => $supplier->missingForVisibility(),
            'verification_status' => $supplier->verification_status->value,
            'completeness_score' => $supplier->completeness_score,
            'base_location' => $supplier->baseLocation?->name,
            'categories' => $supplier->categories->pluck('name'),
            'service_count' => $supplier->services_count ?? $supplier->services->count(),
            'package_count' => $supplier->packages_count ?? $supplier->packages->count(),
            'portfolio_count' => $supplier->portfolio_items_count ?? $supplier->portfolioItems->count(),
            'submitted_at' => $supplier->submitted_at?->toIso8601String(),
            'published_at' => $supplier->published_at?->toIso8601String(),
        ];
    }
}
