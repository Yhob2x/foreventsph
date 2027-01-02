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
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SupplierInquiryController extends Controller
{
    /** BR-112: saved inquiries an hour, per customer account, or per contact detail of a guest. */
    public const HOURLY_LIMIT = 5;

    /** BR-112: an hour, all guests behind one address together. Many people can share it, so signed-in customers do not count here. */
    public const HOURLY_GUEST_IP_LIMIT = 30;

    public const DAILY_CONTACT_LIMIT = 3;

    /** What must be equal, besides sender and supplier, for an inquiry to be a repeat (BR-120). */
    private const SAME = ['contact_name', 'event_plan_id', 'supplier_package_id', 'event_type_id', 'event_date', 'event_time', 'location_id', 'guest_count', 'budget', 'message'];

    public function store(Request $request, Supplier $supplier, EventPlanService $plans): JsonResponse
    {
        abort_unless(Supplier::query()->whereKey($supplier->getKey())->publiclyEligible()->exists(), 404);
        abort_if(blank(FacebookMessengerUrl::fromFacebookUrl($supplier->facebook_url)), 422, 'This supplier has not provided a Facebook link that can be opened in Messenger.');

        $data = $request->validate([
            'contact_name' => ['required', 'string', 'min:2', 'max:150'],
            'contact_email' => ['nullable', 'email:rfc,filter', 'max:255'],
            'contact_mobile' => ['nullable', 'string', 'max:20', 'regex:/^(?=(?:\D*\d){7})[+0-9() .-]{7,20}$/'],
            'preferred_contact_method' => ['nullable', 'in:email,mobile,messenger'],
            'event_type' => ['nullable', 'string', 'max:160'],
            'event_date' => ['bail', 'nullable', 'string', 'date', 'after_or_equal:'.LocalDate::today()],
            'event_time' => ['bail', 'nullable', 'string', 'date_format:H:i'],
            'location' => ['nullable', 'string', 'max:160'],
            'guest_count' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'budget' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'interest' => ['nullable', 'string', 'max:160'],
            'package' => ['nullable', 'string', 'max:26'],
            'event_plan' => ['nullable', 'string', 'max:26'],
            'message' => ['nullable', 'string', 'max:5000'],
            'consent' => ['accepted'],
            'search' => ['nullable', 'string', 'max:26'], // the search that led here (WP-9.8), not stored with the inquiry
        ], ['contact_mobile' => 'Enter a mobile number like 0917 123 4567.', 'event_time' => 'Enter the start time, for example 14:30.']);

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
            // One at a time per customer and per supplier, so parallel sends see each other below.
            if ($customerId !== null) {
                User::query()->whereKey($customerId)->lockForUpdate()->first();
            }
            Supplier::query()->whereKey($supplier->id)->lockForUpdate()->first();

            $inquiry = new SupplierInquiry;
            $inquiry->forceFill([
                'supplier_id' => $supplier->id,
                'customer_user_id' => $customerId,
                'event_plan_id' => $plan?->id,
                'supplier_package_id' => $packageId,
                'contact_name' => trim($data['contact_name']),
                'contact_email' => isset($data['contact_email']) ? mb_strtolower(trim($data['contact_email'])) : null,
                'contact_mobile' => isset($data['contact_mobile']) ? self::mobile($data['contact_mobile']) : null,
                'preferred_contact_method' => $data['preferred_contact_method'] ?? 'messenger',
                'event_type_id' => $eventTypeId,
                'event_date' => $data['event_date'] ?? null,
                'event_time' => $data['event_time'] ?? null,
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
            ]);
            // Before the limits: who sends the last allowed inquiry twice must hear that it was saved.
            if ($first = $this->alreadySent($inquiry)) {
                return $first;
            }
            $this->assertUnderLimits($inquiry, $user !== null);
            $inquiry->save();

            // Spam-flagged inquiries are hidden from the supplier, so they get no notice either.
            if (! $isSpam) {
                InAppNotice::toSupplier($supplier, 'inquiry.received', 'New inquiry', "A customer sent {$supplier->name} an inquiry. Open your inquiries to see the details.", 'inquiries');
            }

            if ($plan !== null) {
                $plans->supplierContacted($plan, $user, $supplier);
            }

            return $inquiry;
        }, 3); // another change of the same account, supplier or plan at that moment can deadlock

        if (! $isSpam && $inquiry->wasRecentlyCreated) {
            SearchLog::credit($data['search'] ?? null, 'inquiries');
        }

        return response()->json([
            'data' => [
                'id' => $inquiry->ulid,
                'saved' => true,
                'spam_flagged' => $inquiry->is_spam_flagged,
                'supplier_name' => $supplier->name,
                'messenger_url' => FacebookMessengerUrl::fromFacebookUrl($supplier->facebook_url),
            ],
        ], $inquiry->wasRecentlyCreated ? 201 : 200);
    }

    /**
     * The same inquiry to the same supplier in the last 24 hours (BR-120): a double click, or a retry after the answer got lost.
     * Any change, or an inquiry the supplier closed, makes it a new one.
     */
    private function alreadySent(SupplierInquiry $inquiry): ?SupplierInquiry
    {
        $values = fn (SupplierInquiry $of) => array_map(fn (string $field) => (string) $of->{$field}, self::SAME);

        return SupplierInquiry::query()
            ->where('supplier_id', $inquiry->supplier_id)->where('customer_user_id', $inquiry->customer_user_id)
            ->where('contact_email', $inquiry->contact_email)->where('contact_mobile', $inquiry->contact_mobile)
            ->where('status', '!=', InquiryStatus::Closed)->where('created_at', '>', now()->subDay())
            ->get()->first(fn (SupplierInquiry $sent) => $values($sent) === $values($inquiry));
    }

    /**
     * BR-112, counted in the database under the locks above. Deleted inquiries count too.
     * shortcut: parallel guests on one address writing to different suppliers can pass its limit together; add a lock per address if that is abused.
     */
    private function assertUnderLimits(SupplierInquiry $inquiry, bool $signedIn): void
    {
        $sent = fn (string $field) => SupplierInquiry::withTrashed()->where($field, $inquiry->{$field});
        $contacts = array_filter(['contact_email', 'contact_mobile'], fn (string $field) => filled($inquiry->{$field}));
        $own = 'You have sent '.self::HOURLY_LIMIT.' inquiries in the last hour.';

        if ($inquiry->customer_user_id !== null) {
            $this->refuseOver($sent('customer_user_id'), self::HOURLY_LIMIT, 60, $own);
        } else {
            foreach ($contacts as $field) {
                $this->refuseOver($sent($field), self::HOURLY_LIMIT, 60, $own);
            }
            $this->refuseOver($sent('ip_hash')->whereNull('customer_user_id'), self::HOURLY_GUEST_IP_LIMIT, 60,
                'Many inquiries were sent from your internet connection in the last hour.', $signedIn ? '' : ' Or sign in with Google to send yours now.');
        }
        foreach ($contacts as $field) {
            $this->refuseOver($sent($field)->where('supplier_id', $inquiry->supplier_id), self::DAILY_CONTACT_LIMIT, 24 * 60,
                'You have sent this supplier '.self::DAILY_CONTACT_LIMIT.' inquiries in the last 24 hours.');
        }
    }

    /** @param  Builder<SupplierInquiry>  $sent */
    private function refuseOver(Builder $sent, int $limit, int $minutes, string $why, string $also = ''): void
    {
        // The oldest one that still fills the limit: when it leaves the window, there is room again.
        $oldest = $sent->where('created_at', '>', now()->subMinutes($minutes))->latest()->orderByDesc('id')->skip($limit - 1)->first()?->created_at;
        if ($oldest === null) {
            return;
        }
        $wait = max(1, (int) ceil(now()->diffInMinutes($oldest->addMinutes($minutes))));
        $when = $wait > 90 ? 'in about '.ceil($wait / 60).' hours' : "in {$wait} ".Str::plural('minute', $wait);

        throw new ApiException(429, 'RATE_LIMITED', "{$why} You can send another one {$when}.{$also}", ['retry_after_seconds' => $wait * 60]);
    }

    /** One way to write a number, so the limits and the repeat check see that 0917 123 4567 and +63 917 123 4567 are the same. */
    private static function mobile(string $typed): string
    {
        $digits = (string) preg_replace('/\D/', '', $typed);
        // A number from abroad keeps its +, so +960 771 2345 does not become a local one. 00 is another way to type +.
        $number = (str_starts_with(ltrim($typed, ' ('), '+') ? '+' : '').$digits;
        $number = (string) preg_replace('/^00/', '+', $number);

        return preg_match('/^(?:\+?(?:630?|0))?(9\d{9})$/', $number, $match) === 1 ? '0'.$match[1] : $number;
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
