import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as taxonomyApi from '@/lib/taxonomy/api'
import type { AdminCategory, AdminLocation, TownReadiness } from '@/lib/taxonomy/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), login: vi.fn(), logout: vi.fn() }
})

vi.mock('@/lib/taxonomy/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/api')>()
  return {
    ...actual,
    listTaxonomy: vi.fn(),
    createTaxonomy: vi.fn(),
    updateTaxonomy: vi.fn(),
    deleteTaxonomy: vi.fn(),
    listAdminLocations: vi.fn(),
    updateAdminLocation: vi.fn(),
    getTownReadiness: vi.fn(),
  }
})

const auth = vi.mocked(authApi)
const tx = vi.mocked(taxonomyApi)
const admin = createMe({ name: 'Test Admin', email_verified: true, roles: ['admin'], suppliers: [] })

function category(overrides: Partial<AdminCategory> = {}): AdminCategory {
  return {
    slug: 'photography',
    name: 'Photography',
    description: null,
    icon_key: 'camera',
    presentation: 'gallery',
    is_active: true,
    sort_order: 0,
    supplier_count: 0,
    offline_if_hidden_count: 0,
    updated_at: null,
    ...overrides,
  }
}

function readiness(met = false): TownReadiness {
  const months = ['2026-09', '2026-10', '2026-11'].map((month) => ({ month, inquiries: met ? 120 : 4, response_rate: met ? 0.6 : null, met }))
  return {
    gate: { met, businesses: { value: met ? 31 : 2, needed: 30, met }, services: { value: 7, needed: 6, met: true }, months, inquiries_needed: 100, response_rate_needed: 0.5 },
    demand: [{ slug: 'himamaylan-city', name: 'City of Himamaylan', searches: 3 }],
  }
}

function location(overrides: Partial<AdminLocation> = {}): AdminLocation {
  return {
    slug: 'himamaylan-city',
    name: 'City of Himamaylan',
    type: 'city',
    psgc_code: '9900000002',
    psgc_release: null,
    parent: { slug: 'negros-occidental', name: 'Negros Occidental' },
    is_active: false,
    sort_order: 0,
    supplier_count: 0,
    offline_if_hidden_count: 0,
    updated_at: null,
    ...overrides,
  }
}

describe('admin access', () => {
  beforeEach(() => vi.clearAllMocks())

  // Guests and suppliers are sent to the admin sign-in page by the server (tests/Feature/PageRoutesTest.php).

  it('refuses a non-admin account at admin sign in and signs it out again', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue(null)
    auth.login.mockResolvedValue(createMe())
    auth.logout.mockResolvedValue()
    renderRoute('/admin/login')

    await user.type(screen.getByLabelText('Email address'), 'owner@example.test')
    await user.type(screen.getByLabelText('Password'), 'any-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('This account does not have admin access.')).toBeInTheDocument()
    expect(auth.logout).toHaveBeenCalled()
  })

  it('takes an admin to the page they asked for after signing in', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue(null)
    auth.login.mockResolvedValue(admin)
    tx.listAdminLocations.mockResolvedValue([])
    renderRoute(`/admin/login?redirect=${encodeURIComponent('/admin/taxonomy/locations')}`)

    await user.type(screen.getByLabelText('Email address'), 'admin@example.test')
    await user.type(screen.getByLabelText('Password'), 'any-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Locations' })).toBeInTheDocument()
  })
})

describe('admin categories', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.fetchMe.mockResolvedValue(admin)
  })

  it('lists categories with status words and hides delete for categories in use', async () => {
    tx.listTaxonomy.mockResolvedValue([
      category({ supplier_count: 3 }),
      category({ slug: 'catering', name: 'Catering', is_active: false }),
    ])
    renderRoute('/admin/taxonomy/categories')

    const photoRow = (await screen.findByRole('rowheader', { name: 'Photography' })).closest('tr')!
    expect(within(photoRow).getByText('Active')).toBeInTheDocument()
    expect(within(photoRow).queryByRole('button', { name: 'Delete Photography' })).not.toBeInTheDocument()

    const cateringRow = screen.getByRole('rowheader', { name: 'Catering' }).closest('tr')!
    expect(within(cateringRow).getByText('Inactive')).toBeInTheDocument()
    expect(within(cateringRow).getByRole('button', { name: 'Activate Catering' })).toBeInTheDocument()
    expect(within(cateringRow).getByRole('button', { name: 'Delete Catering' })).toBeInTheDocument()
  })

  it('asks before deactivating a category suppliers use, and not before one nobody uses', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValue([category({ supplier_count: 4, offline_if_hidden_count: 2 }), category({ slug: 'catering', name: 'Catering', supplier_count: 0 })])
    tx.updateTaxonomy.mockResolvedValue(category())
    renderRoute('/admin/taxonomy/categories')

    await user.click(await screen.findByRole('button', { name: 'Deactivate Photography' }))
    const confirm = await screen.findByRole('dialog')
    expect(within(confirm).getByText(/4 suppliers lose this category in search\. 2 go offline completely until they choose another\./)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(tx.updateTaxonomy).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Deactivate Photography' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Deactivate category' }))
    await waitFor(() => expect(tx.updateTaxonomy).toHaveBeenCalledWith('categories', 'photography', { is_active: false }))

    await user.click(screen.getByRole('button', { name: 'Deactivate Catering' }))
    await waitFor(() => expect(tx.updateTaxonomy).toHaveBeenCalledWith('categories', 'catering', { is_active: false }))
  })

  it('reloads the list after a refused delete and keeps the reason on screen', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValueOnce([category()]).mockResolvedValue([category({ supplier_count: 1 })])
    tx.deleteTaxonomy.mockRejectedValue(new ApiError({ message: '1 supplier uses this.', status: 409, code: 'TAXONOMY_IN_USE' }))
    renderRoute('/admin/taxonomy/categories')
    await user.click(await screen.findByRole('button', { name: 'Delete Photography' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete category' }))

    expect(await within(dialog).findByText('1 supplier uses this.')).toBeInTheDocument()
    await waitFor(() => expect(tx.listTaxonomy).toHaveBeenCalledTimes(2))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Photography' })).not.toBeInTheDocument())
  })

  it('adds a category and shows server validation on the field', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValue([category()])
    tx.createTaxonomy.mockRejectedValueOnce(
      new ApiError({
        message: 'The submitted data is invalid.',
        status: 422,
        code: 'VALIDATION_ERROR',
        details: { slug: ['This URL name is already used. Choose another one.'] },
      }),
    )
    renderRoute('/admin/taxonomy/categories')

    await user.click(await screen.findByRole('button', { name: 'Add category' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'photography')
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))
    expect(await within(dialog).findByText('“photography” is already in the list.')).toBeInTheDocument()
    expect(tx.createTaxonomy).not.toHaveBeenCalled()

    await user.clear(within(dialog).getByLabelText('Name'))
    await user.type(within(dialog).getByLabelText('Name'), 'Photo Booths')
    await user.type(within(dialog).getByLabelText('URL name (optional)'), 'photography')
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))

    expect(await within(dialog).findByText('This URL name is already used. Choose another one.')).toBeInTheDocument()
    expect(tx.createTaxonomy).toHaveBeenCalledWith('categories', {
      name: 'Photo Booths',
      slug: 'photography',
      sort_order: 0,
      description: null,
      icon_key: null,
      presentation: 'gallery',
    })
  })

  it('validates the URL name before sending', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValue([])
    renderRoute('/admin/taxonomy/categories')

    expect(await screen.findByText('No categories yet. Add the first one.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add category' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'Drones')
    await user.type(within(dialog).getByLabelText('URL name (optional)'), 'Bad Slug!')
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))

    expect(
      await within(dialog).findByText('Use lowercase letters, numbers and single hyphens only, for example event-styling.'),
    ).toBeInTheDocument()
    expect(tx.createTaxonomy).not.toHaveBeenCalled()
  })

  it('edits a category without offering to change its URL name', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValue([category()])
    tx.updateTaxonomy.mockResolvedValue(category({ name: 'Photo & Film' }))
    renderRoute('/admin/taxonomy/categories')

    await user.click(await screen.findByRole('button', { name: 'Edit Photography' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/photography — fixed/)).toBeInTheDocument()
    const name = within(dialog).getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Photo & Film')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(tx.updateTaxonomy).toHaveBeenCalledWith('categories', 'photography', {
        name: 'Photo & Film',
        sort_order: 0,
        description: null,
        icon_key: 'camera',
        presentation: 'gallery',
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('forgets a cancelled edit', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValue([category()])
    renderRoute('/admin/taxonomy/categories')
    await user.click(await screen.findByRole('button', { name: 'Edit Photography' }))
    await user.type(await screen.findByLabelText('Name'), ' draft')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Edit Photography' }))
    expect(await screen.findByLabelText('Name')).toHaveValue('Photography')
  })

  it('deactivates and deletes after confirmation', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValue([category()])
    tx.updateTaxonomy.mockResolvedValue(category({ is_active: false }))
    tx.deleteTaxonomy.mockResolvedValue()
    renderRoute('/admin/taxonomy/categories')

    await user.click(await screen.findByRole('button', { name: 'Deactivate Photography' }))
    await waitFor(() => expect(tx.updateTaxonomy).toHaveBeenCalledWith('categories', 'photography', { is_active: false }))

    await user.click(screen.getByRole('button', { name: 'Delete Photography' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/This cannot be undone/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Delete category' }))

    await waitFor(() => expect(tx.deleteTaxonomy).toHaveBeenCalledWith('categories', 'photography'))
  })
})

describe('admin event types and locations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    tx.getTownReadiness.mockResolvedValue(readiness())
    auth.fetchMe.mockResolvedValue(admin)
  })

  it('event type form has no description or icon fields', async () => {
    const user = userEvent.setup()
    tx.listTaxonomy.mockResolvedValue([])
    renderRoute('/admin/taxonomy/event-types')

    await user.click(await screen.findByRole('button', { name: 'Add event type' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByLabelText('Description (optional)')).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Icon name (optional)')).not.toBeInTheDocument()
    expect(tx.listTaxonomy).toHaveBeenCalledWith('event-types')
  })

  it('activates a location and keeps filters in the URL', async () => {
    const user = userEvent.setup()
    tx.listAdminLocations.mockResolvedValue([location()])
    tx.updateAdminLocation.mockResolvedValue(location({ is_active: true }))
    renderRoute('/admin/taxonomy/locations?active=0')

    expect(await screen.findByRole('heading', { name: 'Not ready for another town yet' })).toBeInTheDocument()
    expect(screen.getByText('2 of 30 public businesses serve Kabankalan today')).toHaveTextContent('Not reached: 2 of 30')
    expect(screen.getByText('3 searches')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Activate City of Himamaylan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Open City of Himamaylan?' })
    const open = within(dialog).getByRole('button', { name: 'Open City of Himamaylan' })
    await user.type(within(dialog).getByLabelText('Why now?'), 'The owner chose it')
    await user.click(within(dialog).getByRole('checkbox', { name: /costs are covered/ }))
    expect(open).toBeDisabled()
    await user.click(within(dialog).getByRole('checkbox', { name: /not reached yet/ }))
    await user.click(open)
    await waitFor(() => expect(tx.updateAdminLocation).toHaveBeenCalledWith('himamaylan-city', { is_active: true, reason: 'The owner chose it', costs_confirmed: true, gate_confirmed: true }))
    expect(tx.listAdminLocations).toHaveBeenCalledWith({ type: undefined, active: '0', q: undefined })
    expect(screen.getByLabelText('Status')).toHaveValue('0')
  })

  it('asks no second confirmation once the figures are reached, and none at all for the first town', async () => {
    const user = userEvent.setup()
    tx.getTownReadiness.mockResolvedValue(readiness(true))
    tx.listAdminLocations.mockResolvedValue([location(), location({ slug: 'kabankalan-city', name: 'City of Kabankalan' })])
    tx.updateAdminLocation.mockResolvedValue(location({ is_active: true }))
    renderRoute('/admin/taxonomy/locations')
    expect(await screen.findByRole('heading', { name: 'The figures for another town are reached' })).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Activate City of Himamaylan' }))
    expect(within(await screen.findByRole('dialog')).getAllByRole('checkbox')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: 'Activate City of Kabankalan' }))
    await waitFor(() => expect(tx.updateAdminLocation).toHaveBeenCalledWith('kabankalan-city', { is_active: true }))
  })

  it('says how many suppliers go offline when a place is hidden', async () => {
    const user = userEvent.setup()
    tx.listAdminLocations.mockResolvedValue([location({ is_active: true, supplier_count: 3, offline_if_hidden_count: 1 })])
    renderRoute('/admin/taxonomy/locations')
    await user.click(await screen.findByRole('button', { name: 'Deactivate City of Himamaylan' }))
    expect(within(await screen.findByRole('dialog')).getByText(/3 suppliers lose it as a service area in search\. 1 goes offline completely until they choose another\./)).toBeInTheDocument()
  })

  it('lists active places first and shows the first 20 until asked for all', async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: 25 }, (_, n) => location({ slug: `place-${n}`, name: `Place ${n}`, is_active: n === 24 }))
    tx.listAdminLocations.mockResolvedValue(many)
    renderRoute('/admin/taxonomy/locations')

    expect(await screen.findByText('25 places, 1 active')).toBeInTheDocument()
    const rows = screen.getAllByRole('rowheader')
    expect(rows).toHaveLength(20)
    expect(rows[0]).toHaveTextContent('Place 24')
    await user.click(screen.getByRole('button', { name: 'Show all 25 places' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(25)
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument()
  })

  it('explains how to load places when none are imported', async () => {
    tx.listAdminLocations.mockResolvedValue([])
    renderRoute('/admin/taxonomy/locations')

    expect(await screen.findByText(/Import the official PSGC list/)).toBeInTheDocument()
  })
})
