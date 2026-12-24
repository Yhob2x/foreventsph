<?php

namespace Tests\Feature\Database;

use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CreateAdminCommandTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_creates_a_verified_admin_from_prompted_credentials(): void
    {
        $this->artisan('app:create-admin', ['email' => 'Admin@Example.test'])
            ->expectsQuestion('Full name', 'Platform Admin')
            ->expectsQuestion('Password (min. 12 characters)', 'a-strong-admin-pass')
            ->expectsQuestion('Repeat the password', 'a-strong-admin-pass')
            ->assertSuccessful();

        $user = User::where('email', 'admin@example.test')->sole();
        $this->assertTrue($user->hasRole('admin'));
        $this->assertFalse($user->hasRole('super_admin'));
        $this->assertTrue($user->hasVerifiedEmail());
        $this->assertTrue(AuditLog::where('action', 'admin.created')->where('actor_role', 'system')->exists());
    }

    public function test_super_option_grants_super_admin(): void
    {
        $this->artisan('app:create-admin', ['email' => 'root@example.test', '--super' => true])
            ->expectsQuestion('Full name', 'Owner')
            ->expectsQuestion('Password (min. 12 characters)', 'a-strong-admin-pass')
            ->expectsQuestion('Repeat the password', 'a-strong-admin-pass')
            ->assertSuccessful();

        $this->assertTrue(User::where('email', 'root@example.test')->sole()->hasRole('super_admin'));
    }

    public function test_rejects_weak_or_mismatched_passwords_and_duplicate_emails(): void
    {
        $this->artisan('app:create-admin', ['email' => 'admin@example.test'])
            ->expectsQuestion('Full name', 'Admin')
            ->expectsQuestion('Password (min. 12 characters)', 'a-strong-admin-pass')
            ->expectsQuestion('Repeat the password', 'other')
            ->assertFailed();

        $this->artisan('app:create-admin', ['email' => 'admin@example.test'])
            ->expectsQuestion('Full name', 'Admin')
            ->expectsQuestion('Password (min. 12 characters)', 'elevenchars')
            ->expectsQuestion('Repeat the password', 'elevenchars')
            ->assertFailed();

        User::factory()->create(['email' => 'taken@example.test']);
        $this->artisan('app:create-admin', ['email' => 'taken@example.test'])
            ->expectsQuestion('Full name', 'Admin')
            ->expectsQuestion('Password (min. 12 characters)', 'a-strong-admin-pass')
            ->expectsQuestion('Repeat the password', 'a-strong-admin-pass')
            ->assertFailed();

        $this->assertFalse(User::role('admin')->exists());
    }
}
