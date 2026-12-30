import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { SpecFields } from '@/components/supplier/attributes-section'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import * as supplierApi from '@/lib/supplier/api'
import * as attributesApi from '@/lib/supplier/attributes-api'
import * as portfolioApi from '@/lib/supplier/portfolio-api'
import { specsFor } from '@/lib/supplier/attribute-fields'
import { createBusiness } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn() }
})
vi.mock('@/lib/public/appreciations', () => ({ rememberAppreciation: vi.fn(), takePendingAppreciation: vi.fn(() => null), setAppreciated: vi.fn(async () => {}), recordView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/supplier-activity', () => ({ recordProfileView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/favorites', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/favorites')>()
  return { ...actual, listFavorites: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(), getEntitlements: vi.fn(), getServices: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/attributes-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/attributes-api')>()
  return { ...actual, getAttributes: vi.fn() }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []), getAlbums: vi.fn(async () => []), createAlbum: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []), listEventTypes: vi.fn(async () => []) }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const disc = vi.mocked(discovery)
/** Packages and services open in a dialog from the side column's Pricing box (owner 2026-12-24). */
async function openOffers(name: string) {
  const pricing = await screen.findByRole('list', { name: 'Pricing' })
  await userEvent.click(within(pricing).getAllByRole('button')[0])
  return screen.findByRole('dialog', { name })
}

const supplier = (over: Record<string, unknown> = {}) => discovery.supplierSchema.parse({
  slug: 'negros-rentals', name: 'Negros Rentals', categories: [{ slug: 'rentals', name: 'Rentals & Equipment' }], contact: {}, ...over,
})
const img = (id: string, alt: string) => ({ id, image_url: `https://example.test/${id}.webp`, alt_text: alt, album: { id: 'album1', title: 'Makeover' } })

describe('Offer presentations (WP-2.13)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  })

  it('says a profile is missing only on 404, and offers a retry for any other failure', async () => {
    const user = userEvent.setup()
    disc.getSupplier.mockRejectedValueOnce(new ApiError({ message: 'Cannot reach the foreventsPh server.', status: null, code: 'NETWORK_ERROR' }))
      .mockRejectedValueOnce(new ApiError({ message: 'Not found', status: 404, code: 'NOT_FOUND' }))
    renderRoute('/suppliers/negros-rentals')
    expect(await screen.findByRole('heading', { name: 'This page could not load' })).toBeInTheDocument()
    expect(screen.queryByText('Supplier not found')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Supplier not found' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('shows the guest range of a package only when the supplier gave one', async () => {
    disc.getSupplier.mockResolvedValue(supplier({
      presentation: 'menu',
      packages: [
        { name: 'Buffet A', min_guests: 50, max_guests: 1200 }, { name: 'Buffet B', max_guests: 80 },
        { name: 'Buffet C', min_guests: 30 }, { name: 'Buffet D' },
      ],
    }))
    renderRoute('/suppliers/negros-rentals')
    await openOffers('Menus & packages')
    expect(await screen.findByText('For 50 to 1,200 guests')).toBeInTheDocument()
    expect(screen.getByText('For up to 80 guests')).toBeInTheDocument()
    expect(screen.getByText('For at least 30 guests')).toBeInTheDocument()
    expect(screen.getAllByText(/^For .* guests$/)).toHaveLength(3)
  })

  it('catalog: a grid of service cards with album cover, unit price and specs', async () => {
    disc.getSupplier.mockResolvedValue(supplier({
      presentation: 'catalog',
      services: [
        { name: 'Tiffany chairs', price_from: '25', price_unit: 'per_item', cover: { url: 'https://example.test/chairs.webp', srcset: null },
          specs: [{ label: 'Quantity available', value: '1,200', unit: 'pcs' }, { label: 'Size or dimensions', value: '40 x 40 cm', unit: null }] },
        { name: 'Tents', price_from: null, cover: null, specs: [] },
      ],
    }))
    renderRoute('/suppliers/negros-rentals')

    await openOffers('Catalog')
    const grid = screen.getByRole('list', { name: 'Catalog' })
    const [chairs, tents] = within(grid).getAllByRole('listitem')
    expect(chairs).toHaveTextContent('Tiffany chairs')
    expect(chairs).toHaveTextContent('From ₱25 per item')
    expect(chairs).toHaveTextContent('Quantity available:1,200 pcs')
    expect(chairs).toHaveTextContent('Size or dimensions:40 x 40 cm')
    expect(chairs.querySelector('img')).toHaveAttribute('src', 'https://example.test/chairs.webp')
    expect(tents.querySelector('img')).toBeNull()
    expect(screen.queryByText(/has not listed packages or prices yet/)).not.toBeInTheDocument()
  })

  it('menu: packages first, inclusions as the menu list, per head only when stated', async () => {
    disc.getSupplier.mockResolvedValue(supplier({
      presentation: 'menu', categories: [{ slug: 'catering', name: 'Catering' }],
      packages: [
        { name: 'Fiesta buffet', price_type: 'starting_at', price_from: '450', price_unit: 'per_head', inclusions: ['Lechon', 'Pancit'], specs: [{ label: 'Number of courses', value: '5', unit: null }] },
        { name: 'Party trays', price_type: 'fixed', price_from: '3500', price_unit: null, inclusions: ['Lumpia'] },
      ],
      services: [{ name: 'Waiters', price_from: null }],
    }))
    renderRoute('/suppliers/negros-rentals')

    const dialog = await openOffers('Menus & packages')
    const menu = within(dialog).getByRole('list', { name: 'Fiesta buffet menu' })
    expect(within(menu).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Lechon', 'Pancit'])
    expect(within(dialog).getByText('From ₱450 per head')).toBeInTheDocument()
    expect(within(dialog).getByText('₱3,500')).toBeInTheDocument()
    expect(within(dialog).getByText('Number of courses:')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Catalog' })).not.toBeInTheDocument()
    const headings = within(dialog).getAllByRole('heading').map((h) => h.textContent)
    expect(headings.indexOf('Fiesta buffet')).toBeLessThan(headings.indexOf('Services'))
  })

  it('album cards show tags; a pairs album opens Before and After side by side, a trailing item alone', async () => {
    const user = userEvent.setup()
    disc.getSupplier.mockResolvedValue(supplier({
      presentation: 'gallery', categories: [{ slug: 'hair-makeup', name: 'Hair & Makeup' }],
      portfolio: [img('p1', 'Bare face'), img('p2', 'Bridal glam'), img('p3', 'Final look')],
      albums: [{ id: 'album1', title: 'Makeover', description: null, event_type: null, location: null, event_month: null, category: null,
        cover: { url: 'https://example.test/p1.webp', srcset: null }, items: ['p1', 'p2', 'p3'], count: 3, layout: 'pairs', tags: ['Glam', 'Bridal'] }],
    }))
    renderRoute('/suppliers/negros-rentals')

    const card = await screen.findByRole('button', { name: /Makeover/ })
    expect(within(card).getByLabelText('Tags')).toHaveTextContent('GlamBridal')
    expect(card).toHaveTextContent('Before & after')
    await user.click(card)

    const viewer = await screen.findByRole('dialog', { name: /Makeover/ })
    const figures = within(viewer).getAllByRole('figure')
    expect(figures.map((f) => f.textContent)).toEqual(['Before', 'After'])
    expect(within(figures[0]).getByRole('img')).toHaveAttribute('alt', 'Bare face')
    expect(within(figures[1]).getByRole('img')).toHaveAttribute('alt', 'Bridal glam')

    await user.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    expect(within(viewer).queryAllByRole('figure')).toHaveLength(0)
    expect(within(viewer).getByRole('img', { name: 'Final look' })).toBeInTheDocument()
    await user.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    expect(within(viewer).getAllByRole('figure')).toHaveLength(2)
  })
})

describe('Supplier editors (WP-2.13)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('spec fields render per type and keep only defined, non-empty keys', async () => {
    const definitions: attributesApi.AttributeDefinition[] = [
      { key: 'quantity', label: 'Quantity available', value_type: 'integer', unit: 'pcs', options: [] },
      { key: 'size', label: 'Size or dimensions', value_type: 'text', unit: null, options: [] },
    ]
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<SpecFields idPrefix="spec" definitions={definitions} value={{}} onChange={onChange} />)

    expect(screen.getByRole('group', { name: 'Details' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Size or dimensions'), 'x')
    expect(onChange).toHaveBeenLastCalledWith({ size: 'x' })
    expect(screen.getByLabelText('Size or dimensions')).toHaveAttribute('maxLength', '120')
    await user.type(screen.getByLabelText('Quantity available'), '7')
    expect(onChange).toHaveBeenLastCalledWith({ quantity: 7 })
    expect(screen.getByText('pcs')).toBeInTheDocument()

    expect(specsFor(definitions, { quantity: 5, size: '', stale: 'x' })).toEqual({ quantity: 5 })
    const { container } = render(<SpecFields idPrefix="none" definitions={[]} value={{}} onChange={onChange} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('album dialog: tag chips for the album category and a Before & after layout', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
    vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness({
      categories: [{ slug: 'event-styling-florists', name: 'Event Styling', is_primary: true, is_active: true, presentation: 'gallery' }],
    }))
    vi.mocked(attributesApi.getAttributes).mockResolvedValue([{
      slug: 'event-styling-florists', name: 'Event Styling', presentation: 'gallery', is_primary: true, attributes: [],
      album_attributes: [{ key: 'theme', label: 'Theme', value_type: 'multi', unit: null, options: [{ key: 'rustic', label: 'Rustic' }, { key: 'boho', label: 'Boho' }] }],
      service_attributes: [], package_attributes: [],
    }])
    vi.mocked(portfolioApi.createAlbum).mockResolvedValue({
      id: '01jalbum0000000000000000001', title: 'Garden set-up', description: null, event_type: null, location: null, event_month: null,
      category: null, service: null, cover: null, layout: 'pairs', tags: ['theme:boho'], visibility: 'visible', sort_order: 0, items_count: 0,
    })
    renderRoute('/supplier/test-supplier/photos')

    await user.click(await screen.findByRole('button', { name: 'New album' }))
    const dialog = await screen.findByRole('dialog', { name: 'New album' })
    await user.type(within(dialog).getByLabelText('Title'), 'Garden set-up')
    const theme = await within(dialog).findByRole('group', { name: 'Theme' })
    await user.click(within(theme).getByRole('button', { name: 'Rustic' }))
    await user.click(within(theme).getByRole('button', { name: 'Boho' }))
    await user.click(within(theme).getByRole('button', { name: 'Rustic' }))
    expect(within(theme).getByRole('button', { name: 'Boho' })).toHaveAttribute('aria-pressed', 'true')
    await user.selectOptions(within(dialog).getByLabelText('Layout'), 'pairs')
    expect(within(dialog).getByText(/the 1st is “Before”/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save album' }))

    await waitFor(() => expect(portfolioApi.createAlbum).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      title: 'Garden set-up', layout: 'pairs', tags: ['theme:boho'],
    })))
  })
})
