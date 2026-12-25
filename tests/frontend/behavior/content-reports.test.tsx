import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as adminReports from '@/lib/admin/reports-api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import * as reports from '@/lib/public/reports'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), getSupplier: vi.fn() }))
vi.mock('@/lib/public/appreciations', () => ({ rememberAppreciation: vi.fn(), takePendingAppreciation: vi.fn(() => null), setAppreciated: vi.fn(async () => {}), recordView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/reports', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/reports')>()), submitReport: vi.fn() }))
vi.mock('@/lib/admin/reports-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/reports-api')>()), listReports: vi.fn(), decideReport: vi.fn(), readReportedMessage: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []) }))

const supplier = discovery.supplierSchema.parse({
  slug: 'bloom-studio',
  name: 'Bloom Studio',
  portfolio: [{ id: '01jfake0000000000000000099', caption: 'Garden', alt_text: 'Garden', image_url: 'https://example.test/a-large.webp', width: 1600, height: 1200 }],
  contact: {},
}) as PublicSupplier
const submit = vi.mocked(reports.submitReport)

describe('Report a profile or photo (WP-2.11)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(supplier)
    submit.mockResolvedValue('Thanks — an admin will review this.')
  })

  it('a guest reports the profile from the About tab; Other needs details', async () => {
    const user = userEvent.setup()
    renderRoute('/suppliers/bloom-studio')
    await user.click(await screen.findByRole('tab', { name: 'About' }))
    await user.click(screen.getByRole('button', { name: 'Report this profile' }))

    const dialog = await screen.findByRole('dialog', { name: 'Report this profile' })
    const send = within(dialog).getByRole('button', { name: 'Send report' })
    expect(send).toBeDisabled()
    await user.click(within(dialog).getByRole('radio', { name: 'Something else' }))
    expect(send).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Details'), 'Copied my page')
    await user.type(within(dialog).getByLabelText(/Your email/), 'me@example.test')
    await user.click(send)

    expect(await within(dialog).findByText('Thanks — an admin will review this.')).toBeInTheDocument()
    expect(submit).toHaveBeenCalledWith({ target: { type: 'supplier', slug: 'bloom-studio' }, reason: 'other', details: 'Copied my page', reporter_email: 'me@example.test' })
  })

  it('a signed-in visitor reports a photo from the viewer without an email field', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    const user = userEvent.setup()
    renderRoute('/suppliers/bloom-studio')
    await user.click((await screen.findByRole('img', { name: 'Garden' })).closest('a, button') as HTMLElement)
    const viewer = await screen.findByRole('dialog', { name: /Bloom Studio/ })
    await user.click(within(viewer).getByRole('button', { name: 'Report this photo' }))

    const dialog = await screen.findByRole('dialog', { name: 'Report this photo' })
    expect(within(dialog).queryByLabelText(/Your email/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('radio', { name: /someone else’s photo/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))

    await waitFor(() => expect(submit).toHaveBeenCalledWith({ target: { type: 'portfolio_item', id: '01jfake0000000000000000099' }, reason: 'copyright' }))
    expect(await within(dialog).findByRole('button', { name: 'Done' })).toBeInTheDocument()
  })
})

const report: adminReports.AdminReport = {
  id: '01jreport00000000000000001', status: 'open', reason: 'copyright', details: 'My photo', reporter_email: 'owner@example.test',
  created_at: '2026-12-22T10:00:00+08:00', resolved_at: null, resolution_note: null, open_reports_on_target: 2,
  target: {
    type: 'portfolio_item',
    supplier: { id: '01jsupplier000000000000001', name: 'Bloom Studio', slug: 'bloom-studio', status: 'published', deleted: false },
    item: { id: '01jfake0000000000000000099', type: 'image', caption: 'Garden', thumb_url: 'https://example.test/t.webp', moderation_status: 'approved' },
    message: null,
    event_plan: null,
  },
}

describe('Admin Reports page (WP-2.11)', () => {
  beforeEach(() => {
    dismissToast()
    render(<Toaster />)
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
    vi.mocked(adminReports.listReports).mockResolvedValue({ data: [report], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    vi.mocked(adminReports.decideReport).mockResolvedValue(2)
  })

  it('lists a report and removes the photo with a note and a reason for the supplier', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/reports')
    expect(await screen.findByText('owner@example.test', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('2 open reports on this item')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio')
    expect(screen.getByRole('link', { name: 'Review business Bloom Studio' })).toHaveAttribute('href', '/admin/publication-review?open=01jsupplier000000000000001')

    await user.click(screen.getByRole('button', { name: 'Remove photo' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove photo' })
    const confirm = within(dialog).getByRole('button', { name: 'Remove photo' })
    await user.type(within(dialog).getByLabelText('Reason for the supplier'), 'Another photographer owns this photo.')
    await user.type(within(dialog).getByLabelText('Note for admins'), 'Copy')
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Note for admins'), 'right confirmed')
    await user.click(confirm)

    expect(adminReports.decideReport).toHaveBeenCalledWith('01jreport00000000000000001', 'remove_item', 'Copyright confirmed', 'Another photographer owns this photo.')
    expect(await screen.findByText('Resolved 2 reports.')).toBeInTheDocument()
  })

  it('dismisses and suspends through their own dialogs, and filters by status', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/reports')
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }))
    await user.type(within(await screen.findByRole('dialog', { name: 'Dismiss report' })).getByLabelText('Note for admins'), 'Licensed photo')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(adminReports.decideReport).toHaveBeenCalledWith('01jreport00000000000000001', 'dismiss', 'Licensed photo', ''))

    await user.click(await screen.findByRole('button', { name: 'Suspend supplier' }))
    const dialog = await screen.findByRole('dialog', { name: 'Suspend supplier' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(adminReports.decideReport).toHaveBeenCalledTimes(1)

    // Nothing sets "in review" yet, so it is not offered as a filter.
    const statuses = within(screen.getByRole('group', { name: 'Status' }))
    expect(statuses.queryByRole('button', { name: 'In review' })).not.toBeInTheDocument()
    await user.click(statuses.getByRole('button', { name: 'Dismissed' }))
    expect(statuses.getByRole('button', { name: 'Dismissed' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(adminReports.listReports).toHaveBeenLastCalledWith('dismissed', 1))
  })

  it('searches by name and keeps the filters in the address', async () => {
    const user = userEvent.setup()
    vi.mocked(adminReports.listReports).mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })
    renderRoute('/admin/reports?status=dismissed&page=3')
    await waitFor(() => expect(adminReports.listReports).toHaveBeenCalledWith('dismissed', 3))

    await user.type(await screen.findByLabelText('Search by business or plan name'), 'bloom')
    await waitFor(() => expect(adminReports.listReports).toHaveBeenLastCalledWith('dismissed', 1, 'bloom'))
    expect(await screen.findByText('No reports with this status match that name.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dismissed' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('does not offer to suspend a deleted or already suspended business', async () => {
    const about = (id: string, changes: { status?: string; deleted?: boolean }): adminReports.AdminReport =>
      ({ ...report, id, target: { ...report.target, supplier: { ...report.target.supplier!, name: id, ...changes } } })
    vi.mocked(adminReports.listReports).mockResolvedValue({ data: [about('Gone', { deleted: true }), about('Held', { status: 'suspended' })], meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 } })
    renderRoute('/admin/reports')
    const gone = (await screen.findByText('Business deleted')).closest('li')!
    expect(within(gone).queryByRole('link')).not.toBeInTheDocument()
    expect(within(gone).getByRole('button', { name: 'Dismiss' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review business Held' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Suspend supplier' })).not.toBeInTheDocument()
  })

  it('reads a reported message on request and removes it; only a supplier’s message can suspend', async () => {
    const message = (id: string, from: 'supplier' | 'customer'): adminReports.AdminReport => ({
      ...report, id, reason: 'inappropriate', details: null, open_reports_on_target: 1,
      target: { ...report.target, type: 'inquiry_message', item: null, message: { id: `m-${id}`, from, sent_at: '2026-12-22T10:00:00+08:00', removed: false } },
    })
    vi.mocked(adminReports.listReports).mockResolvedValue({ data: [message('r1', 'supplier'), message('r2', 'customer')], meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 } })
    vi.mocked(adminReports.readReportedMessage).mockResolvedValue('Rude words')
    const user = userEvent.setup()
    renderRoute('/admin/reports')
    const [fromSupplier, fromCustomer] = (await screen.findAllByRole('button', { name: 'Read message' })).map((button) => button.closest('li') as HTMLElement)
    expect(adminReports.readReportedMessage).not.toHaveBeenCalled()
    expect(within(fromSupplier).getByRole('button', { name: 'Suspend supplier' })).toBeInTheDocument()
    expect(within(fromCustomer).queryByRole('button', { name: 'Suspend supplier' })).not.toBeInTheDocument()
    expect(within(fromCustomer).queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument()

    await user.click(within(fromSupplier).getByRole('button', { name: 'Read message' }))
    expect(await within(fromSupplier).findByText('Rude words')).toBeInTheDocument()
    expect(adminReports.readReportedMessage).toHaveBeenCalledWith('r1')

    await user.click(within(fromSupplier).getByRole('button', { name: 'Remove message' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove message' })
    await user.type(within(dialog).getByLabelText('Note for admins'), 'Abusive words')
    expect(within(dialog).getByRole('button', { name: 'Remove message' })).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Reason for the sender'), 'Keep messages polite')
    await user.click(within(dialog).getByRole('button', { name: 'Remove message' }))
    await waitFor(() => expect(adminReports.decideReport).toHaveBeenCalledWith('r1', 'remove_message', 'Abusive words', 'Keep messages polite'))
  })
})
