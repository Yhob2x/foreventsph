import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as plans from '@/lib/event-plans'
import * as discovery from '@/lib/public/discovery'
import * as fullPackages from '@/lib/public/full-packages'
import type { FullPackage } from '@/lib/public/full-packages'
import * as myInquiries from '@/lib/public/my-inquiries'
import * as portfolio from '@/lib/supplier/portfolio-api'
import * as supplierApi from '@/lib/supplier/api'
import { createBusiness } from '../fixtures/business'
import { createPlan, createPlanSummary, PLAN_ID } from '../fixtures/event-plan'
import { createPackageFixture } from '../fixtures/package'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/collaborators-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/collaborators-api')>()), getCredits: vi.fn(async () => [
  { id: 'c1', status: 'pending', role: 'Florist', supplier: { id: 's1', name: 'Rosal Flowers', slug: 'rosal', logo_url: null } },
  { id: 'c2', status: 'accepted', role: 'Band', supplier: { id: 's2', name: 'Villa Band', slug: 'villa', logo_url: null } },
]) }))
vi.mock('@/lib/public/full-packages', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/full-packages')>()), listFullPackages: vi.fn() }))
vi.mock('@/lib/public/my-inquiries', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/my-inquiries')>()), listMyInquiries: vi.fn(), startOrganizerPlan: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/event-plans')>()), getPlan: vi.fn(), listMyPlans: vi.fn(), listPublishedPlans: vi.fn(() => new Promise(() => {})) }))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), getSupplier: vi.fn(), submitPublicInquiry: vi.fn() }))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getAlbums: vi.fn() }))
vi.mock('@/lib/supplier/attributes-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/attributes-api')>()), getAttributes: vi.fn(async () => []) }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getServices: vi.fn(async () => []), getPackages: vi.fn(), createPackage: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => [{ slug: 'wedding', name: 'Wedding' }]),
  listLocations: vi.fn(async () => [{ slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', psgc_code: null }]),
}))

const PACKAGE_ID = '01jpackage0000000000000001'
const fullPackage = (overrides: Partial<FullPackage> = {}): FullPackage => ({
  id: PACKAGE_ID, name: 'Complete garden wedding', event_type: { slug: 'wedding', name: 'Wedding' }, price_type: 'fixed', price_from: '180000.00', price_to: null, price_basis: null,
  min_guests: null, max_guests: 150, inclusions: ['Venue styling', 'Food', 'Host', 'Photos'], cover: { url: 'https://example.test/a.webp', srcset: null, alt_text: 'Garden aisle' },
  supplier: { slug: 'grand-day', name: 'Grand Day Events', logo_url: null, town: 'City of Kabankalan' },
  team: [{ id: 't1', name: 'Rosal Flowers', slug: 'rosal', logo_url: null, role: 'Florist' }], ...overrides,
})
const page = (data = [fullPackage()], meta = {}) => ({ data, meta: { current_page: 1, last_page: 1, per_page: 12, total: data.length, ...meta } })
const list = vi.mocked(fullPackages.listFullPackages)
const customer = createMe({ roles: ['customer'], suppliers: [] })

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  vi.mocked(authApi.fetchMe).mockResolvedValue(customer)
  list.mockResolvedValue(page())
})

describe('Full packages page', () => {
  it('shows who organizes, the one price, and opens the package on the profile', async () => {
    list.mockResolvedValue(page([fullPackage(), fullPackage({ id: 'other', name: 'Another one' })]))
    renderRoute('/full-packages')
    const link = await screen.findByRole('link', { name: 'Complete garden wedding' })
    expect(link).toHaveAttribute('href', `/suppliers/grand-day?tab=services&package=${PACKAGE_ID}`)
    const card = link.closest('article')!
    for (const text of ['₱180,000', 'By Grand Day Events', 'For up to 150 guests', 'and 1 more', 'Event in the photo made with Rosal Flowers']) expect(within(card).getByText(text)).toBeInTheDocument()
  })
  it('gives a package that is alone a wide card with more of what is included', async () => {
    renderRoute('/full-packages')
    expect(await screen.findByText('Photos')).toBeInTheDocument() // the fourth item
    expect(screen.queryByText('and 1 more')).not.toBeInTheDocument()
  })
  it('keeps the filters in the address and ignores ones the API would refuse', async () => {
    const { router } = renderRoute('/full-packages?guests=0&page=2')
    await waitFor(() => expect(list).toHaveBeenCalledWith(expect.objectContaining({ guests: undefined, page: 2 })))
    await userEvent.type(screen.getByLabelText('Price up to (₱)'), '₱200,000')
    await screen.findByRole('option', { name: 'Wedding' })
    await userEvent.selectOptions(screen.getByLabelText('Event type'), 'wedding')
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ event_type: 'wedding', max_price: '200000', page: 1 })))
    expect(router.state.location.search).toContain('max_price=200000')
    expect(screen.getByLabelText('Price up to (₱)')).toHaveValue('200,000')
  })
  it('offers planning it yourself while there is none', async () => {
    list.mockResolvedValue(page([]))
    renderRoute('/full-packages')
    expect(await screen.findByRole('link', { name: 'Plan it yourself' })).toHaveAttribute('href', '/event-planner')
  })
})

describe('Compare a plan with full packages', () => {
  const plan = () => createPlan({ budget: { ...createPlan().budget, items: [
    { id: 'b1', name: 'Catering', supplier_category: null, planned_amount: '90000.00', quoted_amount: '120000.00', actual_amount: null },
    { id: 'b2', name: 'Gown', supplier_category: null, planned_amount: '30000.50' },
    { id: 'b3', name: 'Host', supplier_category: null, planned_amount: null },
  ] } })
  const open = async () => {
    renderRoute(`/account/plans/${PLAN_ID}/budget`)
    await userEvent.click(await screen.findByRole('button', { name: 'Compare with full packages' }))
  }
  beforeEach(() => { vi.mocked(plans.getPlan).mockResolvedValue(plan()) })

  it('adds what the package does not cover, using quotes before planned amounts', async () => {
    list.mockResolvedValue(page([fullPackage({ price_from: '100000.00' })]))
    await open()
    expect(await screen.findByText('The package is ₱50,000.50 less than your own plan')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith({ event_type: 'wedding', location: 'kabankalan-city', guests: '100' })
    expect(screen.getByText(/1 of your budget items has no amount yet/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('checkbox', { name: /Gown/ }))
    expect(screen.getByText('The package is ₱20,000 less than your own plan')).toBeInTheDocument()
    expect(screen.getByText('₱100,000 for the package and ₱30,000.50 you pay yourself is ₱130,000.50. Your own plan is ₱150,000.50.')).toBeInTheDocument()
  })
  it('tries another package, and never invents a total without a price', async () => {
    list.mockResolvedValue(page([fullPackage(), fullPackage({ id: 'other', name: 'Villa wedding', price_type: 'on_request', price_from: null })]))
    await open()
    expect(await screen.findByText('The package is ₱29,999.50 more than your own plan')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Package to compare'), 'other')
    expect(screen.getByText(/gives a price on request/)).toBeInTheDocument()
    expect(screen.queryByText(/more than your own plan/)).not.toBeInTheDocument()
  })
  it('counts a price per person for all guests, and gives no total for a price per hour', async () => {
    list.mockResolvedValue(page([fullPackage({ price_from: '900.00', price_basis: 'per head' }), fullPackage({ id: 'other', name: 'By the hour', price_from: '5000.00', price_basis: 'per hour' })]))
    await open()
    expect(await screen.findByText('The package is ₱60,000.50 less than your own plan')).toBeInTheDocument() // 100 guests
    await userEvent.selectOptions(screen.getByLabelText('Package to compare'), 'other')
    expect(screen.getByText('This price is per hour, so ask the organizer for a total to compare.')).toBeInTheDocument()
  })
  it('says a starting price can go up', async () => {
    list.mockResolvedValue(page([fullPackage({ price_type: 'starting_at' })]))
    await open()
    expect(await screen.findByText(/uses the organizer’s lowest price/)).toBeInTheDocument()
  })
  it('looks wider when nothing fits the town and size', async () => {
    list.mockResolvedValueOnce(page([])).mockResolvedValue(page())
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'Look at all of Negros, any size' }))
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ event_type: 'wedding' }))
    expect(await screen.findByLabelText('Package to compare')).toBeInTheDocument()
  })
  it('asks the organizer about that package from the plan', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({ slug: 'grand-day', name: 'Grand Day Events', inquiry_consent: 'I agree', packages: [{ id: PACKAGE_ID, name: 'Complete garden wedding', full_event: 'Wedding' }] }))
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'Message Grand Day Events' }))
    expect(await screen.findByLabelText('Service or package (optional)')).toHaveValue('package:Complete garden wedding')
  })
  it('is not offered once the event has an organizer', async () => {
    vi.mocked(plans.getPlan).mockResolvedValue({ ...plan(), organizer_name: 'Grand Day Events' })
    renderRoute(`/account/plans/${PLAN_ID}/budget`)
    expect(await screen.findByRole('button', { name: 'Add item' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Compare with full packages' })).not.toBeInTheDocument()
  })
})

describe('Starting the event', () => {
  const inquiry = (full_package: myInquiries.MyInquiry['full_package']): myInquiries.MyInquiry => ({
    id: 'inq1', supplier: { name: 'Grand Day Events', slug: 'grand-day', logo_url: null }, event_type: 'Wedding', event_date: null, created_at: '2026-12-20T08:00:00+08:00', status: 'sent', thread: null, full_package,
  })
  const inquiries = (full_package: myInquiries.MyInquiry['full_package']) => vi.mocked(myInquiries.listMyInquiries).mockResolvedValue({ data: [inquiry(full_package)], meta: page().meta })

  it('says what the organizer will see before it starts, then opens the plan', async () => {
    inquiries({ name: 'Complete garden wedding', plan: null, can_start: true })
    vi.mocked(myInquiries.startOrganizerPlan).mockRejectedValueOnce(new ApiError({ code: 'PLAN_HAS_ORGANIZER', message: 'This plan already has an organizer.', status: 409 })).mockResolvedValue(PLAN_ID)
    vi.mocked(plans.getPlan).mockResolvedValue(createPlan())
    const { router } = renderRoute('/account/inquiries')
    const start = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Start the event' }))
      const dialog = await screen.findByRole('dialog', { name: 'Start the event with Grand Day Events?' })
      expect(dialog).toHaveTextContent('will see and can change everything')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Start the event' }))
    }
    await start()
    expect(await screen.findByRole('alert')).toHaveTextContent('already has an organizer')
    await start()
    await waitFor(() => expect(router.state.location.pathname).toBe(`/account/plans/${PLAN_ID}`))
  })
  it('opens a started event, and stays quiet when it cannot start', async () => {
    inquiries({ name: 'Complete garden wedding', plan: PLAN_ID, can_start: false })
    const { unmount } = renderRoute('/account/inquiries')
    expect(await screen.findByRole('link', { name: 'Open the event' })).toHaveAttribute('href', `/account/plans/${PLAN_ID}`)
    unmount()
    inquiries({ name: 'Complete garden wedding', plan: null, can_start: false })
    renderRoute('/account/inquiries')
    await screen.findByRole('link', { name: 'Grand Day Events' })
    expect(screen.queryByRole('button', { name: 'Start the event' })).not.toBeInTheDocument()
  })
})

it('shows client events only to someone who has them', async () => {
  const meta = { current_page: 1, last_page: 1, total: 1, max: 20, clients: 1 }
  vi.mocked(plans.listMyPlans).mockResolvedValue({ data: [createPlanSummary({ role: 'administrator', organizer_name: 'Grand Day Events', next_task: { title: 'Confirm the menu', due_date: '2099-05-01' } })], meta })
  renderRoute('/account/plans')
  await userEvent.click(await screen.findByRole('button', { name: 'Client events (1)' }))
  await waitFor(() => expect(plans.listMyPlans).toHaveBeenLastCalledWith(1, true))
  expect(await screen.findByText('Confirm the menu')).toBeInTheDocument()
})

it('asks for the event and its album on a full event package', async () => {
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness())
  vi.mocked(supplierApi.getPackages).mockResolvedValue([createPackageFixture({
    id: PACKAGE_ID, name: 'Complete garden wedding', category: null, full_event: { slug: 'wedding', name: 'Wedding' }, album: { id: 'a1', title: 'Ana and Ben' },
    missing: ['the Verified badge', 'an answer from every supplier you asked'], waiting_for: 1, inclusions: ['All'],
  })])
  vi.mocked(portfolio.getAlbums).mockResolvedValue([{ id: 'a1', title: 'Ana and Ben', description: null, event_type: null, location: null, event_month: null, category: null, service: null, cover: null, layout: 'gallery', visibility: 'visible', tags: [], sort_order: 0, items_count: 3 }])
  renderRoute('/supplier/test-supplier/services')
  expect(await screen.findByText('To show in Full packages it still needs the Verified badge and an answer from every supplier you asked.')).toBeInTheDocument()
  expect(screen.getByText(/Customers do not see it yet: 1 supplier has not answered/)).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Add package' }))
  expect(screen.queryByLabelText('Album of an event like this')).not.toBeInTheDocument()
  expect(screen.queryByText('Participating suppliers')).not.toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Package name'), 'Full wedding')
  await userEvent.click(screen.getByRole('radio', { name: /Whole-event package/ }))
  await userEvent.selectOptions(await screen.findByLabelText('Kind of event'), 'wedding')
  await userEvent.selectOptions(screen.getByLabelText('Album of an event like this'), 'a1')
  // Who takes part, and who still has to answer.
  const team = await screen.findByRole('region', { name: 'Participating suppliers' })
  expect(await within(team).findByText('Rosal Flowers')).toBeInTheDocument()
  expect(within(team).getByText('Pending')).toBeInTheDocument()
  expect(within(team).getByText(/Customers see the package after the pending supplier answers/)).toBeInTheDocument()
  expect(within(team).getByRole('button', { name: 'Add or manage suppliers' })).toBeInTheDocument()
  await userEvent.selectOptions(screen.getByLabelText('Pricing type'), 'on_request')
  // The preview shows only suppliers who accepted.
  await userEvent.click(screen.getByRole('button', { name: 'Preview as a customer' }))
  const preview = await screen.findByRole('dialog', { name: 'Preview' })
  expect(within(preview).getByText('Covers the whole event: Wedding')).toBeInTheDocument()
  expect(within(preview).getByText('Villa Band')).toBeInTheDocument()
  expect(within(preview).queryByText('Rosal Flowers')).not.toBeInTheDocument()
  await userEvent.click(within(preview).getByRole('button', { name: 'Back to the form' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save package' }))
  await waitFor(() => expect(supplierApi.createPackage).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ full_event: 'wedding', album: 'a1' })))
})
