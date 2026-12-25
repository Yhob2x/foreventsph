<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\SupplierMemberRole;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\SubscriptionPayment;
use App\Models\Supplier;
use App\Models\SupplierInvite;
use App\Models\SupplierSubscription;
use App\Models\User;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\SupplierTeamService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** The Team tab (audit R13): members see the team; only owners change it or read its activity. */
class TeamController extends Controller
{
    public function __construct(private readonly SupplierTeamService $team) {}

    public function index(Request $request, Supplier $supplier, EntitlementService $entitlements): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $owner = Gate::allows('manageTeam', $supplier);

        $readOnly = $this->team->readOnlyIds($supplier);
        $members = $supplier->members()->wherePivotNotNull('accepted_at')->orderBy('supplier_users.accepted_at')->get()
            ->map(fn (User $user) => [
                'id' => $user->ulid,
                'name' => $user->name,
                // Emails only to owners, who need them to manage the team.
                'email' => $owner ? $user->email : null,
                'role' => $this->roleName($user->pivot->role),
                'joined_at' => $user->pivot->accepted_at?->toIso8601String(),
                'is_you' => $user->is($request->user()),
                'read_only' => in_array($user->id, $readOnly, true),
            ]);

        $invites = $owner ? SupplierInvite::query()->where('supplier_id', $supplier->id)->pending()->latest('id')->get()
            ->map(fn (SupplierInvite $invite) => $this->inviteData($invite)) : [];

        return response()->json(['data' => [
            'members' => $members,
            'invites' => $invites,
            'can_manage' => $owner,
            'seats' => ['used' => $this->team->seatsUsed($supplier), 'max' => $entitlements->limit($supplier, 'team.max_members')],
        ]]);
    }

    /** The plain link is returned once; the server keeps only its hash. */
    public function invite(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('manageTeam', $supplier);
        $data = $request->validate([
            'email' => ['required', 'string', 'email:rfc', 'max:254'],
            // Single-owner model: invites are for editors; ownership moves only by transfer.
            'role' => ['sometimes', 'in:editor'],
        ]);
        [$invite, $token] = $this->team->invite($supplier, $request->user(), $data['email']);

        return response()->json(['data' => [...$this->inviteData($invite), 'link' => url("/supplier/invite/{$token}")]], 201);
    }

    public function revoke(Request $request, Supplier $supplier, SupplierInvite $invite): Response
    {
        Gate::authorize('manageTeam', $supplier);
        abort_unless($invite->supplier_id === $supplier->id, 404);
        $this->team->revoke($supplier, $request->user(), $invite);

        return response()->noContent();
    }

    public function remove(Request $request, Supplier $supplier, string $member): Response
    {
        Gate::authorize('manageTeam', $supplier);
        $this->team->remove($supplier, $request->user(), User::query()->where('ulid', $member)->firstOrFail());

        return response()->noContent();
    }

    public function leave(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('view', $supplier);
        $this->team->leave($supplier, $request->user());

        return response()->noContent();
    }

    public function transfer(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('manageTeam', $supplier);
        $data = $request->validate([
            'user' => ['required', 'string', 'size:26'],
            'confirm_name' => ['required', 'string', 'max:255'],
        ], ['confirm_name.required' => 'Type the business name to confirm.']);
        $target = User::query()->where('ulid', $data['user'])->first();
        if ($target === null) {
            throw ValidationException::withMessages(['user' => 'Choose a member of your team.']);
        }
        $this->team->transfer($supplier, $request->user(), $target, $data['confirm_name']);

        return response()->noContent();
    }

    /** This business's team changes and plan payments, newest first. */
    public function activity(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('manageTeam', $supplier);
        $page = AuditLog::query()->with('actor:id,name')
            ->where(fn (Builder $q) => $q
                ->where(fn (Builder $q) => $q->where('auditable_type', $supplier->getMorphClass())->where('auditable_id', $supplier->id)->where('action', 'like', 'supplier.team.%'))
                ->orWhere(fn (Builder $q) => $q->where('auditable_type', (new SubscriptionPayment)->getMorphClass())
                    ->whereIn('auditable_id', SubscriptionPayment::query()->select('id')->where('supplier_id', $supplier->id)))
                ->orWhere(fn (Builder $q) => $q->where('auditable_type', (new SupplierSubscription)->getMorphClass())
                    ->whereIn('auditable_id', SupplierSubscription::query()->select('id')->where('supplier_id', $supplier->id))))
            ->latest('id')
            ->paginate(20);
        $details = $this->details(collect($page->items())->filter(fn (AuditLog $log) => str_starts_with($log->action, 'supplier.team.')));

        return response()->json([
            'data' => collect($page->items())->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                // foreventsPh staff confirm or refund payments; their names are not shown to suppliers.
                'actor' => str_starts_with($log->action, 'supplier.team.') || in_array($log->action, ['payment.submitted', 'payment.withdrawn', 'subscription.cancel_requested', 'subscription.resumed'], true)
                    ? $log->actor?->name : 'foreventsPh',
                // Team entries carry only names, emails the owner typed and roles; billing details stay in the Plan tab.
                'details' => $details[$log->id] ?? null,
                'created_at' => $log->created_at?->toIso8601String(),
            ]),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    /**
     * The log keeps ids only, so erasing an account leaves no name or email behind; names are read here, while they exist.
     *
     * @param  Collection<int, AuditLog>  $logs
     * @return array<int, array<string, mixed>> keyed by log id
     */
    private function details(Collection $logs): array
    {
        $changes = $logs->mapWithKeys(fn (AuditLog $log) => [$log->id => $log->changes ?? []]);
        $names = User::withTrashed()->whereIn('ulid', $changes->flatMap(fn (array $c) => [$c['user'] ?? null, $c['from'] ?? null, $c['to'] ?? null])->filter())->pluck('name', 'ulid');
        $emails = SupplierInvite::query()->whereKey($changes->pluck('invite')->filter())->pluck('email', 'id');

        return $changes->map(fn (array $c) => $c
            + (isset($c['invite']) ? ['email' => $emails[$c['invite']] ?? null] : [])
            + (isset($c['user']) ? ['name' => $names[$c['user']] ?? null] : [])
            + (isset($c['from'], $c['to']) ? ['from_name' => $names[$c['from']] ?? null, 'to_name' => $names[$c['to']] ?? null] : []))->all();
    }

    /** @return array<string, mixed> */
    private function inviteData(SupplierInvite $invite): array
    {
        return [
            'id' => $invite->id,
            'email' => $invite->email,
            'role' => $this->roleName($invite->role),
            'expires_at' => $invite->expires_at->toIso8601String(),
        ];
    }

    private function roleName(SupplierMemberRole|string $role): string
    {
        $role = $role instanceof SupplierMemberRole ? $role : SupplierMemberRole::from($role);

        return $role === SupplierMemberRole::Owner ? 'owner' : 'editor';
    }
}
