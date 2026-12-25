import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as requestsApi from '@/lib/admin/event-requests-api'
import * as reportsApi from '@/lib/admin/reports-api'
import * as reviewApi from '@/lib/admin/review-api'
import { formatDate, formatDateTime } from '@/lib/admin/format'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/event-requests-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/event-requests-api')>()), listAdminEventRequests: vi.fn() }))
vi.mock('@/lib/admin/reports-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/reports-api')>()), listReports: vi.fn() }))
vi.mock('@/lib/admin/review-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/review-api')>()),
  listVerifications: vi.fn(), getVerification: vi.fn(), deleteVerificationEvidence: vi.fn(), downloadVerificationEvidence: vi.fn(), decideVerification: vi.fn(),
  listSuppliers: vi.fn(), getSupplierReview: vi.fn(), decideSupplier: vi.fn(), listAuditLogs: vi.fn(), setBadgeRevoked: vi.fn(),
}))

const review = vi.mocked(reviewApi)
const detail = {
  description: null, tagline: null, address_line: null, public_email: null, public_phone: null, website_url: null,
  facebook_url: null, instagram_url: null, tiktok_url: null, event_types: [], services: [], packages: [], portfolio: [], badges: [], shared_contacts: [], service_areas: [], members: [],
}
const page = (total: number, last_page = 1) => ({ data: [], meta: { current_page: 1, last_page, per_page: 20, total } })
const supplier = {
  id: '01jsupplier000000000000001', name: 'Bloom Studio', slug: 'bloom-studio', status: 'pending_review', status_reason: null, missing_for_visibility: [] as string[],
  verification_status: 'verified', completeness_score: 80, base_location: null, categories: ['Photography'], service_count: 0, package_count: 0,
  portfolio_count: 0, submitted_at: '2026-12-22T17:00:00Z', published_at: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
  review.listVerifications.mockResolvedValue(page(3))
  review.listSuppliers.mockResolvedValue(page(0))
  vi.mocked(reportsApi.listReports).mockResolvedValue(page(2))
  vi.mocked(requestsApi.listAdminEventRequests).mockRejectedValue(new Error('not allowed'))
})

describe('admin navigation and queue counts', () => {
  it('shows real waiting counts, and nothing for an empty or unavailable queue', async () => {
    renderRoute('/admin')
    const nav = screen.getByRole('navigation', { name: 'Admin' })
    expect(await within(nav).findByRole('link', { name: 'Verification review, 3 waiting' })).toBeInTheDocument()
    expect(await within(nav).findByRole('link', { name: 'Reports, 2 waiting' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Publication review' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Event requests' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Open menu, 5 waiting' })).toBeInTheDocument()

    const main = screen.getByRole('main')
    expect(within(main).getByRole('link', { name: /Publication review.*Nothing waiting/ })).toBeInTheDocument()
    expect(within(main).getByRole('link', { name: /^Event requests/ })).not.toHaveTextContent(/waiting/)
    for (const link of within(nav).getAllByRole('link')) {
      const to = link.getAttribute('href')
      // The phone overview reaches every page of the menu.
      if (to !== '/admin') expect(main.querySelector(`a[href="${to}"]`), to ?? '').not.toBeNull()
    }
  })

  it('opens the menu in a dialog and closes it after choosing a page', async () => {
    const user = userEvent.setup()
    review.listAuditLogs.mockResolvedValue(page(0))
    renderRoute('/admin')
    await user.click(screen.getByRole('button', { name: /^Open menu/ }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Admin menu' })).getByRole('link', { name: 'Audit logs' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Audit logs' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('admin lists reach every page', () => {
  it('pages through audit logs and starts again at page 1 for a new search', async () => {
    const user = userEvent.setup()
    review.listAuditLogs.mockResolvedValue({ ...page(120, 3), data: [{
      row_ref: 'a', actor: null, actor_email: null, actor_role: null, action: 'supplier.published', auditable_type: null, subject: 'Bloom Studio', auditable_ref: null,
      reason: null, changes: { status: 'published' }, request_id: null, created_at: '2026-12-22T17:00:00Z',
    }] })
    renderRoute('/admin/audit-logs')
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: '23 Dec 2026, 1:00 AM' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Bloom Studio' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(review.listAuditLogs).toHaveBeenLastCalledWith({}, 2))
    await user.type(screen.getByLabelText('Action code'), 'verification')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(review.listAuditLogs).toHaveBeenLastCalledWith({ action: 'verification' }, 1))
  })

  it('names audit actions in plain words and keeps the filters in the URL', async () => {
    const user = userEvent.setup()
    const entry = (row_ref: string, action: string) => ({
      row_ref, actor: null, actor_email: null, actor_role: null, action, auditable_type: null, subject: null, auditable_ref: null,
      reason: null, changes: null, request_id: null, created_at: '2026-12-22T17:00:00Z',
    })
    review.listAuditLogs.mockResolvedValue({ ...page(2), data: [entry('a', 'payment.confirmed'), entry('b', 'some.new_code')] })
    const { router } = renderRoute('/admin/audit-logs?actor=ana&from=2026-12-01')
    expect(await screen.findByRole('rowheader', { name: /Payment confirmed\s*payment\.confirmed/ })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'some.new_code' })).toBeInTheDocument()
    expect(review.listAuditLogs).toHaveBeenLastCalledWith({ actor: 'ana', from: '2026-12-01' }, 1)
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01')

    review.listAuditLogs.mockResolvedValue(page(0))
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-10' } })
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(review.listAuditLogs).toHaveBeenLastCalledWith({ actor: 'ana', from: '2026-12-01', to: '2026-12-10' }, 1))
    expect(router.state.location.search).toBe('?actor=ana&from=2026-12-01&to=2026-12-10')
    await user.click(await screen.findByRole('button', { name: 'Clear filters' }))
    expect(router.state.location.search).toBe('')
    expect(screen.getByLabelText('Actor name or email')).toHaveValue('')
  })

  it('pages through the publication and verification queues', async () => {
    const user = userEvent.setup()
    review.listSuppliers.mockResolvedValue({ ...page(21, 2), data: [supplier] })
    review.listVerifications.mockResolvedValue(page(21, 2))
    const view = renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() => expect(review.listSuppliers).toHaveBeenLastCalledWith('pending_review', 2))
    view.unmount()

    renderRoute('/admin/verifications')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() => expect(review.listVerifications).toHaveBeenLastCalledWith('pending', 2))
  })
})

describe('admin queues in the URL', () => {
  it('keeps the publication search, page and open record in the URL', async () => {
    const user = userEvent.setup()
    review.listSuppliers.mockResolvedValue({ ...page(21, 2), data: [supplier] })
    review.getSupplierReview.mockResolvedValue({ ...supplier, ...detail })
    const { router } = renderRoute('/admin/publication-review?status=published&page=2&q=blo')
    await waitFor(() => expect(review.listSuppliers).toHaveBeenCalledWith('published', 2, 'blo'))
    expect(screen.getByLabelText('Publication status')).toHaveValue('published')
    expect(screen.getByLabelText('Search by business name')).toHaveValue('blo')

    // A new search starts at page 1.
    await user.type(screen.getByLabelText('Search by business name'), 'om')
    await waitFor(() => expect(review.listSuppliers).toHaveBeenLastCalledWith('published', 1, 'bloom'))
    await user.click(await screen.findByRole('button', { name: 'Inspect profile' }))
    expect(router.state.location.search).toBe(`?status=published&q=bloom&open=${supplier.id}`)
    await user.click(await screen.findByRole('button', { name: 'Back to list' }))
    expect(router.state.location.search).toBe('?status=published&q=bloom')
  })

  it('opens one business from a link and says what keeps it invisible', async () => {
    review.getSupplierReview.mockResolvedValue({ ...supplier, ...detail, status: 'published', missing_for_visibility: ['an active category'] })
    renderRoute(reviewApi.publicationReviewUrl(supplier.id))
    expect(await screen.findByText('Published, not visible')).toBeInTheDocument()
    expect(screen.getByText('Customers cannot see this profile. It still needs an active category.')).toBeInTheDocument()
    expect(review.getSupplierReview).toHaveBeenCalledWith(supplier.id)
  })

  it('shows everything that becomes public, and links to the people behind the business', async () => {
    review.getSupplierReview.mockResolvedValue({
      ...supplier, ...detail, logo_url: 'https://cdn.test/logo.webp', cover_url: 'https://cdn.test/cover.webp', address_line: '12 Rizal St', service_areas: ['City of Kabankalan'],
      services: [{ name: 'Full day', description: 'Ten hours of coverage', is_active: true }],
      members: [{ id: '01juser0000000000000000001', name: 'Ana Reyes', email: 'ana@example.test', role: 'owner', account_status: 'suspended' }],
      portfolio: [{ id: 'v1', thumb_url: null, video_url: 'https://youtu.be/abc', caption: 'Clip', alt_text: null, visibility: 'visible', moderation_status: 'approved', type: 'video_link', processing_status: null, variants: {}, publicly_visible: true, curated: false },
        { id: 'p1', thumb_url: 'https://cdn.test/t.webp', caption: 'Photo', alt_text: null, visibility: 'visible', moderation_status: 'approved', type: 'image', processing_status: 'ready', variants: { large: { url: 'https://cdn.test/l.webp' } }, publicly_visible: true, curated: false }],
    })
    renderRoute(reviewApi.publicationReviewUrl(supplier.id))
    expect(await screen.findByRole('img', { name: 'Logo of Bloom Studio' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Cover photo of Bloom Studio' })).toBeInTheDocument()
    for (const text of ['12 Rizal St', 'City of Kabankalan', 'Ten hours of coverage', /Owner, account suspended/]) expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ana Reyes' })).toHaveAttribute('href', '/admin/users?q=01juser0000000000000000001')
    expect(screen.getByRole('link', { name: 'Watch the video' })).toHaveAttribute('href', 'https://youtu.be/abc')
    expect(screen.getByRole('link', { name: 'Photo' })).toHaveAttribute('href', 'https://cdn.test/l.webp')
  })

  it('searches every status at once', async () => {
    review.listSuppliers.mockResolvedValue({ ...page(1), data: [{ ...supplier, status: 'suspended' }] })
    renderRoute('/admin/publication-review?q=blo')
    await userEvent.selectOptions(await screen.findByLabelText('Publication status'), 'all')
    await waitFor(() => expect(review.listSuppliers).toHaveBeenLastCalledWith('all', 1, 'blo'))
    expect((await screen.findAllByText('Suspended')).length).toBeGreaterThan(1) // the choice, and the row
  })

  it('keeps the verification search and open record in the URL, and says who reads the reason', async () => {
    const user = userEvent.setup()
    const item = { id: '01jverification0000000000001', status: 'pending', submitted_at: null, evidence_count: 1, supplier: { id: supplier.id, name: 'Bloom Studio', slug: 'bloom-studio', publication_status: 'draft', verification_status: 'pending' } }
    review.listVerifications.mockResolvedValue({ ...page(1), data: [item] })
    review.getVerification.mockResolvedValue({
      id: item.id, status: 'pending', supplier_note: null, decision_reason: null, submitted_at: null, reviewed_at: null, previous_id: null, is_latest: true, shared_contacts: [],
      supplier: { id: supplier.id, name: 'Bloom Studio', slug: 'bloom-studio', status: 'draft', facebook_url: null }, evidence: [],
    })
    const { router } = renderRoute('/admin/verifications')
    await user.type(await screen.findByLabelText('Search by business name'), 'bloom')
    await waitFor(() => expect(review.listVerifications).toHaveBeenLastCalledWith('pending', 1, 'bloom'))
    await user.click(await screen.findByRole('button', { name: /Bloom Studio/ }))
    expect(router.state.location.search).toBe(`?q=bloom&open=${item.id}`)
    expect(await screen.findByText(/The supplier sees this\./)).toBeInTheDocument()
    // Another filter closes the record.
    await user.selectOptions(screen.getByLabelText('Queue status'), 'verified')
    expect(router.state.location.search).toBe('?q=bloom&status=verified')
  })
})

describe('admin decisions', () => {
  it('reloads the profile when another admin removed the badge first', async () => {
    const user = userEvent.setup()
    const badge = { key: 'complete_profile', label: 'Complete profile', description: 'Filled in.', earned: true, revoked: false, revocable: true }
    review.getSupplierReview.mockResolvedValueOnce({ ...supplier, ...detail, badges: [badge] }).mockResolvedValue({ ...supplier, ...detail, badges: [{ ...badge, revoked: true }] })
    review.setBadgeRevoked.mockRejectedValue(new ApiError({ message: 'Already removed.', status: 409, code: 'CONFLICT' }))
    renderRoute(reviewApi.publicationReviewUrl(supplier.id))
    await user.click(await screen.findByRole('button', { name: 'Remove badge Complete profile' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove badge' })
    expect(within(dialog).getByText(/The supplier reads this reason and can ask for a review/)).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Reason'), 'Stock images')
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))
    expect(await within(dialog).findByText('Already removed.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('button', { name: 'Restore badge Complete profile' })).toBeInTheDocument()
  })

  it('names the supplier in the decision dialog and requires a reason to reject', async () => {
    const user = userEvent.setup()
    review.listSuppliers.mockResolvedValue({ ...page(1), data: [supplier] })
    review.getSupplierReview.mockResolvedValue({
      ...supplier, description: null, tagline: null, address_line: null, public_email: null, public_phone: null, website_url: null,
      facebook_url: null, instagram_url: null, tiktok_url: null, event_types: [], services: [], packages: [], portfolio: [], badges: [], shared_contacts: [], service_areas: [], members: [],
    })
    review.decideSupplier.mockResolvedValue({ ...supplier, status: 'rejected' })
    renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Inspect profile' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Bloom Studio' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Reject submission' }))

    const dialog = await screen.findByRole('dialog', { name: 'Reject submission: Bloom Studio' })
    const confirm = within(dialog).getByRole('button', { name: 'Reject submission' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Reason'), 'Add real photos')
    await user.click(confirm)
    expect(review.decideSupplier).toHaveBeenCalledWith(supplier.id, 'reject', 'Add real photos')
    expect(await screen.findByText('Submission rejected.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to list' }))
    expect(await screen.findByLabelText('Publication status')).toHaveValue('pending_review')
  })

  it('publishes a supplier that was taken offline before', async () => {
    const user = userEvent.setup()
    review.listSuppliers.mockResolvedValue({ ...page(1), data: [{ ...supplier, status: 'unpublished' }] })
    review.getSupplierReview.mockResolvedValue({
      ...supplier, status: 'unpublished', description: null, tagline: null, address_line: null, public_email: null, public_phone: null, website_url: null,
      facebook_url: null, instagram_url: null, tiktok_url: null, event_types: [], services: [], packages: [], portfolio: [], badges: [], shared_contacts: [], service_areas: [], members: [],
    })
    review.decideSupplier.mockResolvedValue({ ...supplier, status: 'published' })
    renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Inspect profile' }))
    await user.click(await screen.findByRole('button', { name: 'Publish supplier' }))
    const dialog = screen.queryByRole('dialog')
    if (dialog) await user.click(within(dialog).getByRole('button', { name: /publish/i }))
    await waitFor(() => expect(review.decideSupplier.mock.calls[0]?.slice(0, 2)).toEqual([supplier.id, 'publish']))
  })

  it('removes an earned badge with a reason, and never offers to remove Verified', async () => {
    const user = userEvent.setup()
    review.listSuppliers.mockResolvedValue({ ...page(1), data: [{ ...supplier, status: 'published' }] })
    review.getSupplierReview.mockResolvedValue({
      ...supplier, status: 'published', description: null, tagline: null, address_line: null, public_email: null, public_phone: null, website_url: null,
      facebook_url: null, instagram_url: null, tiktok_url: null, event_types: [], services: [], packages: [], portfolio: [], shared_contacts: [], service_areas: [], members: [],
      badges: [
        { key: 'verified', label: 'Verified', description: 'Checked.', earned: true, revoked: false, revocable: false },
        { key: 'complete_profile', label: 'Complete profile', description: 'Filled in.', earned: true, revoked: false, revocable: true },
        { key: 'newcomer', label: 'New on foreventsPh', description: 'New.', earned: false, revoked: false, revocable: true },
      ],
    })
    review.setBadgeRevoked.mockResolvedValue({ key: 'complete_profile', revoked: true })
    renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Inspect profile' }))

    expect(await screen.findByRole('button', { name: 'Remove badge Complete profile' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /badge Verified/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /badge New on foreventsPh/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove badge Complete profile' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/Reason/), 'Photos are stock images.')
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(review.setBadgeRevoked).toHaveBeenCalledWith(supplier.id, 'complete_profile', true, 'Photos are stock images.'))
  })

  it('downloads evidence, and removes it through a dialog with a reason', async () => {
    const user = userEvent.setup()
    review.listVerifications.mockResolvedValue({ ...page(1), data: [{
      id: '01jverification0000000000001', status: 'pending', submitted_at: null, evidence_count: 1,
      supplier: { id: supplier.id, name: 'Bloom Studio', slug: 'bloom-studio', publication_status: 'draft', verification_status: 'pending' },
    }] })
    review.getVerification.mockResolvedValue({
      id: '01jverification0000000000001', status: 'pending', supplier_note: null, decision_reason: null, submitted_at: null, reviewed_at: null, previous_id: null, is_latest: true, shared_contacts: [],
      supplier: { id: supplier.id, name: 'Bloom Studio', slug: 'bloom-studio', status: 'draft', facebook_url: null },
      evidence: [{ id: '01jevidence00000000000000001', type: 'business_page', url: 'https://example.test/b', note: null, file_name: null, mime_type: null, size_bytes: null, download_url: null },
        { id: '01jevidence00000000000000002', type: 'permit', url: null, note: null, file_name: 'evidence.pdf', mime_type: 'application/pdf', size_bytes: 10, download_url: '/api/v1/file' }],
    })
    review.deleteVerificationEvidence.mockResolvedValue()
    renderRoute('/admin/verifications')
    await user.click(await screen.findByRole('button', { name: /Bloom Studio/ }))
    // The saved file says whose evidence it is and opens by its type.
    await user.click(await screen.findByRole('button', { name: 'Download evidence.pdf' }))
    expect(review.downloadVerificationEvidence.mock.calls[0][0]).toEqual({ url: '/api/v1/file', name: 'bloom-studio-evidence.pdf' })
    await user.click(await screen.findByRole('button', { name: 'Remove evidence: Business page' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove evidence' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Wrong business')
    await user.click(within(dialog).getByRole('button', { name: 'Remove evidence' }))
    expect(review.deleteVerificationEvidence).toHaveBeenCalledWith('01jverification0000000000001', '01jevidence00000000000000001', 'Wrong business')
    expect(await screen.findByText('Evidence removed.')).toBeInTheDocument()
  })
})

it('formats admin dates on the Manila calendar', () => {
  expect(formatDate('2027-02-14')).toBe('14 Feb 2027')
  expect(formatDateTime('2026-12-22T17:00:00Z')).toBe('23 Dec 2026, 1:00 AM')
  expect(formatDate(null)).toBe('—')
})
