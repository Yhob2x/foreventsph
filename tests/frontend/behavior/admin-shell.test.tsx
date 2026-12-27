import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as requestsApi from '@/lib/admin/event-requests-api'
import * as reportsApi from '@/lib/admin/reports-api'
import * as eventPlansApi from '@/lib/admin/event-plans-api'
import * as kpisApi from '@/lib/admin/kpis-api'
import * as systemApi from '@/lib/admin/system-api'
import * as reviewApi from '@/lib/admin/review-api'
import * as reviewRequestsApi from '@/lib/admin/review-requests-api'
import * as supportApi from '@/lib/admin/support-api'
import { formatDate, formatDateTime } from '@/lib/admin/format'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/event-requests-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/event-requests-api')>()), listAdminEventRequests: vi.fn() }))
vi.mock('@/lib/admin/reports-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/reports-api')>()), listReports: vi.fn() }))
vi.mock('@/lib/admin/event-plans-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/event-plans-api')>()), listAdminEventPlans: vi.fn() }))
vi.mock('@/lib/admin/review-requests-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/review-requests-api')>()), listReviewRequests: vi.fn() }))
vi.mock('@/lib/admin/support-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/support-api')>()), listSupport: vi.fn() }))
vi.mock('@/lib/admin/system-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/system-api')>()), getSystemStatus: vi.fn(), retryFailedJobs: vi.fn(), setAutomaticPublication: vi.fn() }))
vi.mock('@/lib/admin/kpis-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/kpis-api')>()), getKpis: vi.fn() }))
vi.mock('@/lib/admin/review-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/review-api')>()),
  listVerifications: vi.fn(), getVerification: vi.fn(), deleteVerificationEvidence: vi.fn(), downloadVerificationEvidence: vi.fn(), decideVerification: vi.fn(),
  listSuppliers: vi.fn(), getSupplierReview: vi.fn(), decideSupplier: vi.fn(), listAuditLogs: vi.fn(), setBadgeRevoked: vi.fn(),
}))

const review = vi.mocked(reviewApi)
const system = vi.mocked(systemApi)
const healthy: systemApi.SystemStatus = { queue: 'ok', scheduler: 'ok', failed_jobs: 0, failed_tasks: [], refunds_asked: 0, ranking_spikes: 0, publication: { automatic: false, published_by_system_7_days: 0 } }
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
  dismissToast()
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
  system.getSystemStatus.mockResolvedValue(healthy)
  review.listVerifications.mockResolvedValue(page(3))
  review.listSuppliers.mockResolvedValue(page(0))
  vi.mocked(reportsApi.listReports).mockResolvedValue(page(2))
  vi.mocked(requestsApi.listAdminEventRequests).mockRejectedValue(new Error('not allowed'))
  vi.mocked(eventPlansApi.listAdminEventPlans).mockResolvedValue({ ...page(0), counts: { pending: 0, reported: 0 } })
  vi.mocked(reviewRequestsApi.listReviewRequests).mockResolvedValue(page(0))
  vi.mocked(supportApi.listSupport).mockResolvedValue(page(0))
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
    // What has work comes first, as a card; the rest is one line each.
    expect(within(main).getAllByRole('link').slice(0, 2).map((link) => link.getAttribute('href'))).toEqual(['/admin/verifications', '/admin/reports'])
    expect(within(main).getByRole('link', { name: /Publication review.*Nothing waiting/ })).toBeInTheDocument()
    // Figures need their own permission.
    expect(kpisApi.getKpis).not.toHaveBeenCalled()
    expect(within(main).getByRole('link', { name: /^Event requests/ })).not.toHaveTextContent(/waiting/)
    for (const link of within(nav).getAllByRole('link')) {
      const to = link.getAttribute('href')
      // The phone overview reaches every page of the menu.
      if (to !== '/admin') expect(main.querySelector(`a[href="${to}"]`), to ?? '').not.toBeNull()
    }
  })

  it('shows what needs a person, and lets a super admin run failed jobs again', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['super_admin'], permissions: ['settings.manage'], suppliers: [] }))
    system.getSystemStatus.mockResolvedValue({ ...healthy, scheduler: 'late', failed_jobs: 2, failed_tasks: ['subscriptions:advance'], refunds_asked: 1 })
    system.retryFailedJobs.mockResolvedValue({ ...healthy, scheduler: 'late' })
    renderRoute('/admin')
    const attention = within((await screen.findByRole('heading', { name: 'Needs attention' })).closest('section')!)
    expect(attention.getByRole('link', { name: 'Open: 1 refund asked' })).toHaveAttribute('href', '/admin/payments?status=refund_asked')
    expect(attention.getByText(/subscriptions:advance/)).toBeInTheDocument()
    await user.click(attention.getByRole('button', { name: 'Run them again' }))
    await waitFor(() => expect(screen.queryByText('2 background jobs failed')).not.toBeInTheDocument())
    expect(screen.getByText('Scheduled tasks stopped')).toBeInTheDocument()
  })

  it('shows no attention block while everything runs', async () => {
    renderRoute('/admin')
    await screen.findByRole('heading', { name: 'Waiting for you' })
    await waitFor(() => expect(system.getSystemStatus).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: 'Needs attention' })).not.toBeInTheDocument()
  })

  it('says whether profiles go online by themselves, and only settings.manage changes it', async () => {
    const user = userEvent.setup()
    const { unmount } = renderRoute('/admin/publication-review')
    expect(await screen.findByRole('heading', { name: 'Automatic publishing is off' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn it on' })).not.toBeInTheDocument()
    unmount()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['super_admin'], permissions: ['settings.manage'], suppliers: [] }))
    system.setAutomaticPublication.mockResolvedValue({ ...healthy, publication: { automatic: true, published_by_system_7_days: 0 } })
    renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Turn it on' }))
    expect(system.setAutomaticPublication.mock.calls[0][0]).toBe(true)
    expect(await screen.findByRole('heading', { name: 'Automatic publishing is on' })).toBeInTheDocument()
  })

  it('shows recorded figures to an admin who may see them', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], permissions: ['analytics.platform'], suppliers: [] }))
    vi.mocked(kpisApi.getKpis).mockResolvedValue({
      supply: { published: 12, verified_share: { value: null, numerator: 0, denominator: 0 } }, demand: { inquiries: 3, event_requests: 1 },
    } as kpisApi.AdminKpis)
    renderRoute('/admin')
    const figures = within((await screen.findByRole('heading', { name: 'Last 30 days' })).closest('section')!)
    expect(await figures.findByText('12')).toBeInTheDocument()
    expect(figures.getByText('Not enough data')).toBeInTheDocument()
    expect(figures.getByRole('link', { name: 'Open the KPI report' })).toHaveAttribute('href', '/admin/kpis')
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

  it('writes the changes of an audit entry as sentences, and folds a long list', async () => {
    const entry = (row_ref: string, changes: unknown) => ({
      row_ref, actor: null, actor_email: null, actor_role: null, action: 'supplier.published', auditable_type: null, subject: null, auditable_ref: null,
      reason: null, changes, request_id: null, created_at: '2026-12-22T17:00:00Z',
    })
    review.listAuditLogs.mockResolvedValue({ ...page(2), data: [
      entry('a', { status: { before: 'pending_review', after: 'published' }, note: { before: null, after: 'ok' } }),
      entry('b', { one: 1, two: true, three: 'x' }),
    ] } as never)
    renderRoute('/admin/audit-logs')
    expect((await screen.findByText('Status:')).closest('li')).toHaveTextContent('Status: pending review → published')
    expect(screen.getByText('Note:').closest('li')).toHaveTextContent('Note: empty → ok')
    expect(screen.getByText('View 3 changes').closest('details')).toHaveTextContent('Two: yes')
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
    expect(screen.getByRole('button', { name: 'Published' })).toHaveAttribute('aria-pressed', 'true')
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
    await userEvent.click(within(await screen.findByRole('group', { name: 'Publication status' })).getByRole('button', { name: 'All' }))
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
    await user.click(within(screen.getByRole('group', { name: 'Queue status' })).getByRole('button', { name: 'Verified' }))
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
    expect(review.decideSupplier).toHaveBeenCalledWith(supplier.id, 'reject', 'Add real photos', { name: 'Bloom Studio', facebook_url: null })
    expect(await screen.findByText('Bloom Studio: Submission rejected. Nothing else is waiting.')).toBeInTheDocument()
    // It was the last one, so the queue shows again.
    expect(await screen.findByRole('button', { name: 'Pending review' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('goes on with the next waiting business after a decision', async () => {
    const user = userEvent.setup()
    const next = { ...supplier, id: '01jsupplier000000000000002', name: 'Lens Studio' }
    review.listSuppliers.mockResolvedValueOnce({ ...page(2), data: [supplier, next] }).mockResolvedValue({ ...page(1), data: [next] })
    review.getSupplierReview.mockImplementation(async (id) => ({ ...(id === next.id ? next : supplier), ...detail }))
    review.decideSupplier.mockResolvedValue({ ...supplier, status: 'published' })
    const { router } = renderRoute('/admin/publication-review')
    await user.click((await screen.findAllByRole('button', { name: 'Inspect profile' }))[0])
    await user.click(await screen.findByRole('button', { name: 'Publish supplier' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publish supplier' }))
    // What was on screen goes along, so a change made in the meantime is not published unseen.
    expect(review.decideSupplier).toHaveBeenCalledWith(supplier.id, 'publish', undefined, { name: 'Bloom Studio', facebook_url: null })
    expect(await screen.findByText('Bloom Studio: Supplier published. Next: Lens Studio.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Lens Studio' })).toHaveFocus()
    expect(router.state.location.search).toBe(`?open=${next.id}`)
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

  it('asks the admin to check the Facebook link before publishing', async () => {
    const user = userEvent.setup()
    review.listSuppliers.mockResolvedValue({ ...page(1), data: [supplier] })
    review.getSupplierReview.mockResolvedValue({ ...supplier, ...detail, facebook_url: 'https://www.facebook.com/profile.php?id=100012345678' })
    renderRoute('/admin/publication-review')
    await user.click(await screen.findByRole('button', { name: 'Inspect profile' }))
    expect(await screen.findByRole('heading', { name: 'Before you publish: does this Facebook belong to the business?' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the Messenger chat' })).toHaveAttribute('href', 'https://m.me/100012345678')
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

describe('verification decisions', () => {
  const item = (n: number, name: string) => ({
    id: `01jverification000000000000${n}`, status: 'pending', submitted_at: null, evidence_count: 1,
    supplier: { id: `s${n}`, name, slug: `s-${n}`, publication_status: 'draft', verification_status: 'pending' },
  })
  const [first, second] = [item(1, 'Bloom Studio'), item(2, 'Lens Studio')]
  const record = (from: typeof first) => ({
    id: from.id, status: 'pending', supplier_note: null, decision_reason: null, submitted_at: null, reviewed_at: null, previous_id: null, is_latest: true, shared_contacts: [],
    supplier: { id: from.supplier.id, name: from.supplier.name, slug: from.supplier.slug, status: 'draft', facebook_url: null }, evidence: [],
  })
  const width = (wide: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: wide && query.includes('min-width'), media: query }))

  beforeEach(() => {
    review.listVerifications.mockResolvedValueOnce({ ...page(2), data: [first, second] }).mockResolvedValue({ ...page(1), data: [second] })
    review.getVerification.mockImplementation(async (id) => record(id === second.id ? second : first))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('opens the first waiting submission on a wide screen, and moves to the next after approving', async () => {
    width(true)
    const user = userEvent.setup()
    review.decideVerification.mockResolvedValue({ ...record(first), status: 'verified' })
    renderRoute('/admin/verifications')
    expect(await screen.findByRole('heading', { level: 2, name: 'Bloom Studio' })).not.toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Approve verification' }))
    const dialog = await screen.findByRole('dialog', { name: 'Approve Bloom Studio?' })
    expect(dialog).toHaveTextContent('The Verified badge shows on the public profile')
    expect(review.decideVerification).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }))
    expect(review.decideVerification).toHaveBeenCalledWith(first.id, 'approve', undefined, { name: 'Bloom Studio', facebook_url: null })
    expect(await screen.findByText('Bloom Studio: Verification approved. Next: Lens Studio.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Lens Studio' })).toHaveFocus()
    // Reading a submission is audited: the decided one is not loaded a second time.
    expect(review.getVerification.mock.calls.map(([id]) => id)).toEqual([first.id, second.id])
  })

  it('waits for a choice on a phone, and says when a reason is missing', async () => {
    width(false)
    const user = userEvent.setup()
    review.decideVerification.mockRejectedValue(new ApiError({ message: 'Someone else decided this.', status: 409, code: 'CONFLICT' }))
    renderRoute('/admin/verifications')
    await user.click(await screen.findByRole('button', { name: /Bloom Studio/ }))
    expect(review.getVerification).toHaveBeenCalledTimes(1)
    await user.click(await screen.findByRole('button', { name: 'Reject evidence' }))
    expect(screen.getByText('Write a reason of at least 5 characters first.')).toBeInTheDocument()
    expect(review.decideVerification).not.toHaveBeenCalled()
    const reason = screen.getByLabelText('Decision reason / feedback')
    expect(reason).toHaveFocus()
    await user.type(reason, 'Link does not open')
    await user.click(screen.getByRole('button', { name: 'Reject evidence' }))
    // A refusal shows beside the form and keeps what was written.
    expect(await screen.findByText('Someone else decided this.')).toBeInTheDocument()
    expect(screen.getByLabelText('Decision reason / feedback')).toHaveValue('Link does not open')
  })
})
