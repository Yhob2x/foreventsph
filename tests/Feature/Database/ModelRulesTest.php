<?php

namespace Tests\Feature\Database;

use App\Enums\LocationType;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Fortify\Actions\EnableTwoFactorAuthentication;
use LogicException;
use Tests\TestCase;

class ModelRulesTest extends TestCase
{
    use RefreshDatabase;

    private function eligibleSupplier(): Supplier
    {
        $supplier = Supplier::factory()->published()->create();
        $category = SupplierCategory::create(['name' => 'Test Category', 'slug' => 'test-category-'.$supplier->id, 'is_active' => true]);
        $area = Location::create(['type' => LocationType::City, 'name' => 'Test City', 'slug' => 'test-city-'.$supplier->id, 'is_active' => true]);
        $supplier->categories()->attach($category);
        $supplier->serviceAreas()->attach($area);

        return $supplier;
    }

    public function test_public_eligibility_requires_published_status_category_and_service_area(): void
    {
        $eligible = $this->eligibleSupplier();

        $draft = $this->eligibleSupplier();
        $draft->forceFill(['status' => SupplierStatus::Draft])->save();

        $noArea = $this->eligibleSupplier();
        $noArea->serviceAreas()->detach();

        $inactiveCategory = $this->eligibleSupplier();
        $inactiveCategory->categories()->update(['is_active' => false]);

        $suspended = $this->eligibleSupplier();
        $suspended->forceFill(['status' => SupplierStatus::Suspended])->save();

        $deleted = $this->eligibleSupplier();
        $deleted->delete();

        $this->assertSame([$eligible->id], Supplier::publiclyEligible()->pluck('id')->all());
    }

    public function test_public_entities_get_a_ulid_while_keeping_integer_ids(): void
    {
        $supplier = Supplier::factory()->create();
        $user = User::factory()->create();

        // Laravel stores ULIDs in lowercase Crockford base32.
        $this->assertMatchesRegularExpression('/^[0-9a-hjkmnp-tv-z]{26}$/', $supplier->ulid);
        $this->assertMatchesRegularExpression('/^[0-9a-hjkmnp-tv-z]{26}$/', $user->ulid);
        $this->assertIsInt($supplier->id);
        $this->assertIsInt($user->getKey());
    }

    public function test_status_roles_and_verification_fields_are_not_mass_assignable(): void
    {
        foreach (['status', 'two_factor_secret', 'deleted_at'] as $field) {
            $this->assertNotContains($field, (new User)->getFillable());
        }

        foreach (['status', 'verification_status', 'verified_at', 'completeness_score', 'slug', 'ulid'] as $field) {
            $this->assertNotContains($field, (new Supplier)->getFillable());
        }
    }

    public function test_user_two_factor_secret_is_encrypted_at_rest_and_hidden(): void
    {
        // Fortify's setup action encrypts the secret and recovery codes (ADR-0007).
        $user = User::factory()->create();
        app(EnableTwoFactorAuthentication::class)($user);
        $secret = decrypt($user->fresh()->two_factor_secret);

        $raw = $user->newQuery()->toBase()->where('id', $user->id)->first(['two_factor_secret', 'two_factor_recovery_codes']);
        $this->assertStringNotContainsString($secret, $raw->two_factor_secret);
        $this->assertStringNotContainsString($user->fresh()->recoveryCodes()[0], $raw->two_factor_recovery_codes);
        $this->assertArrayNotHasKey('two_factor_secret', $user->fresh()->toArray());
    }

    public function test_audit_logs_are_append_only(): void
    {
        $log = new AuditLog;
        $log->forceFill(['action' => 'test.created'])->save();

        $this->assertNotNull($log->fresh()->created_at);

        $this->expectException(LogicException::class);
        $log->forceFill(['action' => 'test.changed'])->save();
    }
}
