<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ConsentText;
use App\Models\Supplier;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Whether foreventsPh may show this business in its own social media posts (WP-9.19). Off until the owner turns it on. */
class PromoConsentController extends Controller
{
    private const KEY = 'supplier.promotional_use';

    public function show(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return $this->answer($request, $supplier);
    }

    public function update(Request $request, Supplier $supplier, AuditLogger $audit): JsonResponse
    {
        Gate::authorize('updateIdentity', $supplier);
        $agree = (bool) $request->validate(['agree' => ['required', 'boolean']])['agree'];
        DB::transaction(function () use ($request, $supplier, $agree, $audit): void {
            $supplier = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
            if ($agree === ($supplier->promo_consent_at !== null)) {
                return;
            }
            // Taking it back always works; a suspended business gives nothing new.
            throw_if($agree && $supplier->status === SupplierStatus::Suspended, ApiException::supplierSuspended());
            $text = $agree ? ConsentText::current(self::KEY)->firstOrFail() : null;
            $supplier->forceFill(['promo_consent_at' => $agree ? now() : null, 'promo_consent_text_id' => $text?->id, 'promo_consent_by_user_id' => $agree ? $request->user()->id : null])->save();
            $audit->record($agree ? 'supplier.promo_consent_given' : 'supplier.promo_consent_withdrawn', $request->user(), $supplier, changes: $text === null ? null : ['text_version' => $text->version]);
        });

        return $this->answer($request, $supplier->refresh());
    }

    private function answer(Request $request, Supplier $supplier): JsonResponse
    {
        return response()->json(['data' => [
            'agreed' => $supplier->promo_consent_at !== null,
            'agreed_at' => $supplier->promo_consent_at?->toISOString(),
            'can_change' => Gate::forUser($request->user())->allows('updateIdentity', $supplier),
            'text' => ConsentText::current(self::KEY)->value('body'),
        ]]);
    }
}
