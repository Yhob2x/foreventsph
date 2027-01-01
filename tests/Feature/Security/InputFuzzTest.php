<?php

namespace Tests\Feature\Security;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\MatchingFixtures;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Hostile query values on every readable endpoint: refused or ignored, never a server error. */
class InputFuzzTest extends TestCase
{
    use MatchingFixtures, PublicPortfolioFixtures, RefreshDatabase {
        MatchingFixtures::supplier as matchingSupplier;
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->fixtureCity = $this->town;
        $this->withoutMiddleware(ThrottleRequests::class);
    }

    private const VALUES = [
        'array' => '%s[]=x', 'nested' => '%s[a][b]=x', 'bad utf-8' => '%s=ab%%FF%%FE', 'nul' => '%s=ab%%00cd',
        'huge' => '%s=9223372036854775807', 'exp' => '%s=1e400', 'negative' => '%s=-1', 'quote' => "%s=a'%%22)--",
    ];

    /** @param array<string, list<string>> $endpoints */
    private function fuzz(array $endpoints): void
    {
        $failed = [];
        foreach ($endpoints as $path => $keys) {
            foreach ($keys as $key) {
                foreach (self::VALUES as $kind => $pattern) {
                    $url = $path.'?'.sprintf($pattern, $key);
                    $response = str_starts_with($path, '/api') ? $this->getJson($url) : $this->get($url);
                    if ($response->getStatusCode() >= 500) {
                        $failed[] = "{$kind}: {$url} -> ".mb_substr(mb_scrub((string) $response->exception?->getMessage()), 0, 110);
                    }
                }
            }
        }
        $this->assertSame([], $failed);
    }

    public function test_public_api(): void
    {
        $supplier = $this->publicSupplier();
        $this->publicPhoto($supplier);
        $filters = ['q', 'exact', 'category', 'location', 'event', 'min_price', 'max_price', 'verified', 'packages', 'guests', 'attr'];
        $this->fuzz([
            '/api/v1/suppliers' => [...$filters, 'sort', 'per_page', 'page'],
            '/api/v1/categories/photography/suppliers' => ['q', 'page'],
            '/api/v1/portfolio' => [...$filters, 'categories', 'exclude_supplier', 'sort', 'curated', 'per_page', 'cursor'],
            '/api/v1/search/suggestions' => ['q'],
            '/api/v1/search/alternatives' => $filters,
            '/api/v1/featured' => ['category', 'location', 'q', 'exact'],
            '/api/v1/full-packages' => ['event_type', 'location', 'max_price', 'guests', 'page'],
            '/api/v1/event-plans' => ['q', 'event_type', 'location', 'max_budget', 'min_guests', 'max_guests', 'sort', 'page'],
            '/api/v1/locations' => ['q', 'type', 'page'],
            '/api/v1/categories' => ['q', 'page'],
        ]);
    }

    public function test_public_pages(): void
    {
        $supplier = $this->publicSupplier();
        $this->fuzz([
            '/rankings/top' => ['category', 'town'],
            "/rankings/top/share/{$supplier->slug}" => ['category', 'town', 'ref'],
            "/rankings/top/share/{$supplier->slug}/image.png" => ['category', 'town', 'size', 'download'],
            "/share/suppliers/{$supplier->slug}" => ['photo', 'feature', 'template', 'ref'],
            "/suppliers/{$supplier->slug}" => ['ref', 'list', 'category', 'town'],
            '/explore' => ['q'],
            '/' => ['q', 'view'],
        ]);
    }

    public function test_signed_in_lists(): void
    {
        $supplier = $this->publicSupplier();
        $owner = $this->member($supplier, 'owner@example.test');
        $this->actingAs($owner);
        $base = "/api/v1/supplier/businesses/{$supplier->ulid}";
        $this->fuzz([
            "{$base}/collaborator-search" => ['q', 'category'],
            "{$base}/stats" => ['days'],
            "{$base}/inquiries" => ['q', 'status', 'page', 'sort'],
            "{$base}/leads" => ['status', 'page'],
            "{$base}/jobs" => ['page', 'category'],
            "{$base}/portfolio" => ['page'],
            "{$base}/team/activity" => ['page'],
            "{$base}/quotations" => ['page', 'q'],
            "{$base}/quotations/start" => ['inquiry', 'proposal'],
            "{$base}/featured-weeks/options" => ['week', 'category', 'location', 'kind', 'starts_at'],
            "{$base}/promo/templates" => ['q', 'category', 'collection', 'purpose', 'page'],
            '/supplier' => ['business'],
        ]);
        $this->actingAs($this->customer);
        $this->fuzz([
            '/api/v1/me/inquiries' => ['page'], '/api/v1/me/notifications' => ['page'],
            '/api/v1/me/favorites' => ['page'], '/api/v1/me/event-requests' => ['plan', 'page'],
            '/api/v1/me/event-plans' => ['page', 'filter'],
        ]);
    }

    public function test_admin_lists(): void
    {
        $this->actingAs($this->user('super_admin', 'root@example.test'));
        $this->fuzz([
            '/api/v1/admin/users' => ['q', 'role', 'status', 'page'],
            '/api/v1/admin/audit-logs' => ['action', 'actor', 'from', 'to', 'page'],
            '/api/v1/admin/suppliers' => ['status', 'q', 'page'],
            '/api/v1/admin/verifications' => ['status', 'q', 'page'],
            '/api/v1/admin/payments' => ['status', 'q', 'page'],
            '/api/v1/admin/subscriptions' => ['status', 'q', 'page'],
            '/api/v1/admin/supplier-messages/suppliers' => ['q'],
            '/api/v1/admin/search-terms' => ['q', 'kind', 'page'],
            '/api/v1/admin/event-requests' => ['status', 'category', 'location', 'date_from', 'date_to', 'page'],
            '/api/v1/admin/event-plan-analytics' => ['from', 'to', 'event_type', 'location', 'category', 'publication'],
            '/api/v1/admin/locations' => ['q', 'type', 'active'],
        ]);
    }
}
