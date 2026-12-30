<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\FeatureValueType;
use App\Enums\SettingValueType;
use App\Http\Controllers\Controller;
use App\Jobs\ApplyPlanPhotoCaps;
use App\Models\PlatformSetting;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Services\Billing\FeaturedWeekService;
use App\Services\Billing\PaymentFiles;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Admin plan editor (WP-4.1, §10.1): prices, offering and limits live in the database. Every change is audited. */
class PlanController extends Controller
{
    public function index(): JsonResponse
    {
        $features = SubscriptionFeature::query()->orderBy('sort_order')->get();
        $plans = SubscriptionPlan::query()->with('limits.feature')->withCount(['subscriptions as current_subscribers' => fn ($q) => $q->current()])
            ->orderBy('sort_order')->orderBy('id')->get();

        return response()->json(['data' => [
            'plans' => $plans->map(fn (SubscriptionPlan $plan) => [
                'code' => $plan->code,
                'name' => $plan->name,
                'description' => $plan->description,
                'price_monthly' => $plan->price_monthly,
                'price_annual' => $plan->price_annual,
                'is_default' => $plan->is_default,
                'is_active' => $plan->is_active,
                'is_public' => $plan->is_public,
                'sort_order' => $plan->sort_order,
                'current_subscribers' => $plan->current_subscribers,
                'limits' => $plan->limits->mapWithKeys(fn (SubscriptionLimit $l) => [$l->feature->feature_key => $l->value]),
            ]),
            'features' => $features->map(fn (SubscriptionFeature $f) => [
                'key' => $f->feature_key, 'name' => $f->name, 'type' => $f->value_type->value, 'allowed_values' => $f->allowed_values,
            ]),
            'settings' => [
                'payment_instructions' => SubscriptionService::paymentInstructions(),
                'payment_qr' => PaymentFiles::qrVersion(),
                'subscription_grace_days' => SubscriptionService::graceDays(),
                'featured_week_price' => FeaturedWeekService::price(),
                'featured_week_min_businesses' => FeaturedWeekService::minBusinesses(),
            ],
        ]]);
    }

    public function update(Request $request, SubscriptionPlan $plan, AuditLogger $audit, EntitlementService $entitlements): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'min:2', 'max:100'],
            'description' => ['sometimes', 'nullable', 'string', 'max:500'],
            'price_monthly' => ['sometimes', 'numeric', 'min:0', 'max:999999.99'],
            'price_annual' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:9999999.99'],
            'is_active' => ['sometimes', 'boolean'],
            'is_public' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:10000'],
            'limits' => ['sometimes', 'array'],
            'limits.*' => ['string', 'max:64'],
        ]);
        if ($plan->is_default) {
            // The fallback plan stays free, active and listed (§10.3).
            foreach (['is_active' => false, 'is_public' => false] as $field => $blocked) {
                if (array_key_exists($field, $data) && (bool) $data[$field] === $blocked) {
                    throw ValidationException::withMessages([$field => 'The default plan must stay active and listed.']);
                }
            }
            if (isset($data['price_monthly']) && (float) $data['price_monthly'] !== 0.0) {
                throw ValidationException::withMessages(['price_monthly' => 'The default plan is free.']);
            }
        }
        $limits = $data['limits'] ?? [];
        unset($data['limits']);
        $features = SubscriptionFeature::query()->whereIn('feature_key', array_keys($limits))->get()->keyBy('feature_key');
        foreach ($limits as $key => $value) {
            $feature = $features[$key] ?? throw ValidationException::withMessages(["limits.{$key}" => 'Unknown feature.']);
            $ok = match ($feature->value_type) {
                FeatureValueType::Integer => $value === 'unlimited' || (ctype_digit($value) && (int) $value <= 100000),
                FeatureValueType::Boolean => in_array($value, ['true', 'false'], true),
                FeatureValueType::Enum => in_array($value, $feature->allowed_values ?? [], true),
            };
            // With no place left, every business on the plan would go offline (BR-001).
            if (! $ok || ($key === 'service_areas.max' && $value !== 'unlimited' && (int) $value < 1)) {
                throw ValidationException::withMessages(["limits.{$key}" => "Not a valid value for {$feature->name}."]);
            }
        }

        $limitsChanged = DB::transaction(function () use ($plan, $data, $limits, $features, $request, $audit) {
            $changes = [];
            $plan->fill($data);
            foreach ($plan->getDirty() as $field => $after) {
                $changes[$field] = ['before' => $plan->getOriginal($field), 'after' => $after];
            }
            $plan->save();
            $limitsChanged = false;
            foreach ($limits as $key => $value) {
                $limit = SubscriptionLimit::query()->firstOrNew(['subscription_plan_id' => $plan->id, 'subscription_feature_id' => $features[$key]->id]);
                if ($limit->exists && $limit->value === $value) {
                    continue;
                }
                $changes["limits.{$key}"] = ['before' => $limit->value, 'after' => $value];
                $limit->value = $value;
                $limit->save();
                $limitsChanged = $limitsChanged || in_array($key, ['portfolio.max_photos', 'catalog.max_photos', 'service_areas.max'], true);
            }
            if ($changes !== []) {
                $audit->record('plan.updated', $request->user(), $plan, changes: $changes);
            }

            return $limitsChanged;
        });
        $entitlements->flush();
        if ($limitsChanged) {
            ApplyPlanPhotoCaps::dispatch($plan->id);
        }

        return $this->index();
    }

    public function updateSettings(Request $request, AuditLogger $audit): JsonResponse
    {
        $data = $request->validate([
            'payment_instructions' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'subscription_grace_days' => ['sometimes', 'integer', 'min:0', 'max:60'],
            'featured_week_price' => ['sometimes', 'numeric', 'min:1', 'max:99999.99'],
            'featured_week_min_businesses' => ['sometimes', 'integer', 'min:1', 'max:1000'],
        ]);
        DB::transaction(function () use ($data, $request, $audit) {
            $changes = [];
            foreach ([
                SubscriptionService::INSTRUCTIONS_KEY => ['payment_instructions', SettingValueType::String, SubscriptionService::paymentInstructions()],
                SubscriptionService::GRACE_KEY => ['subscription_grace_days', SettingValueType::Integer, SubscriptionService::graceDays()],
                FeaturedWeekService::PRICE_KEY => ['featured_week_price', SettingValueType::Decimal, FeaturedWeekService::price()],
                FeaturedWeekService::MIN_BUSINESSES_KEY => ['featured_week_min_businesses', SettingValueType::Integer, FeaturedWeekService::minBusinesses()],
            ] as $key => [$field, $type, $before]) {
                if (! array_key_exists($field, $data)) {
                    continue;
                }
                $after = match ($type) {
                    SettingValueType::Integer => (int) $data[$field],
                    SettingValueType::Decimal => number_format((float) $data[$field], 2, '.', ''),
                    default => trim((string) $data[$field]),
                };
                if ($after === $before) {
                    continue;
                }
                PlatformSetting::query()->firstOrNew(['setting_key' => $key])
                    ->forceFill(['value' => $after, 'value_type' => $type, 'updated_by_user_id' => $request->user()->id])->save();
                $changes[$field] = ['before' => $before, 'after' => $after];
            }
            if ($changes !== []) {
                $audit->record('billing.settings_updated', $request->user(), changes: $changes);
            }
        });

        return $this->index();
    }

    public function qr(): StreamedResponse
    {
        return PaymentFiles::show(PaymentFiles::qrPath());
    }

    /** The QR picture suppliers scan to pay (WP-4.10). */
    public function storeQr(Request $request, AuditLogger $audit): JsonResponse
    {
        $request->validate(['image' => PaymentFiles::RULES], PaymentFiles::messages('image'));
        $this->changeQr($request, $audit, fn () => PaymentFiles::keepQr($request->file('image')));

        return $this->index();
    }

    public function destroyQr(Request $request, AuditLogger $audit): JsonResponse
    {
        $this->changeQr($request, $audit, fn () => '');

        return $this->index();
    }

    /** Money goes where this picture points, so every change is audited. @param  Closure(): string  $path */
    private function changeQr(Request $request, AuditLogger $audit, Closure $path): void
    {
        DB::transaction(function () use ($request, $audit, $path): void {
            $before = PaymentFiles::qrPath();
            $after = $path();
            if ($before === null && $after === '') {
                return;
            }
            PlatformSetting::query()->firstOrNew(['setting_key' => PaymentFiles::QR_KEY])
                ->forceFill(['value' => $after, 'value_type' => SettingValueType::String, 'updated_by_user_id' => $request->user()->id])->save();
            $audit->record('billing.settings_updated', $request->user(), changes: ['payment_qr' => ['before' => $before, 'after' => $after ?: null]]);
            if ($before !== null) {
                DB::afterCommit(fn () => PaymentFiles::delete($before));
            }
        });
    }
}
