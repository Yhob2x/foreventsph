import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FilterSidebar, type SidebarValues } from '@/components/public/filter-sidebar'
import { SupplierCard } from '@/components/public/supplier-card'
import { AttributesSection } from '@/components/supplier/attributes-section'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import * as attributesApi from '@/lib/supplier/attributes-api'
import type { CategoryDetails } from '@/lib/supplier/attributes-api'
import { createBusiness } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn(), getCategory: vi.fn() }
})
vi.mock('@/lib/supplier/attributes-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/attributes-api')>()
  return { ...actual, getAttributes: vi.fn(), replaceAttributes: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []), listEventTypes: vi.fn(async () => []) }
})
vi.mock('@/lib/public/feed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/feed')>()
  return { ...actual, getFeed: vi.fn(async () => ({ data: [], meta: { next_cursor: null, per_page: 12 } })) }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const disc = vi.mocked(discovery)
const attrs = vi.mocked(attributesApi)

const withClient = (ui: ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>,
)

const supplier = (over: Record<string, unknown> = {}) => discovery.supplierSchema.parse({
  slug: 'lechon-house', name: 'Lechon House',
  categories: [{ slug: 'catering', name: 'Catering' }],
  packages: [{ name: 'Fiesta buffet', price_type: 'on_request', inclusions: ['Lechon', 'Pancit'] }],
  contact: { messenger_url: 'https://m.me/lechon' },
  ...over,
})

const category = (over: Record<string, unknown> = {}) => discovery.categorySchemaPublic.parse({
  slug: 'catering', name: 'Catering', description: null, icon_key: 'utensils', published_supplier_count: 3,
  presentation: 'menu', guest_filter: true,
  filters: [
    { key: 'cuisine', label: 'Cuisine', value_type: 'multi', options: [{ key: 'filipino', label: 'Filipino' }, { key: 'chinese', label: 'Chinese' }] },
    { key: 'halal', label: 'Halal', value_type: 'boolean', options: [] },
  ],
  ...over,
})

const empty: SidebarValues = { category: '', location: '', event: '', date: '', min_price: '', max_price: '', verified: '', packages: '', guests: '', attr: '' }

describe('Details editor (WP-2.12)', () => {
  const details: CategoryDetails[] = [{
    slug: 'event-coordinators', name: 'Event Coordinators', presentation: 'gallery', is_primary: true,
    attributes: [
      { key: 'specialty', label: 'Scope', value_type: 'multi', unit: null, options: [{ key: 'full-planning', label: 'Full planning' }, { key: 'on-the-day', label: 'On-the-day coordination' }], value: ['on-the-day'] },
      { key: 'team-size', label: 'Team size', value_type: 'integer', unit: 'people', options: [], value: null },
      { key: 'travels', label: 'Travels outside Negros', value_type: 'boolean', unit: null, options: [], value: null },
    ],
    album_attributes: [], service_attributes: [], package_attributes: [],
  }, { slug: 'photography', name: 'Photography', presentation: 'gallery', is_primary: false, attributes: [], album_attributes: [], service_attributes: [], package_attributes: [] }]

  beforeEach(() => {
    vi.clearAllMocks()
    attrs.getAttributes.mockResolvedValue(details)
    attrs.replaceAttributes.mockResolvedValue(details)
  })

  it('renders each detail by its type and saves one category', async () => {
    const user = userEvent.setup()
    withClient(<AttributesSection business={createBusiness()} />)

    const section = await screen.findByRole('region', { name: 'Details for Event Coordinators' })
    expect(screen.queryByRole('region', { name: 'Details for Photography' })).not.toBeInTheDocument()
    expect(within(section).getByText(/as stated by you/)).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'On-the-day coordination' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(section).getByRole('button', { name: 'Full planning' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(section).getByText('people')).toBeInTheDocument()
    const toggle = within(section).getByRole('switch', { name: 'Travels outside Negros' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveClass('h-11')

    await user.click(within(section).getByRole('button', { name: 'Full planning' }))
    await user.type(within(section).getByLabelText('Team size'), '6')
    await user.click(toggle)
    await user.click(within(section).getByRole('button', { name: 'Save Event Coordinators details' }))

    await waitFor(() => expect(attrs.replaceAttributes).toHaveBeenCalledWith(expect.any(String), 'event-coordinators', {
      specialty: ['on-the-day', 'full-planning'], 'team-size': 6, travels: true,
    }))
  })

  it('prompts a venue to show its address, without forcing it', async () => {
    attrs.getAttributes.mockResolvedValue([{ slug: 'venues', name: 'Venues', presentation: 'venue', is_primary: true, attributes: details[0].attributes.slice(0, 1), album_attributes: [], service_attributes: [], package_attributes: [] }])
    withClient(<AttributesSection business={createBusiness({ show_address: false })} />)
    expect(await screen.findByText(/Consider turning on “Show address”/)).toBeInTheDocument()
  })
})

describe('Filter panel details (WP-2.12)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows no guests or details without exactly one category', async () => {
    withClient(<FilterSidebar values={empty} onChange={() => {}} onClose={() => {}} />)
    await screen.findByRole('combobox', { name: 'Category' })
    expect(screen.queryByText('Guests')).not.toBeInTheDocument()
    expect(screen.queryByText(/details$/)).not.toBeInTheDocument()
    expect(disc.getCategory).not.toHaveBeenCalled()
  })

  it('shows guests and the category details for one menu category, and builds attr', async () => {
    disc.getCategory.mockResolvedValue(category())
    const onChange = vi.fn()
    const user = userEvent.setup()
    withClient(<FilterSidebar values={{ ...empty, category: 'catering', attr: 'cuisine:filipino' }} onChange={onChange} onClose={() => {}} />)

    expect(await screen.findByText('Catering details')).toBeInTheDocument()
    expect(screen.getByText('Guests')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Filipino' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Chinese' }))
    expect(onChange).toHaveBeenLastCalledWith({ attr: 'cuisine:filipino,cuisine:chinese' })
    await user.click(screen.getByRole('checkbox', { name: 'Halal' }))
    expect(onChange).toHaveBeenLastCalledWith({ attr: 'cuisine:filipino,halal:yes' })

    await user.type(screen.getByLabelText('Number of guests'), '150{Enter}')
    expect(onChange).toHaveBeenLastCalledWith({ guests: '150' })
  })

  it('sends an event date when the field is left, and refuses a past one', async () => {
    const onChange = vi.fn()
    withClient(<FilterSidebar values={empty} onChange={onChange} onClose={() => {}} />)
    const field = await screen.findByLabelText('Event date')
    const date = `${new Date().getFullYear() + 1}-06-12`
    fireEvent.change(field, { target: { value: '2020-01-01' } })
    fireEvent.blur(field)
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: date } })
    fireEvent.blur(field)
    expect(onChange).toHaveBeenCalledWith({ date })
  })

  it('hides guests for a gallery category', async () => {
    disc.getCategory.mockResolvedValue(category({ slug: 'photography', name: 'Photography', presentation: 'gallery', guest_filter: false }))
    withClient(<FilterSidebar values={{ ...empty, category: 'photography' }} onChange={() => {}} onClose={() => {}} />)
    expect(await screen.findByText('Photography details')).toBeInTheDocument()
    expect(screen.queryByText('Guests')).not.toBeInTheDocument()
  })
})

describe('Presentation (WP-2.12)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi).fetchMe.mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  })

  it('a menu supplier names its offer "Menus & packages" with highlights as stated', async () => {
    disc.getSupplier.mockResolvedValue(supplier({ presentation: 'menu', highlights: ['Serves up to 300 guests', 'Filipino'] }))
    renderRoute('/suppliers/lechon-house')
    expect(await screen.findByRole('heading', { name: 'Menus & packages' })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Pricing' })).getByText('Fiesta buffet')).toBeInTheDocument()
    const highlights = screen.getByRole('list', { name: 'Highlights' })
    expect(within(highlights).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Serves up to 300 guests', 'Filipino'])
    expect(screen.getByText('As stated by the supplier.')).toBeInTheDocument()
  })

  it('a gallery supplier opens on Work, with packages in the side column and no Services tab', async () => {
    disc.getSupplier.mockResolvedValue(supplier({ presentation: 'gallery', categories: [{ slug: 'photography', name: 'Photography' }] }))
    renderRoute('/suppliers/lechon-house')
    expect(await screen.findByRole('tab', { name: 'Work' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: 'Services' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Packages' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Highlights' })).not.toBeInTheDocument()
  })

  it('a supplier card shows the main category and only one highlight', () => {
    withClient(<SupplierCard supplier={supplier({ highlights: ['Serves up to 300 guests', 'Filipino'] })} />)
    const card = screen.getByRole('article')
    expect(card).toHaveTextContent('Catering · Serves up to 300 guests')
    expect(card).not.toHaveTextContent('Filipino')
  })
})
