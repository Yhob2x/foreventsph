import type { Business, Entitlements } from '@/lib/supplier/api'

/** Synthetic business for tests only — not real supplier data. */
export function createBusiness(overrides: Partial<Business> = {}): Business {
  return {
    id: '01jfake0000000000000000001',
    slug: 'test-supplier',
    name: 'Test Supplier',
    tagline: null,
    description: null,
    base_location: null,
    address_line: null,
    show_address: false,
    public_email: null,
    public_phone: null,
    facebook_url: null,
    instagram_url: null,
    tiktok_url: null,
    website_url: null,
    years_in_business: null,
    logo: null,
    cover: null,
    status: 'draft',
    verification_status: 'not_submitted',
    role: 'owner',
    categories: [],
    service_areas: [],
    event_types: [],
    decisions: [],
    completeness: {
      score: 0,
      missing: [
        { key: 'tagline', label: 'Add a short tagline' },
        { key: 'categories', label: 'Choose at least one category' },
      ],
    },
    updated_at: null,
    ...overrides,
  }
}

export function createEntitlements(maxAreas = 3, usedAreas = 0): Entitlements {
  return {
    plan: { code: 'free', name: 'Free' },
    limits: { service_areas: { max: maxAreas, used: usedAreas }, portfolio_photos: { max: 6, used: 0 } },
    features: { analytics_level: 'basic', featured_eligible: false, inquiries_direct: true, leads_matching: true },
  }
}
