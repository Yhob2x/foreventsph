<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\ModerationActionType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Moderation\ModerationActionService;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * User accounts (M33): find, view, suspend and reinstate. Opening one account is audited, and so is every
 * change. Only a super admin changes admin accounts (`admins.manage`), and nobody changes their own.
 */
class UserController extends Controller
{
    private const HISTORY = ['user.suspended', 'user.reinstated'];

    public function __construct(private readonly AuditLogger $audit, private readonly ModerationActionService $decisions, private readonly SupplierVerificationService $reviews) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'role' => ['nullable', Rule::in(['customer', 'supplier', 'admin', 'super_admin'])],
            'status' => ['nullable', Rule::enum(UserStatus::class)],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $page = User::query()->with('roles:id,name')
            ->when(trim($filters['q'] ?? ''), function (Builder $query, string $text): void {
                // "!" is the escape character, so % and _ in a search are plain text on MySQL and SQLite alike.
                $like = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $text).'%';
                $query->where(fn (Builder $q) => $q->whereRaw("name like ? escape '!'", [$like])->orWhereRaw("email like ? escape '!'", [$like])
                    ->orWhere('ulid', $text)); // a link from another admin page
            })
            ->when($filters['role'] ?? null, fn (Builder $q, string $role) => $q->whereHas('roles', fn (Builder $r) => $r->where('name', $role)))
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->latest()->orderByDesc('id')->paginate(20);
        // Never the searched text: it is often a name or an email address.
        if (filled(trim($filters['q'] ?? ''))) {
            $this->audit->record('user.searched', $request->user(), changes: ['found' => $page->total(), 'page' => $page->currentPage()]);
        }

        return response()->json([
            'data' => $page->getCollection()->map(fn (User $user) => $this->summary($user, $request->user()))->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    public function show(Request $request, User $user): JsonResponse
    {
        $this->audit->record('user.viewed', $request->user(), $user);

        return $this->detail($user, $request->user());
    }

    public function suspend(Request $request, User $user): JsonResponse
    {
        return $this->change($request, $user, UserStatus::Active, UserStatus::Suspended, 'user.suspended');
    }

    public function reinstate(Request $request, User $user): JsonResponse
    {
        return $this->change($request, $user, UserStatus::Suspended, UserStatus::Active, 'user.reinstated');
    }

    private function change(Request $request, User $user, UserStatus $from, UserStatus $to, string $action): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($this->canChange($user, $actor), 403);
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:2000'], 'unpublish_businesses' => ['sometimes', 'boolean']]);
        $reason = trim($data['reason']);
        $unpublish = $to === UserStatus::Suspended && ($data['unpublish_businesses'] ?? false);
        abort_if($unpublish && ! $actor->can('suppliers.moderate'), 403);

        $user = DB::transaction(function () use ($user, $actor, $from, $to, $action, $reason, $unpublish): User {
            $locked = User::query()->lockForUpdate()->findOrFail($user->id);
            if ($locked->status !== $from) {
                throw new ApiException(409, 'USER_STATUS_CHANGED', "This account is {$locked->status->value}, so this action does not apply. Reload the page.");
            }
            // A new remember token ends "stay signed in" cookies; open sessions end at their next request (`active`).
            $locked->forceFill(['status' => $to, 'remember_token' => Str::random(60)])->save();
            $this->audit->record($action, $actor, $locked, $reason, ['from' => $from->value, 'to' => $to->value]);
            // A suspended person reads the reason when they try to sign in (GoogleSignInController).
            if ($to === UserStatus::Suspended) {
                $this->decisions->record(ModerationActionType::AccountSuspended, ['user_id' => $locked->id], $actor, $reason);
            } else {
                $this->decisions->lift([ModerationActionType::AccountSuspended], ['user_id' => $locked->id]);
                InAppNotice::toUser($locked, 'account.reinstated', 'Your account is active again', 'An admin lifted the suspension of your account.', '/account');
            }

            if ($unpublish) {
                // Only what this person owns: a business where they only help belongs to somebody else.
                $locked->suppliers()->wherePivot('role', SupplierMemberRole::Owner->value)
                    ->where(fn (Builder $q) => $q->where('suppliers.status', SupplierStatus::Published)->orWhereNotNull('suppliers.paused_at'))
                    ->orderBy('suppliers.id')->get()
                    ->each(fn (Supplier $supplier) => $this->reviews->publicationDecision($supplier, $actor, 'unpublish', $reason));
            }

            return $locked;
        });

        return $this->detail($user, $actor);
    }

    private function canChange(User $user, User $actor): bool
    {
        return ! $user->is($actor) && (! $user->isAdmin() || $actor->can('admins.manage'));
    }

    private function summary(User $user, User $actor): array
    {
        return [
            'id' => $user->ulid,
            'name' => $user->name,
            'email' => $user->email,
            'roles' => $user->roles->pluck('name')->all(),
            'status' => $user->status->value,
            'created_at' => $user->created_at?->toIso8601String(),
            'last_login_at' => $user->last_login_at?->toIso8601String(),
            'can_change_status' => $user->status !== UserStatus::Deactivated && $this->canChange($user, $actor),
        ];
    }

    private function detail(User $user, User $actor): JsonResponse
    {
        $history = AuditLog::query()->with('actor:id,name')
            ->where('auditable_type', $user->getMorphClass())->where('auditable_id', $user->id)
            ->whereIn('action', self::HISTORY)->latest('id')->limit(20)->get();

        return response()->json(['data' => [
            ...$this->summary($user, $actor),
            'businesses' => $user->suppliers()->orderBy('name')->get()->map(fn (Supplier $supplier) => [
                'id' => $supplier->ulid, 'name' => $supplier->name, 'slug' => $supplier->slug, 'status' => $supplier->status->value,
            ])->all(),
            'inquiries_count' => SupplierInquiry::query()->where('customer_user_id', $user->id)->count(),
            'event_requests_count' => $user->eventRequests()->count(),
            'history' => $history->map(fn (AuditLog $log) => [
                'action' => $log->action,
                'reason' => $log->reason,
                'actor' => $log->actor?->name,
                'created_at' => $log->created_at?->toIso8601String(),
            ])->all(),
        ]]);
    }
}
