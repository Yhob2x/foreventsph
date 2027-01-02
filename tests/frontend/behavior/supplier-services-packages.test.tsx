import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import { suggestionsFor } from '@/lib/supplier/package-templates'
import { createBusiness } from '../fixtures/business'
import { createPackageFixture } from '../fixtures/package'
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
    reorderOfferings: vi.fn(async () => undefined),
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
const LAUNCH_CATEGORIES = ['photography', 'videography', 'catering', 'venues', 'event-styling-florists', 'event-coordinators', 'hair-makeup', 'sounds-lights', 'hosts-entertainment', 'cakes-desserts', 'rentals', 'souvenirs', 'transportation']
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
  supplier.createPackage.mockResolvedValue(createPackageFixture({ name: 'Wedding package' }))
})

describe('supplier services and packages', () => {
  it('shows separate service and package catalogues with empty states', async () => {
    const { router } = renderRoute('/supplier/test-supplier/services')

    expect(await screen.findByRole('heading', { name: 'Services and packages' })).toBeInTheDocument()
    // Opens as a tab of the supplier's own profile, under the same header.
    expect(router.state.location.pathname).toBe('/supplier/test-supplier/services')
    expect(screen.getByRole('heading', { level: 1, name: 'Test Supplier' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Your profile' })).getByRole('link', { name: 'Services' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText(/No services yet/)).toBeInTheDocument()
    expect(screen.getByText(/No packages added yet/)).toBeInTheDocument()
  })

  it('switches the photo and service forms off, because the server refuses every change', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({ status: 'suspended' }))
    renderRoute('/supplier/test-supplier/services')
    expect(await screen.findByRole('button', { name: 'Add service' })).toBeDisabled()
  })

  it('moves a service, says its new place and keeps the focus on the button', async () => {
    const user = userEvent.setup()
    const [drone, album] = ['Drone', 'Album'].map((name) => ({ id: name, name, description: null, category: null, price_from: null, price_to: null, price_unit: null, specs: null, is_active: true }) as unknown as supplierApi.SupplierService)
    supplier.getServices.mockResolvedValueOnce([drone, album]).mockResolvedValue([album, drone])
    renderRoute('/supplier/test-supplier/services')
    const up = await screen.findByRole('button', { name: 'Move Album up' })
    expect(screen.getByRole('button', { name: 'Move Drone up' })).toHaveAttribute('aria-disabled', 'true')
    await user.click(up)
    expect(supplier.reorderOfferings).toHaveBeenCalledWith(businessId, 'services', ['Album', 'Drone'])
    expect(await screen.findByText('Album moved to place 1 of 2.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move Album up' })).toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByRole('button', { name: 'Move Album up' })).toHaveFocus()
  })

  it('copies a service as a new one and keeps the original', async () => {
    const user = userEvent.setup()
    supplier.getServices.mockResolvedValue([{ id: 's1', name: 'Drone', description: 'From above', category: { slug: 'photography', name: 'Photography' }, price_from: '5000.00', price_to: null, price_unit: 'per_event', specs: null, is_active: true } as unknown as supplierApi.SupplierService])
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Copy Drone' }))
    expect(screen.getByLabelText('Service name')).toHaveValue('Drone (copy)')
    await user.click(screen.getByRole('button', { name: 'Save service' }))
    await waitFor(() => expect(supplier.createService).toHaveBeenCalledWith(businessId, expect.objectContaining({ name: 'Drone (copy)', description: 'From above', price_from: '5000' })))
    expect(supplier.updateService).not.toHaveBeenCalled()
  })

  it('copies a package as a new one', async () => {
    const user = userEvent.setup()
    supplier.getPackages.mockResolvedValue([createPackageFixture({ name: 'Gold', price_type: 'fixed', price_from: '50000.00', inclusions: ['Coverage'] })])
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Copy Gold' }))
    expect(await screen.findByDisplayValue('Gold (copy)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save package' }))
    await waitFor(() => expect(supplier.createPackage).toHaveBeenCalledWith(businessId, expect.objectContaining({ name: 'Gold (copy)', price_from: '50000', inclusions: ['Coverage'] })))
    expect(supplier.updatePackage).not.toHaveBeenCalled()
  })

  it('creates a service with the assigned category and optional price', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add service' }))
    await user.type(screen.getByLabelText('Service name'), 'Wedding photography')
    await user.type(screen.getByLabelText('Starting price (₱, optional)'), '₱12,000.00')
    await user.selectOptions(screen.getByLabelText('Price is for (optional)'), 'per_event')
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
    expect(screen.getByRole('heading', { name: 'Menu and inclusions' })).toBeInTheDocument()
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
    await user.selectOptions(screen.getByLabelText('Service category'), 'venues')
    expect(screen.getByText(/Up to … guests/)).toBeInTheDocument()
  })

  it('keeps a saved guest number on a photography package and sends it unchanged', async () => {
    const user = userEvent.setup()
    const saved = createPackageFixture({ id: '01jpackage000000000000000003', name: 'Big day', max_guests: 120, inclusions: ['Coverage'] })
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
    await user.selectOptions(screen.getByLabelText('Price is for (optional)'), 'per_trip')
    expect(screen.getByRole('option', { name: 'Per set' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save service' }))
    await waitFor(() => expect(supplier.createService).toHaveBeenCalledWith(businessId, expect.objectContaining({ price_unit: 'per_trip' })))
  })

  it('creates a package with price on request and multiline inclusions', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    await user.type(screen.getByLabelText('Package name'), 'Wedding package')
    await user.selectOptions(screen.getByLabelText('Pricing type'), 'on_request')
    await user.click(screen.getByRole('button', { name: 'Add item' }))
    // Enter goes on to the next line; an empty line is not sent.
    await user.keyboard('Ceremony coverage{Enter}Edited digital photos{Enter}')
    expect(supplier.createPackage).not.toHaveBeenCalled()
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
      price_unit: null,
      min_guests: null,
      max_guests: null,
      inclusions: ['Ceremony coverage', 'Edited digital photos'],
      details: { price_basis: null, exclusions: [], extra_charges: null, duration: null, turnaround: null, areas: null, terms: null },
    }))
  })

  it('slides the price range, and leaves the exact amount in the other box', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Package name'), 'Wedding package')
    await user.selectOptions(screen.getByLabelText('Pricing type'), 'range')
    const starting = screen.getByRole('slider', { name: 'Starting price slider' })
    const upper = screen.getByRole('slider', { name: 'Highest price slider' })
    expect(starting).toHaveAttribute('aria-valuetext', 'Not set')

    await user.type(screen.getByLabelText('Highest price (₱)'), '12,345.50')
    starting.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByLabelText('Starting price (₱)')).toHaveValue('1,000')
    expect(starting).toHaveAttribute('aria-valuetext', '₱1,000')
    expect(screen.getByLabelText('Highest price (₱)')).toHaveValue('12,345.50')

    // A highest price below the starting price is said under the box and not sent.
    await user.clear(screen.getByLabelText('Highest price (₱)'))
    await user.type(screen.getByLabelText('Highest price (₱)'), '2')
    expect(screen.getByLabelText('Highest price (₱)')).toHaveAccessibleDescription('The highest price must not be lower than the starting price.')
    await user.click(screen.getByRole('button', { name: 'Save package' }))
    expect(supplier.createPackage).not.toHaveBeenCalled()

    // Above the slider's end the box still decides.
    await user.clear(screen.getByLabelText('Highest price (₱)'))
    await user.type(screen.getByLabelText('Highest price (₱)'), '750000')
    await user.tab()
    expect(screen.getByLabelText('Highest price (₱)')).toHaveValue('750,000')
    expect(upper).toHaveAttribute('aria-valuenow', upper.getAttribute('aria-valuemax'))
    await user.click(screen.getByRole('button', { name: 'Save package' }))
    await waitFor(() => expect(supplier.createPackage).toHaveBeenCalledWith(businessId, expect.objectContaining({ price_type: 'range', price_from: '1000', price_to: '750000' })))
  })

  const items = () => screen.queryAllByLabelText(/^Item \d+$/).map((input) => (input as HTMLInputElement).value)

  it('fills a new package from an example, and replaces own text only when asked', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')

    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    const name = screen.getByLabelText('Package name')
    await user.click(screen.getByRole('button', { name: 'Basic Coverage' }))
    expect(name).toHaveValue('Basic photo coverage')
    expect(items()).toEqual(['Photographer', 'Event coverage', 'Edited photos', 'Digital gallery'])
    expect(screen.getByLabelText('Price is for (optional)')).toHaveValue('per_event')
    expect(screen.getByLabelText('Price (₱)')).toHaveValue('')

    // Untouched text follows the next example; the edited name stays until Replace.
    await user.clear(name)
    await user.type(name, 'My own name')
    await user.click(screen.getByRole('button', { name: 'Full-Day Coverage' }))
    expect(name).toHaveValue('My own name')
    expect(items()).toContain('Ceremony coverage')
    expect(screen.getByText(/We kept your own name/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Replace with the example' }))
    expect(name).toHaveValue('Full-day photo coverage')

    await user.click(screen.getByRole('button', { name: 'Blank package' }))
    expect(name).toHaveValue('')
    expect(items()).toEqual([])
  })

  it('edits, reorders and removes inclusions, and takes a pasted list', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Add package' }))

    await user.click(screen.getByRole('button', { name: 'Photographer', pressed: false }))
    await user.type(screen.getByLabelText('Item 1'), ' for 6 hours')
    expect(screen.getByRole('button', { name: 'Photographer', pressed: false })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add item' }))
    await user.paste('- Album\n- Drone photos\n\n- USB copy')
    expect(items()).toEqual(['Photographer for 6 hours', 'Album', 'Drone photos', 'USB copy'])

    await user.click(screen.getByRole('button', { name: 'Move Drone photos up' }))
    expect(items()).toEqual(['Photographer for 6 hours', 'Drone photos', 'Album', 'USB copy'])
    expect(screen.getByRole('button', { name: 'Move Drone photos up' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Remove Album' }))
    expect(items()).toEqual(['Photographer for 6 hours', 'Drone photos', 'USB copy'])
  })

  it('says under each field what is missing, and drops the message once it is filled', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    await user.selectOptions(screen.getByLabelText('Service category'), '')
    await user.selectOptions(screen.getByLabelText('Pricing type'), 'range')
    await user.type(screen.getByLabelText('Starting price (₱)'), '12x')
    await user.click(screen.getByRole('button', { name: 'Save package' }))

    expect(screen.getByLabelText('Service category')).toHaveFocus()
    expect(screen.getByLabelText('Service category')).toHaveAccessibleDescription('Choose a category.')
    expect(screen.getByLabelText('Package name')).toHaveAccessibleDescription('Give the package a name.')
    expect(screen.getByLabelText('Highest price (₱)')).toHaveAccessibleDescription('Enter the highest price.')
    expect(screen.getByLabelText('Starting price (₱)')).toBeInvalid()

    await user.type(screen.getByLabelText('Package name'), 'Gold')
    expect(screen.queryByText('Give the package a name.')).not.toBeInTheDocument()
    expect(screen.getByText('Choose a category.')).toBeInTheDocument()
    expect(supplier.createPackage).not.toHaveBeenCalled()
  })

  it('sends the optional details and an own price basis, and previews exactly that', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    await user.type(screen.getByLabelText('Package name'), 'Studio session')
    await user.selectOptions(screen.getByLabelText('Pricing type'), 'fixed')
    await user.type(screen.getByLabelText('Price (₱)'), '3500')
    await user.selectOptions(screen.getByLabelText('Price is for (optional)'), 'custom')
    await user.type(screen.getByLabelText('Your own words'), 'for 3 hours')
    await user.click(screen.getByText('Additional details'))
    await user.click(screen.getByRole('button', { name: 'Overtime', pressed: false }))
    await user.type(screen.getByLabelText('Terms and conditions'), 'Down payment first')

    await user.click(screen.getByRole('button', { name: 'Preview as a customer' }))
    const preview = await screen.findByRole('dialog', { name: 'Preview' })
    expect(within(preview).getByText('₱3,500 for 3 hours')).toBeInTheDocument()
    expect(within(preview).getByText('Overtime')).toBeInTheDocument()
    expect(within(preview).getByText('Down payment first')).toBeInTheDocument()
    expect(supplier.createPackage).not.toHaveBeenCalled()
    await user.click(within(preview).getByRole('button', { name: 'Back to the form' }))

    await user.click(screen.getByRole('button', { name: 'Save package' }))
    await waitFor(() => expect(supplier.createPackage).toHaveBeenCalledWith(businessId, expect.objectContaining({
      price_from: '3500', price_unit: null, details: expect.objectContaining({ price_basis: 'for 3 hours', exclusions: ['Overtime'], terms: 'Down payment first' }),
    })))
  })

  it.each([...LAUNCH_CATEGORIES, 'a-category-added-later'])('works for %s', async (slug) => {
    supplier.getBusiness.mockResolvedValue(createBusiness({ categories: [{ slug, name: 'Category', is_primary: true, is_active: true, presentation: 'gallery' }] }))
    const { templates, inclusions = [], exclusions } = suggestionsFor(slug)
    expect(templates).toHaveLength(slug === 'a-category-added-later' ? 0 : 3)
    // The API takes lines of up to 120 characters.
    for (const line of [...inclusions, ...exclusions, ...templates.flatMap((one) => one.inclusions)]) expect(line.length).toBeLessThanOrEqual(120)

    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/services')
    await user.click(await screen.findByRole('button', { name: 'Add package' }))
    for (const template of templates) {
      await user.click(screen.getByRole('button', { name: template.label }))
      expect(screen.getByLabelText('Package name')).toHaveValue(template.name)
      expect(items()).toEqual(template.inclusions)
    }
    if (templates.length === 0) {
      expect(screen.queryByText('Start from an example (optional)')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Setup' })).toBeInTheDocument()
      await user.type(screen.getByLabelText('Package name'), 'Something new')
    }
    await user.selectOptions(screen.getByLabelText('Pricing type'), 'on_request')
    await user.click(screen.getByRole('button', { name: 'Save package' }))
    await waitFor(() => expect(supplier.createPackage).toHaveBeenCalledWith(businessId, expect.objectContaining({ category: slug, price_unit: null, price_from: null })))
  })

  it('asks for inclusions on a package that has none, and opens it for editing', async () => {
    const user = userEvent.setup()
    supplier.getPackages.mockResolvedValue([createPackageFixture({ price_type: 'fixed', price_from: '50000.00' })])
    renderRoute('/supplier/test-supplier/services')

    expect(await screen.findByText(/No inclusions yet/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Add what's included" }))
    expect(screen.getByLabelText('Package name')).toHaveValue('Gold')
    expect(screen.getByLabelText('Price (₱)')).toHaveValue('50,000')
  })
})

it('offers to describe a service that has no description', async () => {
  const user = userEvent.setup()
  supplier.getServices.mockResolvedValue([{ id: '01jservice0000000000000001', name: 'Drone video', is_active: true, category: null, description: null, price_from: null, price_to: null, price_unit: null, specs: {} } as unknown as supplierApi.SupplierService])
  renderRoute('/supplier/test-supplier/services')
  await user.click(await screen.findByRole('button', { name: 'Add a description to Drone video' }))
  expect(within(await screen.findByRole('dialog')).getByLabelText('Service name')).toHaveValue('Drone video')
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
