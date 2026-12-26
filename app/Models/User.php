<?php

namespace App\Models;

use App\Enums\UserStatus;
use App\Models\Concerns\HasPublicUlid;
use App\Notifications\ResetAdminPassword;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

/**
 * Roles, status and two-factor fields are never mass-assignable (USER_ROLES_PERMISSIONS §1.4).
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasPublicUlid, HasRoles, Notifiable, SoftDeletes, TwoFactorAuthenticatable;

    /**
     * @return array<string, mixed>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'status' => UserStatus::class,
            'last_login_at' => 'datetime',
            'two_factor_confirmed_at' => 'datetime',
            'deletion_requested_at' => 'datetime',
            'plan_publishing_suspended_at' => 'datetime',
        ];
    }

    /** @return HasOne<UserProfile, $this> */
    public function profile(): HasOne
    {
        return $this->hasOne(UserProfile::class);
    }

    /**
     * Categories picked during onboarding; they target the user's own "For you" feed.
     *
     * @return BelongsToMany<SupplierCategory, $this>
     */
    public function interests(): BelongsToMany
    {
        return $this->belongsToMany(SupplierCategory::class, 'user_category_interests')->withTimestamps();
    }

    /**
     * Suppliers this user saved (WP-2.2). Private to the user.
     *
     * @return BelongsToMany<Supplier, $this>
     */
    public function favoriteSuppliers(): BelongsToMany
    {
        return $this->belongsToMany(Supplier::class, 'favorites')->withTimestamps();
    }

    /** Event requests this customer submitted (WP-2.5). Private to the customer and admins. @return HasMany<EventRequest, $this> */
    public function eventRequests(): HasMany
    {
        return $this->hasMany(EventRequest::class, 'customer_user_id');
    }

    /** Event plans this user owns (WP-6.1); private to them and the people they invite. @return HasMany<EventPlan, $this> */
    public function eventPlans(): HasMany
    {
        return $this->hasMany(EventPlan::class, 'owner_user_id');
    }

    /** @return BelongsToMany<Supplier, $this> */
    public function suppliers(): BelongsToMany
    {
        return $this->belongsToMany(Supplier::class, 'supplier_users')
            ->using(SupplierUser::class)
            ->withPivot(['id', 'role', 'invited_by_user_id', 'accepted_at'])
            ->withTimestamps();
    }

    /** Null for admins, so "stay signed in" cookies never work for them, whenever they were issued. */
    public function getRememberToken(): ?string
    {
        return $this->isAdmin() ? null : parent::getRememberToken();
    }

    /** @param  string  $token */
    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new ResetAdminPassword($token));
    }

    public function isAdmin(): bool
    {
        return $this->hasAnyRole(['admin', 'super_admin']);
    }

    /** A super admin also signs in with a code from a phone (BR-313); until that is set up, the admin area stays closed. */
    public function mustSetUpTwoFactor(): bool
    {
        return $this->hasRole('super_admin') && ! $this->hasEnabledTwoFactorAuthentication();
    }
}
