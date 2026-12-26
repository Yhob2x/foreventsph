<?php

namespace App\Support\Audit;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Writes append-only audit entries (MASTER_BLUEPRINT §13). Never pass passwords, tokens or
 * customer contact details in $changes.
 */
class AuditLogger
{
    public function __construct(private readonly ?Request $request = null) {}

    /**
     * @param  array<string, mixed>|null  $changes
     */
    public function record(
        string $action,
        ?User $actor = null,
        ?Model $auditable = null,
        ?string $reason = null,
        ?array $changes = null,
        ?string $actorRole = null,
    ): AuditLog {
        $log = new AuditLog;
        $log->forceFill([
            'actor_user_id' => $actor?->id,
            'actor_role' => $actorRole ?? ($actor === null ? 'system' : $actor->getRoleNames()->first()),
            'action' => $action,
            'auditable_type' => $auditable?->getMorphClass(),
            'auditable_id' => $auditable?->getKey(),
            'reason' => $reason,
            'changes' => $changes,
            'ip_hash' => $this->ipHash(),
            // Scrubbed: MySQL refuses invalid UTF-8, so such a header would stop the row, and the action with it.
            'user_agent' => $this->request?->userAgent() !== null ? Str::limit(mb_scrub($this->request->userAgent(), 'UTF-8'), 250, '') : null,
            'request_id' => $this->request?->attributes->get('request_id'),
        ])->save();

        return $log;
    }

    /**
     * HMAC of the client IP with a dedicated key (never APP_KEY). Without a key, no IP is stored.
     */
    private function ipHash(): ?string
    {
        $key = (string) config('app.identifier_hash_key');
        $ip = $this->request?->ip();

        return $key !== '' && $ip !== null ? hash_hmac('sha256', $ip, $key) : null;
    }
}
