import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import { createBusiness } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return {
    ...actual,
    getBusiness: vi.fn(),
    getEntitlements: vi.fn(),
    getServices: vi.fn(),
    getPackages: vi.fn(),
    createService: vi.fn(),
    updateService: vi.fn(),
    deleteService: vi.fn(),
    createPackage: vi.fn(),
    updatePackage: vi.fn(),
    deletePackage: vi.fn(),
  }
})

vi.mock('@/lib/supplier/attributes-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/attributes-api')>()
  return { ...actual, getAttributes: vi.fn(async () => []) }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => [{ slug: 'wedding', name: 'Wedding' }]), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []), getAlbums: vi.fn(async () => []) }
})

const auth = vi.mocked(authApi)
const supplier = vi.mocked(supplierApi)
const businessId = '01jfake0000000000000000001'

it('keeps the form open while it is saving, so a late save cannot close the next form', async () => {
  const user = userEvent.setup()
  supplier.createService.mockReturnValue(new Promise(() => {}))
  renderRoute('/supplier/test-supplier/services')
  await user.click(await screen.findByRole('button', { name: 'Add service' }))
  await user.type(await screen.findByLabelText('Service name'), 'Drone')
  await user.click(screen.getByRole('button', { name: 'Save service' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled())
  await user.keyboard('{Escape}')
  expect(screen.getByLabelText('Service name')).toHaveValue('Drone')
})

it('forgets an old save error and asks before discarding a typed service', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  supplier.createService.mockRejectedValue(new ApiError({ message: 'Could not save.', status: 500, code: 'SERVER_ERROR' }))
  renderRoute('/supplier/test-supplier/services')
  await user.click(await screen.findByRole('button', { name: 'Add service' }))
  await user.type(await screen.findByLabelText('Service name'), 'Drone')
  await user.click(screen.getByRole('button', { name: 'Save service' }))
  expect(await screen.findByText('Could not save.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(confirm).toHaveBeenCalledOnce()
  await user.click(await screen.findByRole('button', { name: 'Add service' }))
  expect(screen.queryByText('Could not save.')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(confirm).toHaveBeenCalledOnce()
  confirm.mockRestore()
})

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(createMe())
  supplier.getBusiness.mockResolvedValue(createBusiness({
    categories: [{ slug: 'photography', name: 'Photography', is_primary: true, is_active: true, presentation: 'gallery' }],
  }))
  supplier.getServices.mockResolvedValue([])
  supplier.getPackages.mockResolvedValue([])
  supplier.createService.mockResolvedValue({
    id: '01jservice000000000000000001',
    name: 'Wedding photography',
    description: null,
    category: { slug: 'photography', name: 'Photography' },
    price_from: null,
    price_to: null,
    price_unit: null,
    specs: null,
    is_active: true,
    sort_order: 0,
    created_at: null,
    updated_at: null,
  })
  supplier.createPackage.mockResolvedValue({
    id: '01jpackage000000000000000001',
    name: 'Wedding package',
    description: null,
    category: { slug: 'photography', name: 'Photography' },
    service: null,
    full_event: null, album: null, missing: [],
    price_type: 'on_request',
    price_from: null,
    price_to: null,
    min_guests: null,
    max_guests: null,
    inclusions: [],
    specs: null,
    is_active: true,
    sort_order: 0,
    created_at: null,
    updated_at: null,
  })
})

describe('supplier services and packages', () => {
  it('shows separate service and package catalogues with empty states', async () => {
    const { router } = renderRoute('/supplier/test-supplier/services')

    expect(await screen.findByRole('heading', { name: 'Services and packages' })).toBeInTheDocument()
    // Opens as a tab of the supplier's own profile, under the same header.
    expect(router.state.location.pathname).toBe('/supplier/test-supplier/services')
    expect(screen.getByRole('heading', { level: 1, name: 'Test Supplier' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Services' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText(/No services yet/)).toBeInTheDocument()
    expect(screen.getByText(/No packages added yet/)).toBeInTheDocument()
  })

  it('switches the photo and service forms off, because the server refuses every change', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({ status: 'suspended' }))
    renderRoute('/supplier/test-supplier/services')
    expect(await screen.findByRole('button', { name: 'Add service' })).toBeDisabled()
  })

  it('creates a service with the assigned category and optional price', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add service' }))
    await user.type(screen.getByLabelText('Service name'), 'Wedding photography')
    await user.type(screen.getByLabelText('Starting price (₱, optional)'), '₱12,000.00')
    await user.selectOptions(screen.getByLabelText('Price unit (optional)'), 'per_event')
    await user.click(screen.getByRole('button', { name: 'Save service' }))

    await waitFor(() => expect(supplier.createService).toHaveBeenCalledWith(businessId, {
      category: 'photography',
      name: 'Wedding photography',
      description: null,
      price_from: '12000.00',
      price_to: null,
      price_unit: 'per_event',
    }))
  })

  it('asks a caterer for a menu and says where the guest number is shown', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({
      categories: [{ slug: 'catering', name: 'Catering', is_primary: true, is_active: true, presentation: 'menu' }],
    }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    expect(screen.getByLabelText('Menu and inclusions (one item per line)')).toBeInTheDocument()
    expect(screen.getByText(/Serves up to … guests/)).toBeInTheDocument()
  })

  it('asks for guest numbers only where packages are sized by guests', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    expect(screen.queryByLabelText('Minimum guests (optional)')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Maximum guests (optional)')).not.toBeInTheDocument()
  })

  it('shows guest numbers for event coordinators and venues', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({
      categories: [
        { slug: 'event-coordinators', name: 'Event Coordinators', is_primary: true, is_active: true, presentation: 'gallery' },
        { slug: 'venues', name: 'Venues', is_primary: false, is_active: true, presentation: 'venue' },
      ],
    }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    expect(screen.getByLabelText('Maximum guests (optional)')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Category (optional)'), 'venues')
    expect(screen.getByText(/Up to … guests/)).toBeInTheDocument()
  })

  it('keeps a saved guest number on a photography package and sends it unchanged', async () => {
    const user = userEvent.setup()
    const saved = {
      id: '01jpackage000000000000000003', name: 'Big day', description: null, category: { slug: 'photography', name: 'Photography' }, service: null,
      full_event: null, album: null, missing: [], price_type: 'on_request' as const, price_from: null, price_to: null, min_guests: null, max_guests: 120, inclusions: ['Coverage'], specs: null,
      is_active: true, sort_order: 0, created_at: null, updated_at: null,
    }
    supplier.getPackages.mockResolvedValue([saved])
    supplier.updatePackage.mockResolvedValue(saved)
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Edit Big day' }))
    expect(screen.getByLabelText('Maximum guests (optional)')).toHaveValue(120)
    await user.click(screen.getByRole('button', { name: 'Save package' }))
    await waitFor(() => expect(supplier.updatePackage).toHaveBeenCalledWith(businessId, saved.id, expect.objectContaining({ min_guests: null, max_guests: 120 })))
  })

  it('offers per set and per trip price units', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add service' }))
    await user.type(screen.getByLabelText('Service name'), 'Sound setup')
    await user.type(screen.getByLabelText('Starting price (₱, optional)'), '5000')
    await user.selectOptions(screen.getByLabelText('Price unit (optional)'), 'per_trip')
    expect(screen.getByRole('option', { name: 'Per set' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save service' }))
    await waitFor(() => expect(supplier.createService).toHaveBeenCalledWith(businessId, expect.objectContaining({ price_unit: 'per_trip' })))
  })

  it('creates a package with price on request and multiline inclusions', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    await user.type(screen.getByLabelText('Package name'), 'Wedding package')
    await user.selectOptions(screen.getByLabelText('Pricing method'), 'on_request')
    await user.type(screen.getByLabelText("What's included (one item per line)"), 'Ceremony coverage\nEdited digital photos')
    await user.click(screen.getByRole('button', { name: 'Save package' }))

    await waitFor(() => expect(supplier.createPackage).toHaveBeenCalledWith(businessId, {
      category: 'photography',
      service: null,
      full_event: null,
      album: null,
      name: 'Wedding package',
      description: null,
      price_type: 'on_request',
      price_from: null,
      price_to: null,
      min_guests: null,
      max_guests: null,
      inclusions: ['Ceremony coverage', 'Edited digital photos'],
    }))
  })

  it('slides the price range, and leaves the exact amount in the other box', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Package name'), 'Wedding package')
    await user.selectOptions(screen.getByLabelText('Pricing method'), 'range')
    const starting = screen.getByRole('slider', { name: 'Starting price slider' })
    const upper = screen.getByRole('slider', { name: 'Upper price slider' })
    expect(starting).toHaveAttribute('aria-valuetext', 'Not set')

    await user.type(screen.getByLabelText('Upper price (₱)'), '12,345.50')
    starting.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByLabelText('Starting price (₱)')).toHaveValue('1,000')
    expect(starting).toHaveAttribute('aria-valuetext', '₱1,000')
    expect(screen.getByLabelText('Upper price (₱)')).toHaveValue('12,345.50')

    // An upper price below the starting price is said under the box and not sent.
    await user.clear(screen.getByLabelText('Upper price (₱)'))
    await user.type(screen.getByLabelText('Upper price (₱)'), '2')
    expect(screen.getByLabelText('Upper price (₱)')).toHaveAccessibleDescription('The upper price must not be lower than the starting price.')
    await user.click(screen.getByRole('button', { name: 'Save package' }))
    expect(supplier.createPackage).not.toHaveBeenCalled()

    // Above the slider's end the box still decides.
    await user.clear(screen.getByLabelText('Upper price (₱)'))
    await user.type(screen.getByLabelText('Upper price (₱)'), '750000')
    await user.tab()
    expect(screen.getByLabelText('Upper price (₱)')).toHaveValue('750,000')
    expect(upper).toHaveAttribute('aria-valuenow', upper.getAttribute('aria-valuemax'))
    await user.click(screen.getByRole('button', { name: 'Save package' }))
    await waitFor(() => expect(supplier.createPackage).toHaveBeenCalledWith(businessId, expect.objectContaining({ price_type: 'range', price_from: '1000', price_to: '750000' })))
  })

  it('fills a new package from an example without replacing typed text or setting a price', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    await user.type(screen.getByLabelText('Package name'), 'My own name')
    await user.click(screen.getByRole('button', { name: 'Wedding photo coverage' }))
    // Another example replaces the first one, never the typed name.
    await user.click(screen.getByRole('button', { name: 'Party photo coverage' }))
    expect(screen.getByLabelText('Package name')).toHaveValue('My own name')
    expect(screen.getByLabelText('Description (optional)')).toHaveValue('Photo coverage of your birthday, debut or family celebration.')
    const inclusions = screen.getByLabelText("What's included (one item per line)")
    expect(inclusions).toHaveValue('Event coverage\nFamily and group photos\nEdited digital photos\nOnline gallery')
    expect(screen.getByLabelText('Price (₱)')).toHaveValue('')

    await user.click(screen.getByRole('button', { name: 'Online gallery', pressed: true }))
    await user.click(screen.getByRole('button', { name: 'Printed photos', pressed: false }))
    expect(inclusions).toHaveValue('Event coverage\nFamily and group photos\nEdited digital photos\nPrinted photos')

    await user.selectOptions(screen.getByLabelText('Does it cover a whole event?'), 'wedding')
    expect(screen.getByRole('button', { name: 'Full wedding package' })).toBeInTheDocument()
  })

  it('asks for inclusions on a package that has none, and opens it for editing', async () => {
    const user = userEvent.setup()
    supplier.getPackages.mockResolvedValue([{
      id: '01jpackage000000000000000002', name: 'Gold', description: null, category: { slug: 'photography', name: 'Photography' }, service: null,
      full_event: null, album: null, missing: [], price_type: 'fixed', price_from: '50000.00', price_to: null, min_guests: null, max_guests: null, inclusions: [], specs: null,
      is_active: true, sort_order: 0, created_at: null, updated_at: null,
    }])
    renderRoute('/supplier/test-supplier/services')

    expect(await screen.findByText(/No inclusions yet/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Add what's included" }))
    expect(screen.getByLabelText('Package name')).toHaveValue('Gold')
    expect(screen.getByLabelText('Price (₱)')).toHaveValue('50,000')
  })
})

it('deletes a service only after asking in a dialog', async () => {
  const user = userEvent.setup()
  supplier.getServices.mockResolvedValue([{ id: '01jservice0000000000000001', name: 'Drone video', is_active: true, category: null, description: null, price_from: null, price_to: null, price_unit: null, specs: {} } as unknown as supplierApi.SupplierService])
  supplier.deleteService.mockResolvedValue()
  renderRoute('/supplier/test-supplier/services')
  await user.click(await screen.findByRole('button', { name: 'Delete Drone video' }))
  const dialog = await screen.findByRole('dialog', { name: 'Delete “Drone video”?' })
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(supplier.deleteService).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Delete Drone video' }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
  await waitFor(() => expect(supplier.deleteService).toHaveBeenCalledWith(businessId, '01jservice0000000000000001'))
})

it('shows what was just saved when the same service is opened before the list reloads', async () => {
  const user = userEvent.setup()
  const service = { id: '01jservice0000000000000001', name: 'Drone video', is_active: true, category: { slug: 'photography', name: 'Photography' }, description: null, price_from: null, price_to: null, price_unit: null, specs: {} } as unknown as supplierApi.SupplierService
  supplier.getServices.mockResolvedValueOnce([service]).mockReturnValue(new Promise(() => {}))
  supplier.updateService.mockResolvedValue({ ...service, name: 'Drone film' })
  renderRoute('/supplier/test-supplier/services')
  await user.click(await screen.findByRole('button', { name: 'Edit Drone video' }))
  const name = await screen.findByLabelText('Service name')
  await user.clear(name)
  await user.type(name, 'Drone film')
  await user.click(screen.getByRole('button', { name: 'Save service' }))
  await waitFor(() => expect(screen.queryByLabelText('Service name')).not.toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Edit Drone film' }))
  expect(await screen.findByLabelText('Service name')).toHaveValue('Drone film')
})
