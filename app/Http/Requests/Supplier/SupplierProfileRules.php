<?php

namespace App\Http\Requests\Supplier;

use App\Enums\SupplierStatus;
use App\Models\Location;
use App\Models\Supplier;
use App\Support\Suppliers\FacebookMessengerUrl;
use App\Support\Suppliers\SupplierSlug;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Shared normalisation and rules for the supplier business profile (REQ-M09-01).
 * Public contact details are business contacts the supplier chooses to show.
 */
trait SupplierProfileRules
{
    /** @var array<string, list<string>> allowed hosts for social links */
    private static array $socialHosts = [
        'facebook_url' => ['facebook.com', 'fb.com', 'm.facebook.com', 'web.facebook.com'],
        'instagram_url' => ['instagram.com'],
        'tiktok_url' => ['tiktok.com'],
    ];

    /** The Messenger inquiry channel must stay available while a business is under review or public. */
    private function facebookPageRequired(): bool
    {
        $supplier = $this instanceof FormRequest ? $this->route('supplier') : null;

        return $supplier instanceof Supplier
            && in_array($supplier->status, [SupplierStatus::PendingReview, SupplierStatus::Published], true);
    }

    protected function normaliseProfileInput(FormRequest $request): void
    {
        $clean = [];
        foreach (['name', 'slug', 'tagline', 'description', 'base_location', 'address_line', 'public_email',
            'public_phone', 'facebook_url', 'instagram_url', 'tiktok_url', 'website_url'] as $field) {
            if (! $request->exists($field)) {
                continue;
            }
            $value = $request->input($field);
            if (is_string($value)) {
                $value = trim($value);
                $clean[$field] = $value === '' ? null : $value;
            }
        }

        foreach (['slug', 'public_email'] as $lower) {
            if (isset($clean[$lower])) {
                $clean[$lower] = strtolower($clean[$lower]);
            }
        }

        if (isset($clean['public_phone'])) {
            $clean['public_phone'] = self::normalisePhone($clean['public_phone']);
        }

        $request->merge($clean);
    }

    /** Philippine numbers to +63…; anything else is left for the regex to reject. */
    public static function normalisePhone(string $raw): string
    {
        $digits = preg_replace('/[\s\-().]/', '', $raw) ?? $raw;

        if (str_starts_with($digits, '0')) {
            return '+63'.substr($digits, 1);
        }
        if (str_starts_with($digits, '63')) {
            return '+'.$digits;
        }

        return $digits;
    }

    /**
     * @return array<string, mixed>
     */
    protected function profileRules(?Supplier $supplier, bool $creating): array
    {
        $required = $creating ? 'required' : 'sometimes';

        return [
            'name' => [$required, 'string', 'min:2', 'max:150'],
            'slug' => ['sometimes', 'required', 'string', 'max:160', 'regex:'.SupplierSlug::PATTERN,
                function (string $attribute, mixed $value, Closure $fail) use ($supplier) {
                    if (is_string($value) && SupplierSlug::takenByOther($value, $supplier)) {
                        $fail('This web address is already taken. Try another one.');
                    }
                }],
            'tagline' => ['sometimes', 'nullable', 'string', 'max:160'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'base_location' => ['sometimes', 'nullable', 'string', 'max:160',
                function (string $attribute, mixed $value, Closure $fail) {
                    if (is_string($value) && ! Location::query()->active()->where('slug', $value)->exists()) {
                        $fail('Choose a place from the list.');
                    }
                }],
            'address_line' => ['sometimes', 'nullable', 'string', 'max:255'],
            'show_address' => ['sometimes', 'boolean'],
            'public_email' => ['sometimes', 'nullable', 'email:rfc', 'max:255'],
            'public_phone' => ['sometimes', 'nullable', 'string', 'regex:/^\+63\d{9,10}$/'],
            // Owner decision 2026-12-20: a Facebook Page is required once the business is submitted or published.
            'facebook_url' => ['sometimes', $this->facebookPageRequired() ? 'required' : 'nullable', 'url:https', 'max:255', $this->hostRule('facebook_url'), function (string $attribute, mixed $value, Closure $fail) {
                if (is_string($value) && FacebookMessengerUrl::fromFacebookUrl($value) === null) {
                    $fail('Use a Facebook Page URL with a page username. Personal profile and numeric-only links cannot be converted reliably to Messenger.');
                }
            }],
            'instagram_url' => ['sometimes', 'nullable', 'url:https', 'max:255', $this->hostRule('instagram_url')],
            'tiktok_url' => ['sometimes', 'nullable', 'url:https', 'max:255', $this->hostRule('tiktok_url')],
            'website_url' => ['sometimes', 'nullable', 'url:http,https', 'max:255', 'not_regex:~^https?://[^/?#]*@~i'],
            'years_in_business' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100'],
        ];
    }

    private function hostRule(string $field): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($field) {
            $url = is_string($value) ? (parse_url($value) ?: []) : [];
            $host = preg_replace('/^www\./', '', strtolower($url['host'] ?? ''));
            if (! in_array($host, self::$socialHosts[$field], true) || isset($url['user']) || isset($url['port'])) {
                $fail('Enter the full link to your page on '.match ($field) {
                    'facebook_url' => 'Facebook',
                    'instagram_url' => 'Instagram',
                    default => 'TikTok',
                }.', starting with https://.');
            }
        };
    }

    /** @return array<string, string> */
    protected function profileMessages(): array
    {
        return [
            'name.required' => 'Enter your business name.',
            'name.min' => 'Enter at least 2 characters.',
            'slug.regex' => 'Use lowercase letters, numbers and single hyphens only, for example lens-and-light.',
            'public_email.email' => 'Enter an email address like name@example.com.',
            'public_phone.regex' => 'Enter a Philippine number, for example 0917 123 4567.',
            'facebook_url.required' => 'Your Facebook Page is required while your profile is published or in review.',
            // facebook.com@evil.example opens evil.example.
            'website_url.not_regex' => 'Enter the link without a name or password before the website address.',
            '*.url' => 'Enter a full link starting with https://.',
            'years_in_business.max' => 'Enter a number from 0 to 100.',
        ];
    }

    /**
     * Converts the validated `base_location` slug to `base_location_id`.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function withLocationId(array $data): array
    {
        if (array_key_exists('base_location', $data)) {
            $data['base_location_id'] = $data['base_location'] === null
                ? null
                : Location::query()->where('slug', $data['base_location'])->value('id');
            unset($data['base_location']);
        }

        return $data;
    }
}
