import type { Page, Route } from '@playwright/test'

// Synthetic fixtures for browser tests only. Never load them into a real database.
export const BUSINESS_ID = '01jfake0000000000000000001'
const itemId = (n: number) => '01jfakeitem' + String(n).padStart(15, '0')
const img = (w: number, h: number, n: number) => `http://img.test/${w}x${h}/${n}.svg`
const sizes = [[800, 1000], [800, 600], [800, 800], [800, 1100], [800, 533], [800, 900]]

const cats = [
  { slug: 'photography', name: 'Photography', description: null, icon_key: 'camera', published_supplier_count: 3 },
  { slug: 'catering', name: 'Catering', description: null, icon_key: 'utensils', published_supplier_count: 2 },
]
const locs = [
  { slug: 'negros-occidental', name: 'Negros Occidental', type: 'province', psgc_code: null, parent: null },
  { slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', psgc_code: null, parent: { slug: 'negros-occidental', name: 'Negros Occidental' } },
]
const feed = Array.from({ length: 8 }, (_, i) => {
  const [w, h] = sizes[i % 6]
  return { id: itemId(i), caption: `Sample event photo ${i + 1}`, alt_text: 'Sample photo', image: { url: img(w, h, i), width: w, height: h, large_url: img(w, h, i) }, appreciations: i === 0 ? 3 : 0, views: 40 + i, appreciated: false, supplier: { slug: 'sample-studio-0', name: 'Sample Studio', logo_url: null, category: { slug: 'photography', name: 'Photography' } } }
})
const publicSupplier = (slug: string) => ({
  slug, name: 'Sample Studio', tagline: 'Wedding and debut photography (sample data)', description: 'Synthetic description for browser tests only.', years_in_business: 5,
  verification_status: 'verified', published_at: '2026-12-01', min_package_price: '15000.00', public_portfolio_count: 3,
  base_location: locs[1], service_areas: [locs[1]], categories: [cats[0]], event_types: [{ slug: 'wedding', name: 'Wedding' }],
  services: [{ name: 'Event photography', description: 'Full-day coverage (sample).', category: cats[0], price_from: '15000.00', price_to: null, price_unit: 'event' }],
  packages: [{ name: 'Basic package', description: 'Sample package', category: cats[0], service: 'Event photography', price_type: 'fixed', price_from: '15000.00', price_to: null, min_guests: null, max_guests: 100, inclusions: ['6 hours'] }],
  portfolio: [0, 1, 2].map((i) => { const [w, h] = sizes[i]; return { id: itemId(i), caption: `Sample ${i + 1}`, alt_text: 'Sample photo', image_url: img(w, h, i), width: w, height: h } }),
  logo_url: null, cover_url: null,
  // Synthetic counts for browser tests only (WP-2.3).
  appreciations: 3, saves: 1, views: 120, preview_photos: [0, 1, 2, 3].map((i) => ({ url: img(sizes[i][0], sizes[i][1], i) })),
  contact: { email: null, phone: null, facebook: 'https://facebook.com/example', messenger_url: 'https://m.me/example' },
})
const me = (role: Role) => ({
  data: role === 'customer'
    ? { id: '01jfake0000000000000000002', name: 'Test Customer', email: 'customer@example.test', email_verified: true, mobile_number: null, interests: ['photography'], roles: ['customer'], suppliers: [] }
    : role === 'admin'
    ? { id: '01jfake0000000000000000000', name: 'Test Admin', email: 'admin@example.test', email_verified: true, roles: ['super_admin'], suppliers: [] }
    : { id: '01jfake0000000000000000000', name: 'Test Owner', email: 'owner@example.test', email_verified: true, roles: ['supplier'], suppliers: [{ id: BUSINESS_ID, name: 'Sample Studio', slug: 'sample-studio', status: 'draft', role: 'owner' }] },
})
const business = {
  id: BUSINESS_ID, slug: 'sample-studio', name: 'Sample Studio', tagline: 'Wedding and debut photography', description: null, base_location: locs[1], address_line: null, show_address: false,
  public_email: null, public_phone: null, facebook_url: null, instagram_url: null, tiktok_url: null, website_url: null, years_in_business: null, logo: null, cover: null,
  status: 'draft', verification_status: 'not_submitted', role: 'owner',
  categories: [{ slug: 'photography', name: 'Photography', is_primary: true, is_active: true }],
  service_areas: [{ slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', province: 'Negros Occidental', is_active: true }],
  event_types: [], completeness: { score: 60, missing: [{ key: 'description', label: 'Describe your business in at least 80 characters' }] }, updated_at: null,
}
const entitlements = { plan: { code: 'free', name: 'Free' }, limits: { service_areas: { max: 3, used: 1 }, portfolio_photos: { max: 6, used: 3 } }, features: { analytics_level: 'basic', featured_eligible: false, inquiries_direct: true, leads_matching: true } }
const portfolioItem = (i: number) => {
  const [w, h] = sizes[i]
  const v = { disk: 'public', path: 'x', url: img(w, h, i), width: w, height: h, mime_type: 'image/webp' }
  return { id: itemId(i), caption: `Sample ${i + 1}`, alt_text: 'Sample photo', visibility: 'visible', moderation_status: 'approved', sort_order: i, processing_status: 'ready', size_bytes: 120000, image: { thumb: v, card: v, large: v }, created_at: '2026-12-20T00:00:00+08:00' }
}
const inquiry = {
  id: '01jinquiry0000000000000001', contact: { name: 'Sample Customer', email: null, mobile: '09170000001', preferred_method: 'messenger' },
  event: { type: 'Wedding', date: '2027-06-20', location: 'City of Kabankalan', guest_count: 100, budget: null },
  message: 'Sample inquiry message for browser tests.', status: 'new', outcome: null, viewed_at: null, responded_at: null, closed_at: null, created_at: '2026-12-19T10:00:00+00:00',
}
const pageMeta = (total: number) => ({ current_page: 1, last_page: 1, per_page: 20, total })

export type Role = 'guest' | 'customer' | 'supplier' | 'admin'

/** Answers every /api/v1 call in the browser. Slug `hidden-draft` plays an unpublished supplier (404). */
export async function mockApi(page: Page, role: Role) {
  await page.route('http://img.test/**', (route) => {
    const [, w, h, n] = route.request().url().match(/(\d+)x(\d+)\/(\d+)/) ?? []
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="hsl(${(Number(n) * 47) % 360} 35% 70%)"/></svg>` })
  })
  await page.context().route('https://m.me/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Messenger stub</h1>' }))
  await page.route('https://accounts.google.com/**', (route) => route.abort())
  const saved = new Set<string>() // favorites behave like the server for this page (WP-2.2)
  await page.route('**/api/v1/**', (route: Route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (request.method() === 'POST' && /^\/suppliers\/[^/]+\/inquiries$/.test(path)) {
      return json({ data: { id: inquiry.id, saved: true, spam_flagged: false, supplier_name: 'Sample Studio', messenger_url: 'https://m.me/example' } }, 201)
    }
    const favorite = path.match(/^\/me\/favorites\/([^/]+)$/)
    if (favorite && request.method() === 'PUT') return void saved.add(favorite[1]), route.fulfill({ status: 204 })
    if (favorite && request.method() === 'DELETE') return void saved.delete(favorite[1]), route.fulfill({ status: 204 })
    if (/^\/me\/appreciations\/[^/]+$/.test(path) || /^\/portfolio\/[^/]+\/views$/.test(path)) return route.fulfill({ status: 204 })
    if (path === '/me/favorites') return json({ data: [...saved].reverse().map((slug) => ({ slug, saved_at: '2026-12-20T00:00:00Z', available: true, supplier: publicSupplier(slug) })) })
    if (request.method() !== 'GET') return json({ data: {} })
    if (path === '/me') return role === 'guest' ? json({ error: { code: 'UNAUTHENTICATED', message: 'Unauthenticated.' } }, 401) : json(me(role))
    if (path === '/portfolio') return json({ data: feed, meta: { next_cursor: null, per_page: 24 } })
    if (path === '/categories') return json({ data: cats })
    if (path === '/locations') return json({ data: locs })
    if (path === '/event-types') return json({ data: [{ slug: 'wedding', name: 'Wedding' }] })
    if (/^\/categories\/[^/]+$/.test(path)) return json({ data: cats[0] })
    if (/^\/locations\/[^/]+$/.test(path)) return json({ data: locs[1] })
    if (path === '/suppliers' || /^\/(categories|locations)\/[^/]+\/suppliers$/.test(path)) {
      return json({ data: [publicSupplier('sample-studio-0')], meta: { ...pageMeta(1), per_page: 12 } })
    }
    if (path === '/suppliers/hidden-draft') return json({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404)
    if (/^\/suppliers\/[^/]+$/.test(path)) return json({ data: publicSupplier(path.split('/')[2]) })
    if (path === `/supplier/businesses/${BUSINESS_ID}`) return json({ data: business })
    if (path.endsWith('/entitlements')) return json({ data: entitlements })
    if (path.endsWith('/portfolio')) return json({ data: [0, 1, 2].map(portfolioItem) })
    if (path.endsWith('/services') || path.endsWith('/packages')) return json({ data: [] })
    if (path.endsWith('/inquiries')) return json({ data: [inquiry], meta: pageMeta(1) })
    if (path.endsWith('/verification')) return json({ data: { status: 'not_submitted', latest: null } })
    if (path.startsWith('/admin/')) return json({ data: [], meta: pageMeta(0) })
    return json({ data: [] })
  })
}
