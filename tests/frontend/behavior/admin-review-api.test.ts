import { expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { decideSupplier, getSupplierReview } from '@/lib/admin/review-api'

it('reads a business whose photos are offline, so it can be reinstated', async () => {
  const photo = { id: 'p1', caption: null, alt_text: null, visibility: 'visible', processing_status: 'ready', thumb_url: null }
  vi.spyOn(api, 'get').mockResolvedValueOnce({ data: { data: {
    id: 's1', name: 'Bloom Studio', slug: 'bloom-studio', status: 'suspended', status_reason: 'Checked.', missing_for_visibility: [], verification_status: 'verified',
    completeness_score: 80, base_location: null, categories: [], service_count: 0, package_count: 0, portfolio_count: 2, submitted_at: null, published_at: null,
    description: null, tagline: null, address_line: null, public_email: null, public_phone: null, website_url: null, facebook_url: null, instagram_url: null, tiktok_url: null,
    event_types: [], services: [], packages: [],
    // PHP sends an empty list for a photo without public files.
    portfolio: [{ ...photo, variants: [] }, { ...photo, id: 'p2', variants: { large: { url: '/large.webp' } } }],
  } } })
  const supplier = await getSupplierReview('s1')
  expect(supplier.portfolio.map((item) => item.variants)).toEqual([{}, { large: { url: '/large.webp' } }])
})

it('publishes with the reinstatement only when the admin chose that, and says what the page showed', async () => {
  const post = vi.spyOn(api, 'post').mockRejectedValue(new Error('not needed'))
  const seen = { name: 'Bloom Studio', facebook_url: null }
  await decideSupplier('s1', 'reinstate_publish', 'Checked.', seen).catch(() => {})
  expect(post).toHaveBeenLastCalledWith('/admin/suppliers/s1/reinstate', { reason: 'Checked.', publish: true, seen })
  await decideSupplier('s1', 'reinstate', 'Checked.', seen).catch(() => {})
  expect(post).toHaveBeenLastCalledWith('/admin/suppliers/s1/reinstate', { reason: 'Checked.' })
})
