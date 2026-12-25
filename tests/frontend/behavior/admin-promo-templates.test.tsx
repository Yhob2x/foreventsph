import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as promoApi from '@/lib/admin/promo-api'
import { AdminPromoTemplatesPage } from '@/pages/admin/promo-templates'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { startTestPages } from '../support/inertia'
import { renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/admin/promo-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/promo-api')>()),
  getPromoOptions: vi.fn(), listPromoTemplates: vi.fn(), savePromoTemplate: vi.fn(), promoTemplateAction: vi.fn(), uploadPromoFile: vi.fn(),
  removePromoFile: vi.fn(), drawPromoPreview: vi.fn(), getPromoArtwork: vi.fn(), saveCollection: vi.fn(), deleteCollection: vi.fn(),
}))

const api = vi.mocked(promoApi)
const collection: promoApi.AdminPromoCollection = { id: '01jcoll0000000000000000001', slug: 'weddings', name: 'Weddings', description: null, is_active: true, sort_order: 0, templates_count: 1 }
const options: promoApi.PromoOptions = {
  compositions: [
    { key: 'booking_notice', label: 'Booking Notice', fields: ['headline', 'subline', 'cta'], photos: 1 },
    { key: 'package_list', label: 'Package List', fields: ['headline', 'subline', 'price', 'details', 'cta'], photos: 1 },
  ],
  purposes: [{ key: 'booking', label: 'Booking announcement' }],
  ratios: [{ key: 'square', width: 1080, height: 1080 }, { key: 'portrait', width: 1080, height: 1350 }, { key: 'landscape', width: 1200, height: 630 }],
  formats: ['png', 'jpg'],
  fonts: [{ key: 'SourceSans3-Bold', label: 'Sans Bold' }],
  colors: ['paper', 'ink', 'muted', 'accent', 'soft'],
  limits: { headline: 70, subline: 120, body: 240, price: 40, cta: 40, details: 6, detail_length: 60 },
  categories: [{ slug: 'photography', name: 'Photography' }, { slug: 'catering', name: 'Catering' }],
  collections: [collection],
}
const noUse: promoApi.PromoUsage = { view: 0, select: 0, create: 0, export: 0, upgrade: 0, businesses: 0 }
const draft: promoApi.AdminPromoTemplate = {
  id: '01jpromo000000000000000001', name: 'Open dates', description: 'Say you take bookings.', tier: 'free', purpose: 'booking', composition: 'booking_notice',
  collection: null, categories: [], look: { paper: '#FFFFFF', ink: '#20231D', muted: '#5F6368', accent: '#0057FF', soft: '#EEF3FF', font: 'SourceSans3-Bold' },
  copy: { headline: 'Now booking' }, ratios: ['square', 'portrait'], formats: ['png', 'jpg'], available_from: null, available_until: null, repeats_yearly: false, sort_order: 0,
  status: 'draft', live: false, preview_url: '/promo/templates/1/sample?v=1', has_custom_preview: false, has_artwork: false, designs_count: 0, usage: noUse,
}
const published: promoApi.AdminPromoTemplate = {
  ...draft, id: '01jpromo000000000000000002', name: 'Christmas menu', tier: 'premium', categories: ['catering'], collection: collection.id, status: 'published', live: true,
  available_from: '2026-10-01', available_until: '2026-01-06', repeats_yearly: true, designs_count: 2, usage: { ...noUse, view: 1200, export: 1, businesses: 3 },
}
const row = (name: string) => screen.getByRole('row', { name: new RegExp(name) })

beforeEach(() => {
  dismissToast()
  render(<Toaster />)
  startTestPages((url) => ({ component: 'admin/promo-templates', url, props: {} }), '/admin/promo-templates')
  vi.clearAllMocks()
  URL.createObjectURL = vi.fn(() => 'blob:promo')
  URL.revokeObjectURL = vi.fn()
  api.getPromoOptions.mockResolvedValue(options)
  api.listPromoTemplates.mockResolvedValue([draft, published])
  api.drawPromoPreview.mockResolvedValue(new Blob(['x']))
})

describe('admin promo templates', () => {
  it('lists templates with real use, and filters them', async () => {
    const user = userEvent.setup()
    renderWithQueryClient(<AdminPromoTemplatesPage />)
    await screen.findByText('Weddings', { selector: 'span' })
    expect(within(row('Open dates')).getByText('No use yet')).toBeInTheDocument()
    expect(within(row('Open dates')).getByText('All year')).toBeInTheDocument()
    const used = within(row('Christmas menu'))
    for (const text of ['1,200 views', '1 download', '3 businesses', '2 saved now', '1 Oct to 6 Jan, every year', 'Premium', 'Published']) expect(used.getByText(text)).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Use in'), 'all')
    await waitFor(() => expect(api.listPromoTemplates).toHaveBeenLastCalledWith('all'))
    // Without categories a template suits every one, so the draft stays.
    await user.selectOptions(screen.getByLabelText('Category'), 'photography')
    expect(screen.queryByText('Christmas menu')).not.toBeInTheDocument()
    expect(screen.getByText('Open dates')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Search'), 'zzz')
    await user.click(await screen.findByRole('button', { name: 'Clear filters' }))
    await user.selectOptions(screen.getByLabelText('Access'), 'premium')
    expect(screen.getByText('Christmas menu')).toBeInTheDocument()
    expect(screen.queryByText('Open dates')).not.toBeInTheDocument()
  })

  it('shows the first 20 templates, and all of them on request', async () => {
    const user = userEvent.setup()
    api.listPromoTemplates.mockResolvedValue(Array.from({ length: 25 }, (_, i) => ({ ...draft, id: `t${i}`, name: `Design ${i + 1}` })))
    renderWithQueryClient(<AdminPromoTemplatesPage />)
    await screen.findByText('Design 20')
    expect(screen.queryByText('Design 21')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show all 25 templates' }))
    expect(screen.getByText('Design 25')).toBeInTheDocument()
  })

  it('publishes at once and asks before unpublishing', async () => {
    const user = userEvent.setup()
    api.promoTemplateAction.mockResolvedValueOnce({ ...draft, status: 'published', live: true }).mockResolvedValueOnce({ ...published, status: 'draft', live: false })
    renderWithQueryClient(<AdminPromoTemplatesPage />)
    await user.click(await screen.findByRole('button', { name: 'Publish Open dates' }))
    expect(api.promoTemplateAction).toHaveBeenLastCalledWith(draft.id, 'publish')
    expect(await screen.findByText('Open dates is published.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Unpublish Christmas menu' }))
    expect(api.promoTemplateAction).toHaveBeenCalledTimes(1)
    const dialog = screen.getByRole('dialog', { name: 'Unpublish Christmas menu?' })
    expect(dialog).toHaveTextContent('Designs suppliers already saved with it keep working.')
    await user.click(within(dialog).getByRole('button', { name: 'Unpublish' }))
    expect(api.promoTemplateAction).toHaveBeenLastCalledWith(published.id, 'unpublish')
  })

  it('creates a draft, shows the server error on its field, then offers uploads', async () => {
    const user = userEvent.setup()
    api.savePromoTemplate
      .mockRejectedValueOnce(new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'The submitted data is invalid.', details: { name: ['Enter a name.'] } }))
      .mockResolvedValueOnce({ ...draft, name: 'Fiesta' })
    renderWithQueryClient(<AdminPromoTemplatesPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'New template' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'New template' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'New template' }))
    await waitFor(() => expect(api.drawPromoPreview).toHaveBeenCalledTimes(1))

    // Only the layout's own texts are offered and sent.
    expect(dialog.queryByLabelText('Price')).not.toBeInTheDocument()
    await user.selectOptions(dialog.getByLabelText('Layout'), 'package_list')
    await user.type(dialog.getByLabelText('Price'), 'From 100')
    await user.selectOptions(dialog.getByLabelText('Layout'), 'booking_notice')
    await user.type(dialog.getByLabelText('Headline'), 'Hello')
    await user.click(dialog.getByRole('button', { name: 'Create draft' }))
    expect(await dialog.findByText('Enter a name.')).toBeInTheDocument()
    expect(dialog.getByLabelText('Name')).toHaveFocus()

    await user.type(dialog.getByLabelText('Name'), 'Fiesta')
    await user.click(dialog.getByRole('button', { name: 'Create draft' }))
    expect(api.savePromoTemplate).toHaveBeenLastCalledWith(null, expect.objectContaining({ name: 'Fiesta', composition: 'booking_notice', copy: { headline: 'Hello' } }))
    expect(await screen.findByRole('dialog', { name: 'Edit template' })).toBeInTheDocument()
    expect(screen.getByLabelText('Artwork')).toBeInTheDocument()
  })

  it('warns when a change reaches saved designs, and draws the preview in another shape', async () => {
    const user = userEvent.setup()
    renderWithQueryClient(<AdminPromoTemplatesPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Christmas menu' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Edit Christmas menu' }))
    await user.selectOptions(await screen.findByLabelText('Preview shape'), 'portrait')
    await waitFor(() => expect(api.drawPromoPreview).toHaveBeenLastCalledWith(expect.objectContaining({ ratio: 'portrait', template: published.id }), expect.anything()))
    expect(screen.queryByText(/2 saved designs/)).not.toBeInTheDocument()
    const dialog = within(screen.getByRole('dialog'))
    await user.selectOptions(dialog.getByLabelText('Access'), 'free')
    expect(screen.getByText(/2 saved designs with this template/)).toBeInTheDocument()
  })

  it('uploads artwork and shows a refused file', async () => {
    const user = userEvent.setup()
    api.uploadPromoFile
      .mockRejectedValueOnce(new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'The submitted data is invalid.', details: { image: ['The picture must be 8 MB or smaller.'] } }))
      .mockResolvedValueOnce({ ...draft, has_artwork: true, preview_url: '/promo/templates/1/sample?v=2' })
    api.getPromoArtwork.mockResolvedValue(new Blob(['art']))
    renderWithQueryClient(<AdminPromoTemplatesPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Open dates' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Edit Open dates' }))
    const file = new File(['x'], 'art.png', { type: 'image/png' })
    await user.upload(await screen.findByLabelText('Artwork'), file)
    expect(await screen.findByText('The picture must be 8 MB or smaller.')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Artwork'), file)
    expect(api.uploadPromoFile).toHaveBeenLastCalledWith(draft.id, 'artwork', file)
    expect(await screen.findByAltText('Current artwork')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove artwork' })).toBeInTheDocument()
  })

  it('adds a collection and deletes only an empty one', async () => {
    const user = userEvent.setup()
    api.getPromoOptions.mockResolvedValue({ ...options, collections: [collection, { ...collection, id: '01jcoll0000000000000000002', name: 'Fiesta', templates_count: 0 }] })
    api.saveCollection.mockResolvedValue(collection)
    api.deleteCollection.mockResolvedValue(undefined)
    renderWithQueryClient(<AdminPromoTemplatesPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Collections' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Collections' }))
    expect(within(screen.getByRole('form', { name: 'Weddings' })).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    await user.click(within(screen.getByRole('form', { name: 'Fiesta' })).getByRole('button', { name: 'Delete' }))
    expect(api.deleteCollection).toHaveBeenCalledWith('01jcoll0000000000000000002')
    const add = within(screen.getByRole('form', { name: 'New collection' }))
    await user.type(add.getByLabelText('Name'), 'Birthdays')
    await user.click(add.getByRole('button', { name: 'Add collection' }))
    expect(api.saveCollection).toHaveBeenCalledWith(null, { name: 'Birthdays', description: null, is_active: true, sort_order: 0 })
  })
})
