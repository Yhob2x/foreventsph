import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn(), listCategorySuppliers: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})

const supplier = discovery.supplierSchema.parse({
  slug: 'bloom-studio',
  name: 'Bloom Studio',
  years_in_business: 7,
  event_types: [{ slug: 'wedding', name: 'Weddings' }, { slug: 'debut', name: 'Debuts' }],
  portfolio: [{
    id: '01jfake0000000000000000099', caption: 'Garden', alt_text: 'Garden', image_url: 'https://example.test/a-large.webp',
    srcset: 'https://example.test/a-thumb.webp 400w, https://example.test/a-card.webp 800w, https://example.test/a-large.webp 1600w',
    width: 1600, height: 1200,
  }],
  contact: {},
}) as PublicSupplier

describe('public supplier profile trust signals and Share (WP-2.3a)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(supplier)
    vi.mocked(discovery.listCategorySuppliers).mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 12, total: 0 } })
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share')
  })

  it('shows years in business and event types', async () => {
    renderRoute('/suppliers/bloom-studio')
    // Beside the name, and again among the reasons to choose them.
    expect(await screen.findAllByText('7 years in business')).toHaveLength(2)
    expect(screen.getByText('Weddings, Debuts')).toBeInTheDocument()
    // Not verified: the page never says foreventsPh checked it.
    expect(screen.queryByText('Checked by foreventsPh')).not.toBeInTheDocument()
  })

  it('work tiles carry a srcset and sizes', async () => {
    renderRoute('/suppliers/bloom-studio')
    const img = await screen.findByRole('img', { name: 'Garden' })
    expect(img.getAttribute('srcset')).toContain('a-thumb.webp 400w')
    expect(img).toHaveAttribute('sizes')
  })

  it('Share sends the preview page through the Web Share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith({ title: 'Bloom Studio on foreventsPh', url: `${window.location.origin}/share/suppliers/bloom-studio` })
  })

  it('Share copies the link when Web Share is missing, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Share' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/suppliers/bloom-studio`))
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
  })

  it('Share on Facebook opens Facebook with the preview page', async () => {
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByRole('link', { name: 'Share on Facebook' })).toHaveAttribute(
      'href', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${window.location.origin}/share/suppliers/bloom-studio`)}`,
    )
  })
})

describe('public supplier profile on one page', () => {
  const place = (slug: string) => ({ slug, name: slug })
  const other = (slug: string, town: string) => discovery.supplierSchema.parse({ slug, name: slug, base_location: place(town) })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.listCategorySuppliers).mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 12, total: 0 } })
  })

  it('asking about a package opens the inquiry form with that package chosen', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
      ...supplier, packages: [{ name: 'Full day', inclusions: ['Album'] }, { name: 'Half day', inclusions: [] }], contact: { messenger_url: 'https://m.me/bloom' },
    }))
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Ask about this package: Half day' }))
    expect(await screen.findByLabelText('Service or package (optional)')).toHaveValue('Half day')
  })

  it('without Messenger there is no message button, only the contact details given', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({ ...supplier, packages: [{ name: 'Full day', inclusions: [] }], contact: { phone: '0917 123 4567' } }))
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByRole('link', { name: '0917 123 4567' })).toHaveAttribute('href', 'tel:09171234567')
    expect(screen.queryByRole('button', { name: /Message|Ask about/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See contact details' })).toBeInTheDocument()
  })

  it('names the lowest service price when no package has one', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({ ...supplier, services: [
      { name: 'Bridal makeup', price_from: '6000', price_unit: 'per_event' }, { name: 'Hair only', price_from: '900', price_unit: 'per_head' }, { name: 'Trial', price_from: null },
    ] }))
    renderRoute('/suppliers/bloom-studio')
    expect((await screen.findByText('₱900 per head')).parentElement).toHaveTextContent('Services from ₱900 per head')
  })

  it('a long portfolio starts with 12 items, and a link to a later photo shows them all', async () => {
    const portfolio = Array.from({ length: 14 }, (_, i) => ({ id: `p${i}`, alt_text: `Photo ${i}`, image_url: `https://example.test/${i}.webp` }))
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({ ...supplier, portfolio }))
    const { unmount } = renderRoute('/suppliers/bloom-studio')
    const more = await screen.findByRole('button', { name: 'Show all 14 photos and videos' })
    expect(screen.queryByRole('img', { name: 'Photo 12' })).not.toBeInTheDocument()
    await userEvent.click(more)
    expect(screen.getByRole('img', { name: 'Photo 13' })).toBeInTheDocument()
    unmount()
    renderRoute('/suppliers/bloom-studio#photo-p13')
    expect(await screen.findByRole('img', { name: 'Photo 13' })).toBeInTheDocument()
  })

  it('suggests other suppliers of the category, same town first, never the supplier itself', () => {
    const self = other('self', 'kabankalan')
    const list = [other('far', 'bacolod'), self, other('near', 'kabankalan'), other('b', 'bacolod'), other('c', 'bacolod'), other('d', 'bacolod')]
    expect(discovery.similarSuppliers(self, list).map((s) => s.slug)).toEqual(['near', 'far', 'b', 'c'])
  })
})
