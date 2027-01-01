import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import * as favorites from '@/lib/public/favorites'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn(), getSupplierPreview: vi.fn() }
})
vi.mock('@/lib/public/favorites', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/favorites')>()), listFavorites: vi.fn(async () => []), saveFavorite: vi.fn() }))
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
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share')
  })

  it('previews the page for its team: says so, and counts, saves and shares nothing (WP-9.35)', async () => {
    vi.mocked(discovery.getSupplierPreview).mockResolvedValue(supplier)
    const post = vi.spyOn(api, 'post')
    renderRoute('/supplier/bloom-studio/preview')
    expect(await screen.findByRole('heading', { level: 1, name: 'Bloom Studio' })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('Only your team can open this page.')
    expect(screen.getByRole('link', { name: 'Back to editing' })).toHaveAttribute('href', '/supplier/bloom-studio')
    for (const name of [/^Save/, 'Share', /^Report/, /Send inquiry|Message/]) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    expect(discovery.getSupplier).not.toHaveBeenCalled()
    expect(post).not.toHaveBeenCalled()
  })

  it('lists badges and explains one when tapped', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue({ ...supplier, badges: [
      { key: 'verified', label: 'Verified', description: 'An admin checked evidence.' },
      { key: 'newcomer', label: 'New on foreventsPh', description: 'Published in the last 60 days.' },
    ] })
    const user = userEvent.setup()
    renderRoute('/suppliers/bloom-studio')

    const list = await screen.findByRole('list', { name: 'Badges' })
    const chip = within(list).getByRole('button', { name: /New on foreventsPh/ })
    expect(within(list).queryByText('Published in the last 60 days.')).not.toBeInTheDocument()
    await user.click(chip)
    expect(chip).toHaveAttribute('aria-expanded', 'true')
    expect(within(list).getByText('Published in the last 60 days.')).toBeInTheDocument()
    // Verified keeps its own line and is not repeated as a chip.
    expect(within(list).queryByRole('button', { name: /^Verified/ })).not.toBeInTheDocument()
  })

  it.each(['not_submitted', 'pending', 'rejected'])('says a supplier is not yet verified (%s), without the reason', async (verification_status) => {
    vi.mocked(discovery.getSupplier).mockResolvedValue({ ...supplier, verification_status })
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByText('Not yet verified by foreventsPh')).toBeInTheDocument()
    expect(screen.getByText(/^Verified means we checked proof/)).toBeInTheDocument()
    expect(screen.queryByText('Verified business')).not.toBeInTheDocument()
  })

  it('does not say so about a verified supplier', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue({ ...supplier, verification_status: 'verified' })
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByText('Verified business')).toBeInTheDocument()
    expect(screen.getByText(/^We checked proof that this business really provides event services. This is not a guarantee/)).toBeInTheDocument()
    expect(screen.queryByText(/Not yet verified/)).not.toBeInTheDocument()
  })

  it('shows years in business and event types', async () => {
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByText('7 years in business')).toBeInTheDocument()
    expect(screen.getByText('Events: Weddings · Debuts')).toBeInTheDocument()
  })

  it('shows real profile stats, hides zero counts, and opens packages from the side column', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue({ ...supplier, services: [{ name: 'Styling', description: null, price_from: null, specs: [] }] as unknown as PublicSupplier['services'], views: 1340, appreciations: 12, saves: 0, public_portfolio_count: 1, published_at: '2026-12-20T02:00:00Z' })
    renderRoute('/suppliers/bloom-studio')
    const stats = await screen.findByLabelText('Profile stats')
    expect(stats).toHaveTextContent('Photo views1.3K')
    expect(stats).toHaveTextContent('Appreciations12')
    expect(stats).not.toHaveTextContent('Saves')
    expect(screen.getByText('On foreventsPh since 20 Dec 2026')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Price on request' }))
    expect(await screen.findByRole('dialog', { name: 'Packages and services' })).toBeInTheDocument()
  })

  it('offers no packages box when there is nothing in it', async () => {
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByRole('heading', { level: 1, name: 'Bloom Studio' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Price on request/ })).not.toBeInTheDocument()
  })

  it('offers Message to visitors, never to the business itself or without a Messenger link', async () => {
    const reachable = { ...supplier, contact: { messenger_url: 'https://m.me/bloomstudio' }, inquiry_consent: 'I agree.' } as PublicSupplier
    vi.mocked(discovery.getSupplier).mockResolvedValue(reachable)
    const visitor = renderRoute('/suppliers/bloom-studio')
    expect((await screen.findAllByRole('button', { name: /^Message/ })).length).toBeGreaterThan(0)
    visitor.unmount()

    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['supplier'], suppliers: [{ id: '01jfake0000000000000000001', name: 'Bloom Studio', slug: 'bloom-studio', role: 'owner', status: 'published' }] }))
    const own = renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByRole('link', { name: 'Edit your profile' })).toHaveAttribute('href', '/supplier/bloom-studio')
    expect(screen.queryByRole('button', { name: /^Message/ })).not.toBeInTheDocument()
    own.unmount()

    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(supplier)
    renderRoute('/suppliers/bloom-studio')
    await screen.findByText('7 years in business')
    expect(screen.queryByRole('button', { name: /^Message/ })).not.toBeInTheDocument()
  })

  it('a package in the side column opens its details, then Send inquiry starts the form on it', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
      ...supplier,
      contact: { messenger_url: 'https://m.me/bloomstudio' },
      inquiry_consent: 'I agree that foreventsPh will send my details to {supplier_name}.',
      packages: [{ name: 'Basic', price_type: 'fixed', price_from: '5000' }, { name: 'Full day', price_type: 'fixed', price_from: '25000', inclusions: ['Two shooters'] }],
      // A service with the same name as a package must not hide the package in the form.
      services: [{ name: 'Full day', price_from: '15000', price_unit: 'per_event' }],
    }))
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: /Full day/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Packages and services' })
    expect(dialog).toHaveTextContent('Two shooters')
    expect(within(dialog).queryByRole('button', { name: 'Message supplier' })).not.toBeInTheDocument()
    // Packages come first, then the service of the same name.
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Send inquiry about Full day' })[0])
    const select = await screen.findByLabelText('Service or package (optional)')
    expect(select).toHaveValue('package:Full day')
    expect(within(select).getByRole('option', { selected: true })).toHaveTextContent('Full day (package) · ₱25,000')
    expect(within(select).getByRole('option', { name: /Full day \(service\)/ })).toBeInTheDocument()
    // The offers dialog is gone by now, so focus goes back to the button that opened it.
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('button', { name: /Full day/ })).toHaveFocus())
  })

  it('Work, Calendar and About work with the arrow keys and name their panel', async () => {
    const { router } = renderRoute('/suppliers/bloom-studio')
    const work = await screen.findByRole('tab', { name: 'Work' })
    expect(screen.getByRole('tabpanel', { name: 'Work' })).toBeInTheDocument()
    act(() => work.focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Calendar' })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'About' })).toHaveFocus()
    expect(screen.getByRole('tabpanel', { name: 'About' })).toHaveTextContent('About Bloom Studio')
    expect(router.state.location.search).toBe('?tab=about')
  })

  it('says so when a save fails, from the button and after signing in', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    vi.mocked(favorites.saveFavorite).mockRejectedValue(new Error('down'))
    const first = renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    expect((await screen.findByText('Not saved. Try again.')).closest('[aria-live="polite"]')).not.toBeNull()
    first.unmount()
    dismissToast()
    renderRoute('/suppliers/bloom-studio?save=1')
    expect(await screen.findByText('Not saved. Try again.')).toBeInTheDocument()
  })

  it('shows a package under the service it belongs to, and loose packages on their own', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
      ...supplier,
      services: [{ name: 'Photo coverage', price_from: '15000', price_unit: 'per_event' }],
      packages: [{ name: 'Gold', service: 'Photo coverage', price_type: 'fixed', price_from: '50000' }, { name: 'Prenup', price_type: 'fixed', price_from: '8000' }],
    }))
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: /Gold/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Packages and services' })
    const group = within(dialog).getByRole('heading', { name: 'Photo coverage packages' }).parentElement as HTMLElement
    expect(within(group).getByRole('heading', { name: 'Gold' })).toBeInTheDocument()
    expect(within(group).queryByRole('heading', { name: 'Prenup' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Prenup' })).toBeInTheDocument()
  })

  it('an old ?tab=services link opens the packages dialog', async () => {
    renderRoute('/suppliers/bloom-studio?tab=services')
    expect(await screen.findByRole('dialog', { name: 'Packages and services' })).toBeInTheDocument()
    // The open modal hides the page from assistive tech, so look past that.
    expect(screen.getByRole('tab', { name: 'Work', hidden: true })).toHaveAttribute('aria-selected', 'true')
  })

  it('a link from Full packages shows only that package, then everything on request', async () => {
    const id = '01jpackage000000000000000001'
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
      slug: 'bloom-studio', name: 'Bloom Studio', services: [{ name: 'Half day', price_from: '8000' }],
      packages: [{ name: 'Basic', price_type: 'fixed', price_from: '5000' }, { id, name: 'Whole wedding', price_type: 'fixed', price_from: '90000' }],
    }))
    const { unmount } = renderRoute(`/suppliers/bloom-studio?tab=services&package=${id}`)
    const dialog = await screen.findByRole('dialog', { name: 'Package' })
    expect(within(dialog).getByRole('heading', { name: 'Whole wedding' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('heading', { name: 'Basic' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('heading', { name: 'Half day' })).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'See everything from Bloom Studio' }))
    expect(within(dialog).getByRole('heading', { name: 'Basic' })).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Half day' })).toBeInTheDocument()
    expect(within(dialog).getByText('No details listed yet. Ask Bloom Studio what this covers.')).toBeInTheDocument()
    unmount()

    // A package that is gone must not leave an empty dialog.
    renderRoute('/suppliers/bloom-studio?tab=services&package=01jgone0000000000000000000')
    expect(await screen.findByRole('dialog', { name: 'Packages and services' })).toBeInTheDocument()
  })

  it('About shows contact links as short addresses that keep the full link', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({ slug: 'bloom-studio', name: 'Bloom Studio', contact: { facebook: 'https://www.facebook.com/bloom.test/' } }))
    renderRoute('/suppliers/bloom-studio?tab=about')
    const contact = (await screen.findByRole('heading', { name: 'Contact information' })).parentElement!
    expect(within(contact).getByRole('link', { name: 'facebook.com/bloom.test' })).toHaveAttribute('href', 'https://www.facebook.com/bloom.test/')
  })

  it('shows the lowest service price when there is no package', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
      slug: 'bloom-studio', name: 'Bloom Studio', services: [{ name: 'Full day', price_from: '15000' }, { name: 'Half day', price_from: '8000' }],
    }))
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByText('Services from ₱8,000')).toBeInTheDocument()
    expect(screen.getByText('From ₱8,000')).toBeInTheDocument()
    expect(screen.queryByText('Price on request')).not.toBeInTheDocument()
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
    expect(share).toHaveBeenCalledWith({ title: 'Bloom Studio on foreventsPh', url: `${window.location.origin}/share/suppliers/bloom-studio?ref=share-profile` })
  })

  it('Share copies the link when Web Share is missing, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Share' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/suppliers/bloom-studio?ref=share-profile`))
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
  })
})
