<?php

namespace Tests\Concerns;

use App\Models\PlatformSetting;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/** A published business on Free, its owner, a super admin, Pro on sale and payments open. Synthetic values only. */
trait BillingFixtures
{
    use PublicPortfolioFixtures;

    private Supplier $supplier;

    private User $owner;

    private User $admin;

    /** Laravel runs this for every test class that uses the trait, after the database is ready. */
    protected function setUpBillingFixtures(): void
    {
        Storage::fake('local');
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        SubscriptionPlan::where('code', 'pro')->update(['is_public' => true]);
        PlatformSetting::forceCreate(['setting_key' => SubscriptionService::INSTRUCTIONS_KEY, 'value' => 'GCash 0900 000 0000 (test)', 'value_type' => 'string']);
        $this->supplier = $this->publicSupplier();
        $this->owner = $this->memberOf($this->supplier);
        $this->owner->assignRole('supplier');
        $this->admin = User::factory()->withTwoFactor()->create();
        $this->admin->assignRole('super_admin');
    }

    /** Another paid plan on sale, with the limits of Pro except its photos: for moving between two paid plans. */
    private function secondPlan(string $code = 'premium', string $price = '399.00', int $photos = 20): SubscriptionPlan
    {
        $plan = SubscriptionPlan::query()->forceCreate([
            'code' => $code, 'name' => Str::headline($code), 'price_monthly' => $price, 'price_annual' => number_format((float) $price * 10, 2, '.', ''),
            'is_default' => false, 'is_active' => true, 'is_public' => true, 'sort_order' => 30,
        ]);
        foreach (SubscriptionPlan::where('code', 'pro')->sole()->limits()->with('feature')->get() as $limit) {
            $plan->limits()->create(['subscription_feature_id' => $limit->subscription_feature_id, 'value' => $limit->feature->feature_key === 'portfolio.max_photos' ? (string) $photos : $limit->value]);
        }

        return $plan;
    }

    /** Sends a payment and confirms it; returns its public id. */
    private function confirmed(string $plan, array $overrides = []): string
    {
        $payment = $this->checkout($plan, $overrides)->assertCreated()->json('data.id');
        $this->actingAs($this->admin)->postJson("/api/v1/admin/payments/{$payment}/confirm")->assertOk();

        return $payment;
    }

    private function checkout(string $plan, array $overrides = []): TestResponse
    {
        return $this->actingAs($this->owner)->postJson($this->url('billing/checkout'), $this->body($plan, $overrides));
    }

    private function body(string $plan, array $overrides = []): array
    {
        return [...['plan_code' => $plan, 'billing_interval' => 'monthly', 'method' => 'gcash_manual', 'payer_reference' => 'REF-123456', 'receipt' => UploadedFile::fake()->image('receipt.png', 60, 120), 'idempotency_key' => (string) Str::uuid()], ...$overrides];
    }

    private function url(string $path): string
    {
        return "/api/v1/supplier/businesses/{$this->supplier->ulid}/{$path}";
    }
}
