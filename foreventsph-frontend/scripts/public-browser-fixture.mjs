import { createServer } from 'node:http'

const supplier = {
  slug: 'sample-photo-studio',
  name: 'Sample Photo Studio',
  tagline: 'Wedding and event photography',
  description: 'A synthetic browser-test supplier fixture.',
  years_in_business: 4,
  verification_status: 'verified',
  published_at: '2026-12-01T00:00:00Z',
  min_package_price: 8500,
  public_portfolio_count: 1,
  base_location: { slug: 'kabankalan-city', name: 'Kabankalan City', parent: null },
  service_areas: [{ slug: 'kabankalan-city', name: 'Kabankalan City' }],
  categories: [{ slug: 'photography', name: 'Photography', icon_key: 'camera' }],
  event_types: [{ slug: 'wedding', name: 'Wedding' }],
  services: [{ name: 'Wedding photography', description: 'Full-day coverage', category: { slug: 'photography', name: 'Photography' }, price_from: 8500, price_to: null, price_unit: 'event' }],
  packages: [{ name: 'Essential Wedding Package', description: 'Coverage for the ceremony and reception.', category: { slug: 'photography', name: 'Photography' }, service: 'Wedding photography', price_type: 'fixed', price_from: 8500, price_to: null, min_guests: null, max_guests: null, inclusions: ['Edited digital photos'] }],
  portfolio: [{ caption: 'Wedding highlights', alt_text: 'Sample wedding portfolio photograph', image_url: 'https://images.unsplash.com/photo-1519741497674-611481863552?w=900', width: 900, height: 600 }],
  logo_url: null,
  cover_url: 'https://images.unsplash.com/photo-1519741497674-611481863552?w=1200',
  contact: { email: 'fixture@example.test', phone: null, facebook: 'https://www.facebook.com/samplephotostudio', messenger_url: 'https://m.me/samplephotostudio', instagram: null, tiktok: null, website: null, address: null },
}
const category = { slug: 'photography', name: 'Photography', description: 'Photographers for weddings and events.', icon_key: 'camera', published_supplier_count: 1 }
const location = { slug: 'kabankalan-city', name: 'Kabankalan City', type: 'city', parent: null }
const page = { data: [supplier], links: { first: null, last: null, prev: null, next: null }, meta: { current_page: 1, last_page: 1, per_page: 12, total: 1 } }

const server = createServer(async (req, res) => {
  const origin = req.headers.origin || 'http://127.0.0.1:5174'
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Headers', 'Accept, X-Requested-With, Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Vary', 'Origin')
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  const path = new URL(req.url, 'http://localhost').pathname.replace(/^\/api\/v1/, '')
  if (req.method === 'POST' && path === '/suppliers/sample-photo-studio/inquiries') {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const input = JSON.parse(raw || '{}')
    if (!input.contact_name || !input.message || input.consent !== true) {
      res.writeHead(422)
      return res.end(JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Please complete the required fields.' } }))
    }
    res.writeHead(201)
    return res.end(JSON.stringify({ data: { id: '01JFG8Z0Q5T7N4W3K2H1M9P6RX', saved: true, spam_flagged: false, supplier_name: supplier.name, messenger_url: 'https://m.me/samplephotostudio' } }))
  }
  if (req.method !== 'GET') { res.writeHead(405); return res.end(JSON.stringify({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' } })) }
  let body
  if (path === '/categories') body = { data: [category] }
  else if (path === '/locations') body = { data: [location] }
  else if (path === '/event-types') body = { data: [{ slug: 'wedding', name: 'Wedding' }] }
  else if (path === '/suppliers') body = page
  else if (path === '/categories/photography') body = { data: category }
  else if (path === '/categories/photography/suppliers') body = page
  else if (path === '/locations/kabankalan-city') body = { data: location }
  else if (path === '/locations/kabankalan-city/suppliers') body = page
  else if (path === '/suppliers/sample-photo-studio') body = { data: supplier }
  else { res.writeHead(404); return res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Fixture route not found.' } })) }
  res.writeHead(200)
  res.end(JSON.stringify(body))
})
server.listen(8101, '127.0.0.1', () => process.stdout.write('Synthetic browser fixture API listening on http://127.0.0.1:8101\n'))
