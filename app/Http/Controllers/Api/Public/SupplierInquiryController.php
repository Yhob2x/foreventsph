<?php

namespace App\Http\Controllers\Api\Public;

use App\Enums\InquiryStatus;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ConsentText;
use App\Models\EventPlan;
use App\Models\EventType;
use App\Models\Location;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\EventPlans\EventPlanService;
use App\Support\LocalDate;
use App\Support\Suppliers\FacebookMessengerUrl;
use App\Support\VisitorAddress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SupplierInquiryController extends Controller
{
    /** BR-112. The route limiter (AppServiceProvider) uses the same numbers. */
    public const HOURLY_IP_LIMIT = 5;

    public const DAILY_CONTACT_LIMIT = 3;

    public function store(Request $request, Supplier $supplier, EventPlanService $plans): JsonResponse
    {
        abort_unless(Supplier::query()->whereKey($supplier->getKey())->publiclyEligible()->exists(), 404);
        abort_if(blank(FacebookMessengerUrl::fromFacebookUrl($supplier->facebook_url)), 422, 'This supplier has not provided a Facebook link that can be opened in Messenger.');

        $data = $request->validate([
            'contact_name' => ['required', 'string', 'min:2', 'max:150'],
            'contact_email' => ['nullable', 'email:rfc', 'max:255'],
            'contact_mobile' => ['nullable', 'string', 'max:20', 'regex:/^(?=(?:\D*\d){7})[+0-9() .-]{7,20}$/'],
            'preferred_contact_method' => ['nullable', 'in:email,mobile,messenger'],
            'event_type' => ['nullable', 'string', 'max:160'],
            'event_date' => ['bail', 'nullable', 'string', 'date', 'after_or_equal:'.LocalDate::today()],
            'location' => ['nullable', 'string', 'max:160'],
            'guest_count' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'budget' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'interest' => ['nullable', 'string', 'max:160'],
            'package' => ['nullable', 'string', 'max:26'],
            'event_plan' => ['nullable', 'string', 'max:26'],
            'message' => ['nullable', 'string', 'max:5000'],
            'consent' => ['accepted'],
            'search' => ['nullable', 'string', 'max:26'], // the search that led here (WP-9.8), not stored with the inquiry
        ], ['contact_mobile' => 'Enter a mobile number like 0917 123 4567.']);

        $consent = ConsentText::current('inquiry.share_with_supplier')->first();
        if ($consent === null) {
            throw ValidationException::withMessages([
                'consent' => 'Inquiry submission is temporarily unavailable. Please try again later.',
            ]);
        }

        $eventTypeId = null;
        if (! empty($data['event_type'])) {
            $eventTypeId = EventType::query()->active()->where('slug', $data['event_type'])->value('id');
            if ($eventTypeId === null) {
                throw ValidationException::withMessages(['event_type' => 'Choose an available event type.']);
            }
        }

        $locationId = null;
        if (! empty($data['location'])) {
            $locationId = Location::query()->active()->where('slug', $data['location'])->value('id');
            if ($locationId === null) {
                throw ValidationException::withMessages(['location' => 'Choose an available event location.']);
            }
        }

        // The service or package the customer picked must be one this supplier lists publicly.
        $interest = trim((string) ($data['interest'] ?? ''));
        $packageId = null;
        if ($interest !== '') {
            $isService = $supplier->services()->where('is_active', true)->pluck('name')->contains($interest);
            $packageId = $supplier->packages()->where('is_active', true)->teamAnswered()->pluck('name', 'id')->search($interest) ?: null;
            if (! $isService && $packageId === null) {
                throw ValidationException::withMessages(['interest' => 'Choose a service or package this supplier offers.']);
            }
            if ($isService) {
                $packageId = null; // Only the name is sent: when both have it, nobody can tell which one was meant.
            }
        }
        // The picked package itself: a name can be shared by a service or another package.
        if (! empty($data['package'])) {
            $packageId = $supplier->packages()->where('is_active', true)->teamAnswered()->where('ulid', $data['package'])->where('name', $interest)->value('id')
                ?? throw ValidationException::withMessages(['interest' => 'Choose a service or package this supplier offers.']);
        }
        $message = trim(($interest !== '' ? "Interested in: {$interest}\n\n" : '').trim((string) ($data['message'] ?? '')));

        // Inquiry history (WP-2.6): link only an active customer account; guests, suppliers and admins stay unlinked.
        $user = $request->user('sanctum');
        // A business cannot inquire with itself: self-inquiries would inflate its response rate and points.
        if ($user instanceof User && $supplier->members()->whereKey($user->id)->exists()) {
            throw ValidationException::withMessages(['supplier' => 'You cannot send an inquiry to your own business.']);
        }
        $customerId = $user instanceof User && $user->status === UserStatus::Active && $user->hasRole('customer') ? $user->id : null;
        // Only a customer account can be answered in Messages; anyone else must leave a way to reply (BR-114).
        if ($customerId === null && blank($data['contact_mobile'] ?? null) && blank($data['contact_email'] ?? null)) {
            throw ValidationException::withMessages(['contact_mobile' => 'Add your mobile number or email, so the supplier can reply.']);
        }

        // Sent from an event plan (WP-6.1): only by someone who may edit it. The supplier is not told about the plan.
        $plan = null;
        if (! empty($data['event_plan'])) {
            $plan = $customerId === null ? null : EventPlan::query()->where('ulid', $data['event_plan'])->first();
            if ($plan?->roleOf($user)?->canEdit() !== true) {
                throw ValidationException::withMessages(['event_plan' => 'This plan is not available. Open it again and retry.']);
            }
        }

        $spamScore = $this->spamScore($message);
        $isSpam = $spamScore >= 60;
        $ipHash = hash_hmac('sha256', VisitorAddress::of($request), (string) config('app.key'));

        $inquiry = DB::transaction(function () use ($supplier, $data, $message, $consent, $eventTypeId, $locationId, $ipHash, $spamScore, $isSpam, $customerId, $plan, $plans, $user, $packageId) {
            $this->assertUnderLimits($supplier, $data, $ipHash);
            $inquiry = new SupplierInquiry;
            $inquiry->forceFill([
                'supplier_id' => $supplier->id,
                'customer_user_id' => $customerId,
                'event_plan_id' => $plan?->id,
                'supplier_package_id' => $packageId,
                'contact_name' => trim($data['contact_name']),
                'contact_email' => isset($data['contact_email']) ? mb_strtolower(trim($data['contact_email'])) : null,
                'contact_mobile' => isset($data['contact_mobile']) ? trim($data['contact_mobile']) : null,
                'preferred_contact_method' => $data['preferred_contact_method'] ?? 'messenger',
                'event_type_id' => $eventTypeId,
                'event_date' => $data['event_date'] ?? null,
                'location_id' => $locationId,
                'guest_count' => $data['guest_count'] ?? null,
                'budget' => $data['budget'] ?? null,
                'message' => $message,
                'status' => InquiryStatus::New,
                'consent_text_id' => $consent->id,
                'consent_given_at' => now(),
                'ip_hash' => $ipHash,
                'spam_score' => $spamScore,
                'is_spam_flagged' => $isSpam,
            ])->save();

            // Spam-flagged inquiries are hidden from the supplier, so they get no notice either.
            if (! $isSpam) {
                InAppNotice::toSupplier($supplier, 'inquiry.received', 'New inquiry', "A customer sent {$supplier->name} an inquiry. Open your inquiries to see the details.", 'inquiries');
            }

            if ($plan !== null) {
                $plans->supplierContacted($plan, $user, $supplier);
            }

            return $inquiry;
        });

        if (! $isSpam) {
            SearchLog::credit($data['search'] ?? null, 'inquiries');
        }

        return response()->json([
            'data' => [
                'id' => $inquiry->ulid,
                'saved' => true,
                'spam_flagged' => $isSpam,
                'supplier_name' => $supplier->name,
                'messenger_url' => FacebookMessengerUrl::fromFacebookUrl($supplier->facebook_url),
            ],
        ], 201);
    }

    /**
     * The route limiter counts after the response, so parallel sends could all pass it. Count again here, one inquiry
     * per supplier at a time.
     * shortcut: parallel sends from one IP to different suppliers can still pass the hourly limit together; add a lock per IP if that is abused.
     *
     * @param  array<string, mixed>  $data
     */
    private function assertUnderLimits(Supplier $supplier, array $data, string $ipHash): void
    {
        Supplier::query()->whereKey($supplier->id)->lockForUpdate()->first();
        $over = SupplierInquiry::query()->where('ip_hash', $ipHash)->where('created_at', '>', now()->subHour())->count() >= self::HOURLY_IP_LIMIT;
        foreach (['contact_email', 'contact_mobile'] as $field) {
            $contact = mb_strtolower(trim((string) ($data[$field] ?? '')));
            $over = $over || ($contact !== '' && SupplierInquiry::query()->where('supplier_id', $supplier->id)->where($field, $contact)
                ->where('created_at', '>', now()->subDay())->count() >= self::DAILY_CONTACT_LIMIT);
        }
        if ($over) {
            throw new ApiException(429, 'RATE_LIMITED', 'You have sent several inquiries already. Please try again later.');
        }
    }

    private function spamScore(string $message): int
    {
        $score = 0;
        if (preg_match_all('/https?:\/\//i', $message) >= 2) {
            $score += 40;
        }
        if (preg_match_all('/(.)\1{9,}/us', $message) > 0) {
            $score += 40;
        }
        if (mb_strlen($message) >= 3000) {
            $score += 20;
        }

        return min(100, $score);
    }
}
