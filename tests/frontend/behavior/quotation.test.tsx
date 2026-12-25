import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import { fetchBilling, startTrial } from '@/lib/supplier/billing'
import * as quotationsApi from '@/lib/supplier/quotations'
import type { Quotation, QuotationInput } from '@/lib/supplier/quotations'
import { downloadBlob } from '@/lib/supplier/share-card'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()),
  getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()),
  getInquiries: vi.fn(), getServices: vi.fn(async () => []), getPackages: vi.fn(async () => []),
}))
vi.mock('@/lib/supplier/attributes-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/attributes-api')>()), getAttributes: vi.fn(async () => []) }))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []), getAlbums: vi.fn(async () => []) }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }))
vi.mock('@/lib/supplier/share-card', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/share-card')>()), downloadBlob: vi.fn() }))
vi.mock('@/lib/supplier/quotations', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/quotations')>()), getQuotations: vi.fn(), startQuotation: vi.fn(), saveQuotation: vi.fn(), deleteQuotation: vi.fn(async () => undefined), previewQuotation: vi.fn(), exportQuotation: vi.fn() }))

const api = vi.mocked(quotationsApi)
const ID = '01jfake0000000000000000001'
const png = new Blob(['png'], { type: 'image/png' })
const started: QuotationInput = {
  customer_name: 'Ana', event_name: 'Wedding', event_date: '2027-06-20', valid_until: null, inclusions: null, note: null, inquiry: 'inq', proposal: null,
  lines: [{ description: 'Full coverage', quantity: '1.00', unit_price: '18000.00' }],
}
const saved: Quotation = { ...started, id: 'q1', lines: started.lines, total_amount: '18000.00', updated_at: '2026-12-25T02:00:00+00:00' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }))
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
  vi.mocked(supplierApi.getInquiries).mockResolvedValue({
    data: [{
      id: '01jinquiry00000000000000001', contact: { name: 'Ana', email: 'ana@example.test', mobile: null, preferred_method: 'email' },
      event: { type: 'Wedding', date: '2027-06-20', location: null, guest_count: null, budget: null }, message: 'How much?', status: 'viewed', outcome: null,
      viewed_at: null, responded_at: null, closed_at: null, created_at: '2026-12-19T10:00:00+00:00', thread: null, full_package: null,
    }],
    meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
  })
  api.startQuotation.mockResolvedValue({ input: started, can_use: true })
  api.getQuotations.mockResolvedValue({ data: [], meta: { can_use: true } })
  api.saveQuotation.mockResolvedValue(saved)
  api.previewQuotation.mockResolvedValue(png)
  api.exportQuotation.mockResolvedValue(png)
})
afterEach(() => { Reflect.deleteProperty(navigator, 'canShare') })

async function fromInquiry(user: ReturnType<typeof userEvent.setup>) {
  renderRoute('/supplier/test-supplier/inquiries')
  await user.click(await screen.findByRole('button', { name: /Ana/ }))
  await user.click(screen.getByRole('button', { name: 'Make a quotation' }))
  const dialog = await screen.findByRole('dialog', { name: 'Make a quotation' })
  await within(dialog).findByLabelText('Customer name (optional)')
  return dialog
}

describe('quotations (WP-4.8)', () => {
  it('starts from the inquiry, adds up the lines, saves and downloads', async () => {
    const user = userEvent.setup()
    const dialog = await fromInquiry(user)
    expect(api.startQuotation).toHaveBeenCalledWith(ID, { inquiry: '01jinquiry00000000000000001' })
    expect(within(dialog).getByLabelText('Customer name (optional)')).toHaveValue('Ana')
    expect(within(dialog).getByLabelText('Price each (₱)')).toHaveValue('18000')
    expect(within(dialog).getByLabelText('Quotation total')).toHaveTextContent('₱18,000')

    await user.click(within(dialog).getByRole('button', { name: 'Add a line' }))
    const line = within(within(dialog).getByRole('group', { name: 'Line 2' }))
    await user.type(line.getByLabelText('Description'), 'Extra hour')
    await user.clear(line.getByLabelText('Quantity'))
    await user.type(line.getByLabelText('Quantity'), '2')
    await user.type(line.getByLabelText('Price each (₱)'), '1500')
    expect(within(dialog).getByLabelText('Quotation total')).toHaveTextContent('₱21,000')

    await user.click(within(dialog).getByRole('button', { name: 'Download' }))
    expect(await within(dialog).findByText('Saved and downloaded.')).toBeInTheDocument()
    expect(api.saveQuotation).toHaveBeenCalledWith(ID, null, expect.objectContaining({ inquiry: 'inq', lines: [{ description: 'Full coverage', quantity: '1', unit_price: '18000' }, { description: 'Extra hour', quantity: '2', unit_price: '1500' }] }))
    expect(api.exportQuotation).toHaveBeenCalledWith(ID, 'q1')
    expect(downloadBlob).toHaveBeenCalledWith(png, 'test-supplier-quotation.png')
    // Nothing changed since, so a second download does not save it again.
    await user.click(within(dialog).getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(2))
    expect(api.saveQuotation).toHaveBeenCalledTimes(1)
  })

  it('on Free shows a preview, and says that saving comes with Pro', async () => {
    api.startQuotation.mockResolvedValue({ input: started, can_use: false })
    const user = userEvent.setup()
    const dialog = await fromInquiry(user)
    expect(within(dialog).getByText('Save and download come with Pro.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Download' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'See a preview' }))
    expect(await within(dialog).findByRole('img', { name: 'Preview of your quotation' })).toBeInTheDocument()
    expect(api.saveQuotation).not.toHaveBeenCalled()
  })

  it('starts the trial from the form and keeps what was filled in', async () => {
    api.startQuotation.mockResolvedValue({ input: started, can_use: false })
    const free = await fetchBilling('')
    vi.mocked(fetchBilling).mockResolvedValue({ ...free, trial_offer: { plan: 'Pro', days: 14 } })
    vi.mocked(startTrial).mockResolvedValue({} as Awaited<ReturnType<typeof startTrial>>)
    const user = userEvent.setup()
    const dialog = await fromInquiry(user)
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'Deposit holds the date')
    api.startQuotation.mockResolvedValue({ input: started, can_use: true })
    await user.click(await within(dialog).findByRole('button', { name: 'Try Pro free for 14 days' }))
    expect(await within(dialog).findByRole('button', { name: 'Download' })).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveValue('Deposit holds the date')
  })

  it('starts from a package', async () => {
    vi.mocked(supplierApi.getPackages).mockResolvedValue([{
      id: '01jpack00000000000000000001', name: 'Gold', description: null, category: null, service: null, full_event: null, album: null, missing: [], price_type: 'fixed', price_from: '18000.00', price_to: null,
      min_guests: null, max_guests: null, inclusions: [], specs: null, is_active: true, sort_order: 0, created_at: null, updated_at: null,
    }])
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Make a quotation for Gold' }))
    await screen.findByLabelText('Quotation total')
    expect(api.startQuotation).toHaveBeenCalledWith(ID, { package: '01jpack00000000000000000001' })
  })

  it('offers Share only where the browser can share a picture', async () => {
    const user = userEvent.setup()
    expect(within(await fromInquiry(user)).queryByRole('button', { name: 'Share' })).not.toBeInTheDocument()
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    await user.type(within(screen.getByRole('dialog')).getByLabelText('Note (optional)'), 'x')
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Share' })).toBeInTheDocument()
  })

  it('copies a saved one for another customer without the name, event or date', async () => {
    api.getQuotations.mockResolvedValue({ data: [{ ...saved, note: 'Ana, your deposit is received' }], meta: { can_use: true } })
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Copy the quotation for Ana for another customer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Make a quotation' })
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveValue('')
    for (const label of ['Customer name (optional)', 'Event (optional)', 'Event date (optional)']) expect(within(dialog).getByLabelText(label)).toHaveValue('')
    expect(within(dialog).getByLabelText('Description')).toHaveValue('Full coverage')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.saveQuotation).toHaveBeenCalledWith(ID, null, expect.not.objectContaining({ inquiry: 'inq' })))
  })

  it('after the plan ends a saved one can be viewed and deleted only', async () => {
    api.getQuotations.mockResolvedValue({ data: [saved], meta: { can_use: false } })
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'View the quotation for Ana' }))
    expect(screen.getByRole('img', { name: /Quotation for Ana: Full coverage/ })).toHaveAttribute('src', expect.stringContaining('/quotations/q1/preview'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: /Open the quotation/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete the quotation for Ana' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deleteQuotation).toHaveBeenCalledWith(ID, 'q1'))
  })
})
