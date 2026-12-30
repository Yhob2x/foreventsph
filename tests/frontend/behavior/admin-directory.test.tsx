import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as inquiriesApi from '@/lib/admin/inquiries-api'
import * as reviewApi from '@/lib/admin/review-api'
import * as taxonomy from '@/lib/taxonomy/public'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/inquiries-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/inquiries-api')>()), listAdminInquiries: vi.fn() }))
vi.mock('@/lib/admin/review-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/review-api')>()), listSuppliers: vi.fn(), getSupplierReview: vi.fn(), moderateOffering: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(), listLocations: vi.fn() }))

const review = vi.mocked(reviewApi)
const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1 }
const supplier = {
  id: '01jsupplier000000000000001', name: 'Bloom Studio', slug: 'bloom-studio', status: 'published', status_reason: null, missing_for_visibility: [] as string[],
  verification_status: 'verified', completeness_score: 80, base_location: null, categories: ['Photography'], service_count: 1, package_count: 1,
  portfolio_count: 0, submitted_at: null, published_at: null,
}

/** Admin tools of WP-9.33. */
describe('supplier directory, inquiries and single items', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
    vi.mocked(taxonomy.listCategories).mockResolvedValue([])
    vi.mocked(taxonomy.listLocations).mockResolvedValue([])
    review.listSuppliers.mockResolvedValue({ data: [supplier], meta, plans: [{ code: 'free', name: 'Free' }, { code: 'pro', name: 'Pro' }] })
    review.moderateOffering.mockResolvedValue()
  })

  it('lists every business and narrows by plan and verification', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/suppliers')
    expect(await screen.findByRole('heading', { level: 1, name: 'Suppliers' })).toBeInTheDocument()
    await waitFor(() => expect(review.listSuppliers).toHaveBeenCalledWith('all', 1))
    await screen.findByRole('option', { name: 'Pro' })
    await user.selectOptions(screen.getByLabelText('Plan'), 'pro')
    await user.selectOptions(screen.getByLabelText('Verification'), 'verified')
    await waitFor(() => expect(review.listSuppliers).toHaveBeenLastCalledWith('all', 1, '', { plan: 'pro', verification: 'verified' }))
  })

  it('takes one package offline with a reason, and offers to restore a removed service', async () => {
    const user = userEvent.setup()
    review.getSupplierReview.mockResolvedValue({
      ...supplier, description: null, tagline: null, address_line: null, public_email: null, public_phone: null, website_url: null, facebook_url: null, instagram_url: null, tiktok_url: null,
      event_types: [], portfolio: [], badges: [], shared_contacts: [], service_areas: [], members: [], logo_url: 'https://cdn.test/logo.webp',
      services: [{ id: 's1', name: 'Full day', description: null, is_active: false, removed: true }, { id: 's2', name: 'Own choice', description: null, is_active: false, removed: false }],
      packages: [{ id: 'p1', name: 'Gold', description: null, price_type: 'fixed', price_from: '5000.00', price_to: null, is_active: true, removed: false }],
    })
    renderRoute(`/admin/suppliers?open=${supplier.id}`)
    expect(await screen.findByRole('button', { name: 'Restore Full day' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove Logo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Own choice/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Gold' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove item' }))
    await user.type(dialog.getByLabelText('Reason'), 'Copied from another business.')
    await user.click(dialog.getByRole('button', { name: 'Remove' }))
    expect(review.moderateOffering).toHaveBeenCalledWith(supplier.id, { kind: 'packages', id: 'p1', name: 'Gold', restore: false }, 'Copied from another business.')
    expect(await screen.findByText('Gold is offline. The supplier is told.')).toBeInTheDocument()
  })

  it('shows inquiries with their spam score, and only spam on request', async () => {
    const user = userEvent.setup()
    vi.mocked(inquiriesApi.listAdminInquiries).mockResolvedValue({ meta, data: [{ id: 'i1', sent_at: '2026-12-22T17:00:00Z', supplier: { id: supplier.id, name: 'Bloom Studio', deleted: false }, customer_id: null, status: 'new', outcome: null, spam_score: 80, spam: true }] })
    renderRoute('/admin/inquiries')
    const row = within((await screen.findByRole('link', { name: 'Bloom Studio' })).closest('tr')!)
    expect(row.getByText('Guest')).toBeInTheDocument()
    expect(row.getByText('80')).toBeInTheDocument()
    await user.click(within(screen.getByRole('group', { name: 'Which inquiries' })).getByRole('button', { name: 'Spam' }))
    await waitFor(() => expect(inquiriesApi.listAdminInquiries).toHaveBeenLastCalledWith('spam', '', 1))
  })
})
