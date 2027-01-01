import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '@/lib/api'
import { HttpError } from '@/lib/http'
import * as authApi from '@/lib/auth/api'
import * as promo from '@/lib/supplier/promo-api'
import { discountProblem, discountTexts, NO_DISCOUNT } from '@/lib/supplier/promo-discount'
import * as shareCard from '@/lib/supplier/share-card'
import { SupplierPromoPage } from '@/pages/supplier/promo'
import { createMe } from '../fixtures/me'
import { router, startTestPages } from '../support/inertia'

vi.mock('@inertiajs/react', async () => {
  const inertia = await import('../support/inertia')
  Object.assign(inertia.router, { on: () => () => {} })
  return inertia
})
vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/share-card', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/share-card')>()), downloadBlob: vi.fn() }))
vi.mock('@/lib/supplier/promo-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/promo-api')>()),
  getStudio: vi.fn(), getTemplates: vi.fn(), getTemplate: vi.fn(), previewTemplate: vi.fn(), recordPromoEvent: vi.fn(),
  getDesigns: vi.fn(), getDesign: vi.fn(), createDesign: vi.fn(), updateDesign: vi.fn(), deleteDesign: vi.fn(), exportDesign: vi.fn(),
}))

const server = vi.mocked(promo)
const business = '01jfake0000000000000000001'

/** Synthetic data for these tests only. */
const template = (id: string, extra: Record<string, unknown> = {}) => promo.templateSchema.parse({
  id, name: `Template ${id}`, description: null, tier: 'free', purpose: { key: 'service', name: 'Service promotion' }, collection: { slug: 'basics', name: 'Everyday basics' },
  categories: [], ratios: [{ key: 'square', width: 1080, height: 1080 }, { key: 'portrait', width: 1080, height: 1350 }], formats: ['png', 'jpg'],
  editable: { fields: ['headline', 'price', 'details'], photos: 2 }, preview_url: `/promo/templates/${id}/sample?v=1`, ...extra,
})
const everyday = template('free1', { name: 'Clean intro' })
const catering = template('free2', { name: 'Menu board', categories: [{ slug: 'catering', name: 'Catering' }], collection: null })
const luxe = template('prem1', { name: 'Luxury cover', tier: 'premium', categories: [{ slug: 'photography', name: 'Photography' }], collection: { slug: 'editorial', name: 'Editorial' } })
const defaults: promo.PromoContent = {
  headline: 'Hello', subline: null, body: null, price: '₱100', cta: null, details: [], photos: ['photo-a'], palette: null, accent: null, mirrored: false, mono: false, show_logo: true, show_contact: true, show_qr: true,
}
const studio = (premium: boolean, access: Partial<promo.PromoStudio['access']> = {}) => promo.studioSchema.parse({
  access: { premium, plan: premium ? { code: 'pro', name: 'Pro' } : { code: 'free', name: 'Free' }, ended_at: null, checkout_url: null, ...access },
  categories: [{ slug: 'photography', name: 'Photography' }],
  photos: [{ id: 'photo-a', url: '/a.webp', srcset: null, alt: 'Garden wedding' }, { id: 'photo-b', url: '/b.webp', srcset: null, alt: null }],
  offers: [{ type: 'package', id: 'offer1', name: 'Gold package', content: { headline: 'Gold package', subline: null, body: null, price: null, details: ['Album'] } }],
  profile: { public: true, has_logo: false, contacts: ['0917 000 0000'] },
  limits: { headline: 70, subline: 120, body: 240, price: 40, cta: 40, details: 6, detail_length: 60 },
})
const design = (extra: Record<string, unknown> = {}) => promo.designSchema.parse({
  id: 'design1', name: 'My promo', ratio: 'square', content: defaults, template: everyday, locked: false, updated_at: '2026-12-23T08:00:00Z', ...extra,
})

function open(query = '') {
  startTestPages((url) => ({ component: 'supplier/profile', url, props: { slug: 'test-supplier' } }), `/supplier/test-supplier/promo${query}`)
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SupplierPromoPage /></QueryClientProvider>)
  return userEvent.setup()
}
const search = () => router.state.location.search

beforeEach(() => {
  vi.clearAllMocks()
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
  server.getStudio.mockResolvedValue(studio(false))
  server.getTemplates.mockResolvedValue([everyday, catering, luxe])
  server.getTemplate.mockImplementation(async (_, id) => ({ ...(id === luxe.id ? luxe : everyday), allowed: id !== luxe.id, defaults }))
  server.previewTemplate.mockResolvedValue(new Blob(['jpg']))
  server.recordPromoEvent.mockResolvedValue()
  server.getDesigns.mockResolvedValue([])
  server.getDesign.mockResolvedValue(design())
  server.createDesign.mockResolvedValue(design())
  server.updateDesign.mockResolvedValue(design())
  server.deleteDesign.mockResolvedValue()
  server.exportDesign.mockResolvedValue(new Blob(['png']))
})

describe('Promo Studio library', () => {
  it('says which rank opened the Pro templates', async () => {
    server.getStudio.mockResolvedValue(studio(true, { unlocked_by_ranking: true }))
    open()
    expect(await screen.findByText(/^Unlocked by your ranking: all \d+ templates are open while you hold a top 3 rank in a list of 20 or more suppliers\. Designs you make stay yours\.$/)).toBeInTheDocument()
  })

  it('groups templates and filters them by tier, category and search', async () => {
    const user = open()
    expect(await screen.findByText('Your Free plan includes 2 free templates. Pro templates, included with Pro, can be previewed.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Editorial' })).getByRole('button', { name: /Luxury cover.*Pro$/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Free' }))
    expect(screen.queryByRole('button', { name: /Luxury cover/ })).not.toBeInTheDocument()
    expect(search()).toBe('?tier=free')

    // The supplier's own category is a chip; a template without categories suits every one.
    await user.click(screen.getByRole('button', { name: 'Photography' }))
    expect(screen.getByRole('button', { name: /Clean intro/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Menu board/ })).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Search templates'), 'zzz')
    expect(await screen.findByText('No templates match')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByRole('button', { name: /Menu board/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Search templates')).toHaveValue('')
    expect(search()).toBe('')

    await user.type(screen.getByLabelText('Search templates'), 'catering menu')
    expect(await screen.findByText('1 template found')).toBeInTheDocument()
  })

  it('offers a retry when the library cannot load', async () => {
    server.getTemplates.mockRejectedValueOnce(new ApiError({ status: 500, code: 'X', message: 'Server problem.' }))
    const user = open()
    expect(await screen.findByText('Server problem.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: /Clean intro/ })).toBeInTheDocument()
  })
})

describe('Promo Studio template preview', () => {
  it('shows a free supplier what premium adds, and records the interest', async () => {
    const user = open()
    await user.click(await screen.findByRole('button', { name: /Luxury cover/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Luxury cover' })
    expect(search()).toBe('?template=prem1')
    expect(await within(dialog).findByText('This Pro template is included with Pro')).toBeInTheDocument()
    expect(await within(dialog).findByRole('img', { name: 'Luxury cover with your business details' })).toHaveAttribute('src', 'blob:preview')
    expect(within(dialog).getByText('1 Pro template in the library today')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Use this template|Save|Download/ })).not.toBeInTheDocument()
    expect(dialog).not.toHaveTextContent(/₱\d.*month/)

    await user.click(within(dialog).getByRole('button', { name: 'I want Pro templates' }))
    expect(await within(dialog).findByText(/Pro templates are not open yet/)).toHaveFocus()
    expect(server.recordPromoEvent.mock.calls).toEqual([[business, 'prem1', 'view'], [business, 'prem1', 'upgrade']])
  })

  it('does not open the editor for a premium template by address', async () => {
    open('?template=prem1&new=1')
    expect(await screen.findByText('This Pro template is included with Pro')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('points to the plans, not one plan, when a checkout exists', async () => {
    server.getStudio.mockResolvedValue(studio(false, { checkout_url: '/supplier/sample/plan' }))
    open('?template=prem1')
    expect(await screen.findByRole('button', { name: 'See plans' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Free or Pro', hidden: true })).toBeInTheDocument()
  })

  it('continues to the editor from an activation notice', async () => {
    server.getStudio.mockResolvedValue(studio(true))
    server.getTemplate.mockResolvedValue({ ...luxe, allowed: true, defaults })
    const user = open('?template=prem1')
    await user.click(await screen.findByRole('radio', { name: /Portrait/ }))
    await user.click(screen.getByRole('button', { name: 'Use this template' }))
    expect(await screen.findByLabelText('Headline')).toHaveValue('Hello')
    expect(screen.getByRole('radio', { name: /Portrait/ })).toBeChecked()
    expect(search()).toBe('?template=prem1&new=1&shape=portrait')
    expect(server.recordPromoEvent).toHaveBeenCalledWith(business, 'prem1', 'select')
  })
})

describe('Promo Studio editor', () => {
  it('saves a new design, then exports it, and saves again only after a change', async () => {
    const user = open('?template=free1&new=1')
    const headline = await screen.findByLabelText('Headline')
    expect(screen.queryByLabelText('Button text')).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Show logo' })).toBeDisabled()
    await user.clear(headline)
    await user.type(headline, 'Debut offer')
    await user.click(screen.getByRole('button', { name: 'Add inclusion' }))
    expect(screen.getByLabelText('Inclusion 1')).toHaveFocus()
    await user.keyboard('Same day edit')
    await user.click(screen.getByRole('checkbox', { name: /Photo 2/ }))
    await user.click(screen.getByRole('radio', { name: 'Teal' }))

    await user.click(screen.getByRole('button', { name: 'Download PNG' }))
    await waitFor(() => expect(shareCard.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'test-supplier-square.png'))
    expect(server.createDesign).toHaveBeenCalledWith(business, {
      template: 'free1', name: 'Clean intro', ratio: 'square',
      content: { ...defaults, headline: 'Debut offer', details: ['Same day edit'], photos: ['photo-a', 'photo-b'], accent: '#0F6E73' },
    })
    expect(server.exportDesign).toHaveBeenCalledWith(business, 'design1', 'png')
    // The address now opens the saved design; the form stays open as it is.
    expect(search()).toBe('?design=design1')
    expect(screen.getByLabelText('Headline')).toHaveValue('Debut offer')

    await user.click(screen.getByRole('button', { name: 'Download JPG' }))
    await waitFor(() => expect(server.exportDesign).toHaveBeenCalledTimes(2))
    expect(server.updateDesign).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Headline'), '!')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Design saved.')).toBeInTheDocument()
    expect(server.updateDesign).toHaveBeenCalledWith(business, 'design1', expect.objectContaining({ content: expect.objectContaining({ headline: 'Debut offer!' }) }))
    expect(server.createDesign).toHaveBeenCalledTimes(1)
  })

  it('offers colors, arrangement and black and white photos, and only what the template has', async () => {
    const turned = template('free3', { name: 'Two sides', editable: { fields: ['headline'], photos: 1, mirrors: true } })
    server.getStudio.mockResolvedValue({ ...studio(false), palettes: [{ key: 'noir', name: 'Noir', colors: ['#111111', '#FFFFFF', '#D4AF37'] }] })
    server.getTemplate.mockResolvedValue({ ...turned, allowed: true, defaults: { ...defaults, accent: '#0F6E73' } })
    server.createDesign.mockResolvedValue(design({ template: turned }))
    const user = open('?template=free3&new=1')

    await user.click(await screen.findByRole('radio', { name: 'Noir' }))
    await user.click(screen.getByRole('switch', { name: 'Swap sides' }))
    await user.click(screen.getByRole('switch', { name: 'Black and white photos' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    // A color variation brings its own highlight, so an accent picked before is let go.
    await waitFor(() => expect(server.createDesign).toHaveBeenCalledWith(business, expect.objectContaining({
      content: expect.objectContaining({ palette: 'noir', accent: null, mirrored: true, mono: true }),
    })))
  })

  it('draws again after a pause in typing, never for unchanged content', async () => {
    const user = open('?design=design1')
    const headline = await screen.findByLabelText('Headline')
    await waitFor(() => expect(server.previewTemplate).toHaveBeenCalledTimes(1))
    await user.type(headline, ' you ')
    await waitFor(() => expect(server.previewTemplate).toHaveBeenCalledTimes(2), { timeout: 2000 })
    expect(server.previewTemplate.mock.lastCall![2].content.headline).toBe('Hello you')
    await user.type(headline, ' ')
    await new Promise((done) => setTimeout(done, 900))
    expect(server.previewTemplate).toHaveBeenCalledTimes(2)
  })

  it('fills in an offer without keeping the old price, and asks before unsaved changes are lost', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = open('?design=design1')
    await user.selectOptions(await screen.findByLabelText('Fill from a service or package'), 'Gold package (package)')
    await user.click(screen.getByRole('button', { name: 'Fill in' }))
    expect(screen.getByLabelText('Headline')).toHaveValue('Gold package')
    expect(screen.getByLabelText('Price')).toHaveValue('')
    expect(screen.getByLabelText('Inclusion 1')).toHaveValue('Album')

    await user.click(screen.getByRole('button', { name: 'My designs' }))
    expect(ask).toHaveBeenCalledOnce()
    expect(search()).toBe('?design=design1')

    // The browser's Back button: refused, so the editor's address comes back.
    window.history.replaceState(null, '', '/supplier/test-supplier/promo')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(ask).toHaveBeenCalledTimes(2)
    expect(window.location.search).toBe('?design=design1')
    ask.mockRestore()
  })
})

describe('Promo Studio discounts', () => {
  const priced = template('free1', { editable: { fields: ['headline', 'subline', 'price'], photos: 0 } })

  it('writes a seasonal discount into the texts', async () => {
    server.getDesign.mockResolvedValue(design({ template: priced }))
    const user = open('?design=design1')
    await user.click(await screen.findByText('Add a discount or seasonal promo'))
    await user.click(screen.getByRole('button', { name: 'Add discount' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a discount from 1 to 99 percent.')
    expect(screen.getByLabelText('Headline')).toHaveValue('Hello')

    await user.type(screen.getByLabelText('Occasion (optional)'), 'Christmas promo')
    await user.type(screen.getByLabelText('Discount'), '20')
    await user.type(screen.getByLabelText('Regular price (optional)'), '10,000')
    await user.click(screen.getByRole('button', { name: 'Add discount' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Headline')).toHaveValue('Christmas promo: 20% off')
    expect(screen.getByLabelText('Price')).toHaveValue('₱8,000 (was ₱10,000)')
  })

  it('counts in centavos and keeps no old price or date', () => {
    const base = { ...NO_DISCOUNT, amount: '15', regular: '₱1,250.50', until: '2026-12-31' }
    expect(discountTexts(base, true)).toEqual({ headline: '15% off', subline: 'Until December 31, 2026', price: '₱1,062.93 (was ₱1,250.50)' })
    expect(discountTexts(base, false)).toEqual({ headline: '15% off', subline: 'Now ₱1,062.93, was ₱1,250.50. Until December 31, 2026' })
    expect(discountTexts({ ...NO_DISCOUNT, kind: 'peso', amount: '500' }, true)).toEqual({ headline: '₱500 off', subline: null, price: null })
  })

  it.each([
    [{ amount: '100' }, /1 to 99/], [{ amount: '12.5' }, /1 to 99/], [{ kind: 'peso', amount: '0' }, /pesos off/],
    [{ amount: '10', regular: 'ten' }, /regular price/], [{ kind: 'peso', amount: '500', regular: '500' }, /lower than/], [{ amount: '10', until: '2026-12-22' }, /later day/],
  ] as const)('refuses %o', (changes, message) => {
    expect(discountProblem({ ...NO_DISCOUNT, ...changes }, '2026-12-23')).toMatch(message)
  })

  it('accepts today as the last day', () => {
    expect(discountProblem({ ...NO_DISCOUNT, amount: '10', until: '2026-12-23' }, '2026-12-23')).toBeNull()
  })
})

describe('Promo Studio saved designs', () => {
  it('keeps a locked design for viewing and deleting only', async () => {
    const locked = design({ template: luxe, locked: true })
    server.getStudio.mockResolvedValue(studio(false, { ended_at: '2026-12-01T00:00:00Z' }))
    server.getDesigns.mockResolvedValue([locked])
    server.getDesign.mockResolvedValue(locked)
    const user = open('?view=designs')
    expect(await screen.findByText('This design uses a Pro template, included with Pro. It is kept for you.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'My designs (1)' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Download|Open/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I want Pro templates: My promo' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'View My promo' }))
    expect(await screen.findByText(/Your paid plan ended on/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Save|Download/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete design' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete design' }))
    await waitFor(() => expect(server.deleteDesign).toHaveBeenCalledWith(business, 'design1'))
    await waitFor(() => expect(search()).toBe('?view=designs'))
  })
})

describe('Promo Studio pictures', () => {
  it('reads the message out of an error that arrives as a Blob', async () => {
    const { exportDesign } = await vi.importActual<typeof promo>('@/lib/supplier/promo-api')
    const refuse = (status: number, body: unknown) => vi.spyOn(api, 'post').mockRejectedValueOnce(new HttpError('failed', {
      status, headers: {}, data: new Blob([JSON.stringify(body)]),
    }))
    refuse(403, { error: { code: 'PREMIUM_REQUIRED', message: 'This is a premium template.' } })
    await expect(exportDesign(business, 'design1', 'png')).rejects.toMatchObject({ status: 403, code: 'PREMIUM_REQUIRED', message: 'This is a premium template.' })
    refuse(429, {})
    await expect(exportDesign(business, 'design1', 'png')).rejects.toMatchObject({ status: 429, message: expect.stringContaining('Wait a moment') })
  })
})
