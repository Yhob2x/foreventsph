import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { currentToast, dismissToast } from '@/lib/toast'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as billingApi from '@/lib/supplier/billing'
import * as portfolioApi from '@/lib/supplier/portfolio-api'
import { createBusiness } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  const none = async () => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })
  return { ...actual, getBusiness: vi.fn(), getEntitlements: vi.fn(), getServices: vi.fn(async () => []), getInquiries: vi.fn(none), getLeads: vi.fn(none) }
})
vi.mock('@/lib/supplier/collaborators-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/collaborators-api')>()), getCollaborations: vi.fn(async () => []),
}))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return {
    ...actual,
    getPortfolio: vi.fn(),
    uploadPortfolioImage: vi.fn(),
    updatePortfolioItem: vi.fn(),
    deletePortfolioItem: vi.fn(),
    reorderPortfolio: vi.fn(),
    getAlbums: vi.fn(),
    createAlbum: vi.fn(),
    updateAlbum: vi.fn(),
    deleteAlbum: vi.fn(),
    reorderAlbums: vi.fn(),
    addVideoLink: vi.fn(),
  }
})

vi.mock('@/lib/supplier/attributes-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/attributes-api')>()
  return { ...actual, getAttributes: vi.fn(async () => []) }
})
// Unmocked, its real request fails late under load and adds a second alert.
vi.mock('@/lib/supplier/collaborators-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/collaborators-api')>()
  return { ...actual, getCollaborations: vi.fn(async () => []) }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return {
    ...actual,
    listCategories: vi.fn(async () => []),
    listEventTypes: vi.fn(async () => [{ slug: 'wedding', name: 'Wedding' }]),
    listLocations: vi.fn(async () => [{ slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city' as const, psgc_code: null, parent: null }]),
  }
})

const auth = vi.mocked(authApi)
const supplier = vi.mocked(supplierApi)
const portfolio = vi.mocked(portfolioApi)
const businessId = '01jfake0000000000000000001'

const photo: portfolioApi.PortfolioItem = {
  id: '01jphoto0000000000000000001',
  type: 'image',
  video: null,
  album: null,
  caption: 'Garden wedding',
  alt_text: 'Wedding reception under a canopy',
  visibility: 'visible',
  moderation_status: 'approved',
  sort_order: 0,
  processing_status: 'ready',
  size_bytes: 1024 * 1024,
  image: {
    card: { disk: 'public', path: 'card.webp', url: '/storage/card.webp', width: 800, height: 600, mime_type: 'image/webp' },
  },
  created_at: null,
}
const video: portfolioApi.PortfolioItem = {
  ...photo,
  id: '01jvideo0000000000000000001',
  type: 'video_link',
  caption: 'Same-day edit',
  video: { provider: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', embed_url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' },
  processing_status: null,
  size_bytes: 0,
  image: {},
}
const album: portfolioApi.PortfolioAlbum = {
  id: '01jalbum0000000000000000001', title: 'Santos wedding', description: null, event_type: 'wedding', location: null,
  event_month: '2026-11', category: null, service: null, cover: null, layout: 'gallery', tags: [], visibility: 'visible', sort_order: 0, items_count: 0,
}

beforeEach(() => {
  vi.clearAllMocks()
  dismissToast()
  // jsdom has no object URLs; the page uses them for previews.
  URL.createObjectURL = vi.fn((file: Blob | MediaSource) => `blob:${(file as File).name}`)
  URL.revokeObjectURL = vi.fn()
  auth.fetchMe.mockResolvedValue(createMe())
  supplier.getBusiness.mockResolvedValue(createBusiness())
  supplier.getEntitlements.mockResolvedValue({
    plan: { code: 'free', name: 'Free' },
    limits: { service_areas: { max: 3, used: 1 }, portfolio_photos: { max: 6, used: 1 } },
    features: { analytics_level: 'basic', featured_eligible: false, leads_matching: false },
  })
  portfolio.getPortfolio.mockResolvedValue([photo])
  portfolio.uploadPortfolioImage.mockResolvedValue(photo)
  portfolio.updatePortfolioItem.mockResolvedValue(photo)
  portfolio.deletePortfolioItem.mockResolvedValue()
  portfolio.reorderPortfolio.mockResolvedValue()
  portfolio.getAlbums.mockResolvedValue([])
  portfolio.createAlbum.mockResolvedValue(album)
  portfolio.updateAlbum.mockResolvedValue(album)
  portfolio.addVideoLink.mockResolvedValue(video)
})

describe('supplier portfolio', () => {
  it('shows image variants, processing state and portfolio usage', async () => {
    renderRoute('/supplier/test-supplier/photos')

    expect(await screen.findByRole('heading', { name: 'Manage photos' })).toBeInTheDocument()
    // Opens inside the profile under the Work tab, not on a separate page.
    expect(screen.getByRole('heading', { level: 1, name: 'Test Supplier' })).toBeInTheDocument()
    expect(await screen.findByAltText('Wedding reception under a canopy')).toBeInTheDocument()
    expect(screen.getByText((_, element) => element?.textContent === '1 of 6 photos used')).toBeInTheDocument()
    expect(screen.queryByText(/Ready/)).not.toBeInTheDocument() // only a photo that is not ready says so
  })

  it('says why uploads are off at the photo limit and what to do', async () => {
    supplier.getEntitlements.mockResolvedValue({
      plan: { code: 'free', name: 'Free' },
      limits: { service_areas: { max: 3, used: 1 }, portfolio_photos: { max: 6, used: 6 } },
      features: { analytics_level: 'basic', featured_eligible: false, leads_matching: false },
    })
    renderRoute('/supplier/test-supplier/photos')

    expect(await screen.findAllByText(/used all 6/)).toHaveLength(1)
    expect(screen.getByText(/used all 6 photo and video slots/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeDisabled()
  })

  it('requires rights attestation before uploading a selected image', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/photos')

    const file = new File(['image'], 'wedding.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('Image files'), file)
    await user.click(screen.getByRole('button', { name: 'Upload photo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Confirm that you own or may use this work and have consent from the people shown/)
    expect(portfolio.uploadPortfolioImage).not.toHaveBeenCalled()
  })

  it('uploads a selected image with caption, alt text and rights attestation', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/photos')

    const file = new File(['image'], 'wedding.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('Image files'), file)
    await user.type(screen.getByLabelText('Caption (optional)'), 'Garden wedding')
    await user.type(screen.getByLabelText('Describe the photo (recommended)'), 'Wedding reception under a canopy')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Upload photo' }))

    await waitFor(() => expect(portfolio.uploadPortfolioImage).toHaveBeenCalledWith(
      businessId, file, 'Garden wedding', 'Wedding reception under a canopy', true, expect.any(Function),
    ))
  })

  it('previews chosen photos, drops one and retries only the one that failed', async () => {
    const user = userEvent.setup()
    const file = (name: string) => new File(['image'], name, { type: 'image/jpeg' })
    const [a, b, c] = [file('a.jpg'), file('b.jpg'), file('c.jpg')]
    portfolio.uploadPortfolioImage.mockResolvedValueOnce(photo).mockRejectedValueOnce(new ApiError({ message: 'Server error.', status: 500, code: 'HTTP_ERROR' }))
    renderRoute('/supplier/test-supplier/photos')

    await user.upload(await screen.findByLabelText('Image files'), [a, b, c])
    expect(screen.getByRole('img', { name: 'Preview of a.jpg' })).toHaveAttribute('src', 'blob:a.jpg')
    await user.click(screen.getByRole('button', { name: 'Do not upload b.jpg' }))
    expect(screen.queryByRole('img', { name: 'Preview of b.jpg' })).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: /one album/ }))
    await user.click(screen.getByRole('checkbox', { name: /permission/ }))
    await user.click(screen.getByRole('button', { name: 'Upload 2 photos' }))
    expect(await screen.findByText(/Failed: Server error/)).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Try c.jpg again' }))
    await waitFor(() => expect(portfolio.uploadPortfolioImage.mock.calls.map((call) => call[1])).toEqual([a, c, c]))
  })

  it('takes photos dropped on the upload area and refuses other files', async () => {
    renderRoute('/supplier/test-supplier/photos')
    const area = (await screen.findByLabelText('Image files')).parentElement!
    const files = [new File(['image'], 'a.jpg', { type: 'image/jpeg' }), new File(['text'], 'notes.txt', { type: 'text/plain' })]

    expect(fireEvent.dragOver(area, { dataTransfer: { files: [] } })).toBe(false)
    expect(fireEvent.drop(area, { dataTransfer: { files } })).toBe(false)
    expect(screen.getByRole('img', { name: 'Preview of a.jpg' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Not added: notes.txt.')
    expect(within(screen.getByRole('list', { name: 'Selected photos' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('takes no dropped photos while others upload', async () => {
    const user = userEvent.setup()
    portfolio.uploadPortfolioImage.mockReturnValue(new Promise(() => {}))
    renderRoute('/supplier/test-supplier/photos')
    const input = await screen.findByLabelText('Image files')
    await user.upload(input, new File(['image'], 'a.jpg', { type: 'image/jpeg' }))
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Upload photo' }))

    // Still handled, or the browser would open the file and end the upload.
    expect(fireEvent.drop(input.parentElement!, { dataTransfer: { files: [new File(['image'], 'b.jpg', { type: 'image/jpeg' })] } })).toBe(false)
    expect(screen.queryByRole('img', { name: 'Preview of b.jpg' })).not.toBeInTheDocument()
  })

  it('says why adding is off at the photo limit and links to plans only when they are offered', async () => {
    const entitlements = await supplier.getEntitlements(businessId)
    supplier.getEntitlements.mockResolvedValue({ ...entitlements, limits: { ...entitlements.limits, portfolio_photos: { max: 12, used: 12 } } })
    const { unmount } = renderRoute('/supplier/test-supplier/photos')

    const note = await screen.findByText(/You've used all 12 photo and video slots/)
    expect(note).toHaveTextContent("You've used all 12 photo and video slots on your plan. Remove or hide one to add another.")
    expect(screen.queryByRole('link', { name: 'see plans' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add video link' })).toBeDisabled()
    unmount()

    const plans = await billingApi.fetchBilling(businessId)
    vi.mocked(billingApi.fetchBilling).mockResolvedValueOnce({
      ...plans, payment_instructions: 'GCash (test)', plans: [...plans.plans, { ...plans.plans[0], code: 'pro', name: 'Pro', is_default: false, is_current: false }],
    })
    renderRoute('/supplier/test-supplier/photos')
    expect(await screen.findByRole('link', { name: 'see plans' })).toHaveAttribute('href', '/supplier/test-supplier/plan')
  })

  it('shows the catalog item photo allowance once the business uses it, with its own limit note', async () => {
    const entitlements = await supplier.getEntitlements(businessId)
    supplier.getEntitlements.mockResolvedValue({ ...entitlements, limits: { ...entitlements.limits, catalog_photos: { max: 10, used: 10 } } })
    renderRoute('/supplier/test-supplier/photos')

    expect(await screen.findByText(/of 10 photos in albums linked to a service/)).toBeInTheDocument()
    expect(screen.getByText(/You've used all 10 spaces in albums linked to a service/)).toBeInTheDocument()
  })

  it('treats a limit of 0 as a limit, not as unlimited', async () => {
    const entitlements = await supplier.getEntitlements(businessId)
    supplier.getEntitlements.mockResolvedValue({ ...entitlements, limits: { ...entitlements.limits, portfolio_photos: { max: 0, used: 0 } } })
    renderRoute('/supplier/test-supplier/photos')

    expect(await screen.findByText(/You've used all 0 photo and video slots/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeDisabled()
  })

  const limited = () => new ApiError({ message: 'Too many requests.', status: 429, code: 'RATE_LIMITED' })
  /** Only the one-minute wait ends at once; every other timer keeps its time. */
  const skipTheWait = () => {
    const real = window.setTimeout
    const timer = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number, ...rest: unknown[]) => real(run, ms === 60_000 ? 50 : ms, ...rest)) as typeof setTimeout)
    onTestFinished(() => timer.mockRestore())
    return timer
  }

  it('waits at the upload limit and then goes on by itself', async () => {
    const user = userEvent.setup()
    skipTheWait()
    portfolio.uploadPortfolioImage.mockRejectedValueOnce(limited())
    renderRoute('/supplier/test-supplier/photos')
    const [a, b] = ['a.jpg', 'b.jpg'].map((name) => new File(['image'], name, { type: 'image/jpeg' }))
    await user.upload(await screen.findByLabelText('Image files'), [a, b])
    await user.click(screen.getByRole('checkbox', { name: /one album/ }))
    await user.click(screen.getByRole('checkbox', { name: /permission/ }))
    await user.click(screen.getByRole('button', { name: 'Upload 2 photos' }))
    expect(await screen.findByText('2 photos uploaded.', { exact: false })).toBeInTheDocument()
    expect(portfolio.uploadPortfolioImage.mock.calls.map((call) => call[1])).toEqual([a, a, b])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('uploads nothing more when the page was left during the wait', async () => {
    const user = userEvent.setup()
    const timer = skipTheWait()
    portfolio.uploadPortfolioImage.mockRejectedValueOnce(limited())
    const { unmount } = renderRoute('/supplier/test-supplier/photos')
    await user.upload(await screen.findByLabelText('Image files'), new File(['image'], 'a.jpg', { type: 'image/jpeg' }))
    await user.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Upload photo' }))
    await waitFor(() => expect(timer.mock.calls.some(([, ms]) => ms === 60_000)).toBe(true))
    unmount()
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(portfolio.uploadPortfolioImage).toHaveBeenCalledTimes(1)
  })

  it('stops when the limit still refuses after the wait, and keeps the rest ready', async () => {
    const user = userEvent.setup()
    skipTheWait()
    portfolio.uploadPortfolioImage.mockRejectedValue(limited())
    renderRoute('/supplier/test-supplier/photos')
    await user.upload(await screen.findByLabelText('Image files'), ['a.jpg', 'b.jpg'].map((name) => new File(['image'], name, { type: 'image/jpeg' })))
    await user.click(screen.getByRole('checkbox', { name: /one album/ }))
    await user.click(screen.getByRole('checkbox', { name: /permission/ }))
    await user.click(screen.getByRole('button', { name: 'Upload 2 photos' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wait a minute, then upload the rest.')
    expect(portfolio.uploadPortfolioImage).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: 'Upload 2 photos' })).toBeEnabled()
  })

  const chooseThree = async (user: ReturnType<typeof userEvent.setup>) => {
    portfolio.uploadPortfolioImage.mockImplementation(async (_id, file) => ({ ...photo, id: `id-${file.name}` }))
    renderRoute('/supplier/test-supplier/photos')
    await user.upload(await screen.findByLabelText('Image files'), ['a.jpg', 'b.jpg', 'c.jpg'].map((name) => new File(['image'], name, { type: 'image/jpeg' })))
    await user.click(screen.getByRole('checkbox', { name: /permission/ }))
  }

  it('puts photos uploaded together in one new album', async () => {
    const user = userEvent.setup()
    await chooseThree(user)
    expect(screen.getByRole('checkbox', { name: /one album/ })).toBeChecked()

    // The name is public, so it is asked for before anything is sent.
    await user.click(screen.getByRole('button', { name: 'Upload 3 photos' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Give the album a name')
    expect(portfolio.uploadPortfolioImage).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Album name'), ' Santos wedding ')
    await user.click(screen.getByRole('button', { name: 'Upload 3 photos' }))
    expect(await screen.findByText('3 photos uploaded.', { exact: false })).toBeInTheDocument()
    expect(portfolio.createAlbum).toHaveBeenCalledTimes(1)
    expect(portfolio.createAlbum).toHaveBeenCalledWith(businessId, expect.objectContaining({ title: 'Santos wedding', layout: 'gallery', visibility: 'visible' }))
    expect(portfolio.updatePortfolioItem.mock.calls).toEqual(['a.jpg', 'b.jpg', 'c.jpg'].map((name) => [businessId, `id-${name}`, { album: album.id }]))
  })

  it('puts a photo that is tried again in the same album', async () => {
    const user = userEvent.setup()
    await chooseThree(user)
    portfolio.uploadPortfolioImage.mockResolvedValueOnce(photo).mockRejectedValueOnce(new ApiError({ message: 'Server error.', status: 500, code: 'HTTP_ERROR' }))
    await user.type(screen.getByLabelText('Album name'), 'Santos wedding')
    await user.click(screen.getByRole('button', { name: 'Upload 3 photos' }))
    await user.click(await screen.findByRole('button', { name: 'Try b.jpg again' }))
    await waitFor(() => expect(portfolio.updatePortfolioItem).toHaveBeenCalledTimes(3))
    expect(portfolio.updatePortfolioItem).toHaveBeenLastCalledWith(businessId, 'id-b.jpg', { album: album.id })
    expect(portfolio.createAlbum).toHaveBeenCalledTimes(1)
  })

  it('adds photos to an album that exists', async () => {
    const user = userEvent.setup()
    portfolio.getAlbums.mockResolvedValue([album])
    await chooseThree(user)
    await user.selectOptions(await screen.findByLabelText('Which album'), 'Santos wedding')
    await user.click(screen.getByRole('button', { name: 'Upload 3 photos' }))
    await waitFor(() => expect(portfolio.updatePortfolioItem).toHaveBeenCalledTimes(3))
    expect(portfolio.createAlbum).not.toHaveBeenCalled()
  })

  it('uploads separate photos when one album is not wanted', async () => {
    const user = userEvent.setup()
    await chooseThree(user)
    await user.click(screen.getByRole('checkbox', { name: /one album/ }))
    await user.click(screen.getByRole('button', { name: 'Upload 3 photos' }))
    expect(await screen.findByText('3 photos uploaded.', { exact: false })).toBeInTheDocument()
    expect(portfolio.createAlbum).not.toHaveBeenCalled()
    expect(portfolio.updatePortfolioItem).not.toHaveBeenCalled()
  })

  it('says so when photos were uploaded but not put in the album', async () => {
    const user = userEvent.setup()
    await chooseThree(user)
    portfolio.updatePortfolioItem.mockRejectedValueOnce(new ApiError({ message: 'Server error.', status: 500, code: 'HTTP_ERROR' }))
    await user.type(screen.getByLabelText('Album name'), 'Santos wedding')
    await user.click(screen.getByRole('button', { name: 'Upload 3 photos' }))
    expect(await screen.findByText('1 photo was uploaded but not put in the album.', { exact: false })).toHaveTextContent('Server error.')
    expect(screen.getByText('3 photos uploaded.', { exact: false })).toBeInTheDocument()
    expect(portfolio.uploadPortfolioImage).toHaveBeenCalledTimes(3)
  })

  it('creates an event album in a dialog', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/photos')

    await user.click(await screen.findByRole('button', { name: 'New album' }))
    const dialog = await screen.findByRole('dialog', { name: 'New album' })
    await user.type(within(dialog).getByLabelText('Title'), '  Santos wedding ')
    await user.selectOptions(await within(dialog).findByLabelText('Event type'), await within(dialog).findByRole('option', { name: 'Wedding' }))
    await user.selectOptions(within(dialog).getByLabelText('Town or city'), await within(dialog).findByRole('option', { name: 'City of Kabankalan' }))
    await user.type(within(dialog).getByLabelText('Event month'), '2026-11')
    await user.click(within(dialog).getByRole('button', { name: 'Save album' }))

    await waitFor(() => expect(portfolio.createAlbum).toHaveBeenCalledWith(businessId, {
      title: 'Santos wedding', description: null, event_type: 'wedding', location: 'kabankalan-city', event_month: '2026-11',
      category: null, service: null, visibility: 'visible', layout: 'gallery', tags: [],
    }))
    // The new album stays open as "Edit album" with its photo picker (UX audit 2026-12-24).
    const edit = await screen.findByRole('dialog', { name: 'Edit album' })
    expect(within(edit).getByRole('group', { name: /Photos in this album/ })).toBeInTheDocument()
    // The photos are above the Save button that was pressed, so the dialog goes back to its top.
    expect(within(edit).getByText('Album saved. Now choose its photos.').parentElement).toHaveFocus()
  })

  it('Cancel closes a just saved album while the lists still reload', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/photos')
    await user.click(await screen.findByRole('button', { name: 'New album' }))
    const dialog = await screen.findByRole('dialog', { name: 'New album' })
    await user.type(within(dialog).getByLabelText('Title'), 'Santos wedding')
    portfolio.getAlbums.mockReturnValue(new Promise(() => {}))
    await user.click(within(dialog).getByRole('button', { name: 'Save album' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Edit album' })).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('asks before closing an album with typed text, and not without', async () => {
    const user = userEvent.setup()
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderRoute('/supplier/test-supplier/photos')
    await user.click(await screen.findByRole('button', { name: 'New album' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(ask).not.toHaveBeenCalled()

    await user.click(await screen.findByRole('button', { name: 'New album' }))
    await user.type(await screen.findByLabelText('Title'), 'Santos')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(ask).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Title')).toHaveValue('Santos')
    await user.keyboard('{Escape}')
    expect(ask).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText('Title')).toHaveValue('Santos')
    ask.mockRestore()
  })

  it('names the photo on its move buttons, keeps the focus and announces the new place', async () => {
    const user = userEvent.setup()
    portfolio.getPortfolio.mockResolvedValue([photo, { ...photo, id: '01jphoto0000000000000000002', caption: null, alt_text: null }])
    renderRoute('/supplier/test-supplier/photos')
    const down = await screen.findByRole('button', { name: 'Move Garden wedding down' })
    expect(screen.getByRole('button', { name: 'Move Photo 2 up' })).toBeInTheDocument()
    await user.click(down)
    await waitFor(() => expect(currentToast()?.message).toBe('Garden wedding moved to position 2 of 2.'))
    expect(portfolio.reorderPortfolio).toHaveBeenCalledWith(businessId, ['01jphoto0000000000000000002', photo.id])
    expect(down).toHaveFocus()
  })

  it('moves a photo to the first place in one request, and says why one is not shown', async () => {
    const user = userEvent.setup()
    const ids = ['01jphoto0000000000000000002', '01jphoto0000000000000000003']
    portfolio.getPortfolio.mockResolvedValue([photo, { ...photo, id: ids[0], caption: 'Second' }, { ...photo, id: ids[1], caption: 'Third', visibility: 'hidden_by_plan' }])
    renderRoute('/supplier/test-supplier/photos')
    expect(await screen.findByText(/Over your plan's limit/)).toBeInTheDocument()
    const first = screen.getByRole('button', { name: 'Move to first: Third' })
    await user.click(first)
    expect(portfolio.reorderPortfolio).toHaveBeenCalledWith(businessId, [ids[1], photo.id, ids[0]])
    await waitFor(() => expect(currentToast()?.message).toBe('Third moved to position 1 of 3.'))
    expect(first).toHaveFocus()
  })

  describe('photo order', () => {
    const second = { ...photo, id: '01jphoto0000000000000000002', caption: 'Second' }
    const third = { ...photo, id: '01jphoto0000000000000000003', caption: 'Third' }
    const places = () => within(screen.getByRole('list', { name: 'Photo order' })).getAllByRole('button').map((button) => button.getAttribute('aria-label')!.split(',')[0])

    beforeEach(() => portfolio.getPortfolio.mockResolvedValue([photo, second, third]))

    it('moves the focused photo with the arrow keys', async () => {
      const user = userEvent.setup()
      renderRoute('/supplier/test-supplier/photos')
      await user.click(await screen.findByRole('button', { name: 'Change order' }))
      screen.getByRole('button', { name: /^Garden wedding, place 1 of 3/ }).focus()
      await user.keyboard('{ArrowRight}')
      expect(portfolio.reorderPortfolio).toHaveBeenCalledWith(businessId, [second.id, photo.id, third.id])
    })

    it('saves the order after a photo is dragged, and only then', async () => {
      const user = userEvent.setup()
      renderRoute('/supplier/test-supplier/photos')
      await user.click(await screen.findByRole('button', { name: 'Change order' }))
      const list = screen.getByRole('list', { name: 'Photo order' })
      const dragged = screen.getByRole('button', { name: /^Garden wedding, place 1/ })
      dragged.setPointerCapture = vi.fn()
      // jsdom has no layout: the pointer is over the third place.
      document.elementFromPoint = () => list.querySelector('[data-place="2"]')
      fireEvent.pointerDown(dragged, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 200 })
      fireEvent.pointerMove(dragged, { pointerId: 1, clientX: 300, clientY: 200 })
      expect(portfolio.reorderPortfolio).not.toHaveBeenCalled()
      fireEvent.pointerUp(dragged, { pointerId: 1 })
      await waitFor(() => expect(portfolio.reorderPortfolio).toHaveBeenCalledWith(businessId, [second.id, third.id, photo.id]))
    })

    it('puts the old order back and says so when saving fails', async () => {
      const user = userEvent.setup()
      portfolio.reorderPortfolio.mockRejectedValue(new ApiError({ message: 'Server error.', status: 500, code: 'HTTP_ERROR' }))
      renderRoute('/supplier/test-supplier/photos')
      await user.click(await screen.findByRole('button', { name: 'Change order' }))
      screen.getByRole('button', { name: /^Third, place 3/ }).focus()
      await user.keyboard('{ArrowLeft}')
      await waitFor(() => expect(currentToast()?.tone).toBe('error'))
      await waitFor(() => expect(places()).toEqual(['Garden wedding', 'Second', 'Third']))
    })
  })

  it('drops an event type and a tag that are no longer offered when an album is edited', async () => {
    const user = userEvent.setup()
    portfolio.getAlbums.mockResolvedValue([{ ...album, event_type: 'closed-type', tags: ['style:gone'] }])
    renderRoute('/supplier/test-supplier/photos')
    await user.click(await screen.findByRole('button', { name: /^Edit album/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit album' })
    await within(dialog).findByRole('option', { name: 'Wedding' })
    await user.click(within(dialog).getByRole('button', { name: 'Save album' }))
    await waitFor(() => expect(portfolio.updateAlbum).toHaveBeenCalledWith(businessId, album.id, expect.objectContaining({ event_type: null, tags: [] })))

    // What the form dropped by itself is no change by the user: Cancel does not ask.
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(await screen.findByRole('button', { name: /^Edit album/ }))
    const again = await screen.findByRole('dialog', { name: 'Edit album' })
    await user.click(within(again).getByRole('button', { name: 'Cancel' }))
    expect(ask).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    ask.mockRestore()
  })

  it('lists albums, moves a photo into one and edits the cover', async () => {
    const user = userEvent.setup()
    const second = { ...album, id: '01jalbum0000000000000000002', title: 'Reyes debut' }
    portfolio.getAlbums.mockResolvedValue([{ ...album, items_count: 1 }, second])
    portfolio.getPortfolio.mockResolvedValue([{ ...photo, album: album.id }, { ...photo, id: '01jphoto0000000000000000002', caption: 'Loose' }])
    renderRoute('/supplier/test-supplier/photos')

    const list = await screen.findByRole('list', { name: 'Albums' })
    expect(within(list).getByText('Santos wedding')).toBeInTheDocument()
    const up = within(list).getByRole('button', { name: 'Move Santos wedding up' })
    expect(up).toHaveAttribute('aria-disabled', 'true')
    await user.click(up)
    expect(portfolio.reorderAlbums).not.toHaveBeenCalled()
    const down = within(list).getByRole('button', { name: 'Move Santos wedding down' })
    await user.click(down)
    await waitFor(() => expect(portfolio.reorderAlbums).toHaveBeenCalledWith(businessId, [second.id, album.id]))
    expect(down).toHaveFocus()

    const selects = await screen.findAllByLabelText('Album')
    expect(selects[0]).toHaveValue(album.id)
    await user.selectOptions(selects[1], second.id)
    await waitFor(() => expect(portfolio.updatePortfolioItem).toHaveBeenCalledWith(businessId, '01jphoto0000000000000000002', { album: second.id }))

    await user.click(within(list).getAllByRole('button', { name: /^Edit album/ })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Edit album' })
    await user.selectOptions(within(dialog).getByLabelText('Cover photo'), photo.id)
    await user.click(within(dialog).getByRole('button', { name: 'Save album' }))
    await waitFor(() => expect(portfolio.updateAlbum).toHaveBeenCalledWith(businessId, album.id, expect.objectContaining({ title: 'Santos wedding', cover: photo.id })))
  })

  it('saves an album without its cover once the cover photo is taken out of the album', async () => {
    const user = userEvent.setup()
    const cover = { ...photo, album: album.id }
    portfolio.getAlbums.mockResolvedValue([{ ...album, cover: photo.id, items_count: 1 }])
    portfolio.getPortfolio.mockResolvedValue([cover])
    portfolio.updatePortfolioItem.mockImplementation(async () => {
      portfolio.getPortfolio.mockResolvedValue([photo])
      return photo
    })
    renderRoute('/supplier/test-supplier/photos')

    await user.click(await screen.findByRole('button', { name: /^Edit album/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit album' })
    expect(within(dialog).getByLabelText('Cover photo')).toHaveValue(photo.id)
    await user.click(within(dialog).getByRole('button', { name: 'Garden wedding' }))
    expect(await within(dialog).findByText('Photos in this album (0)')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save album' }))
    await waitFor(() => expect(portfolio.updateAlbum).toHaveBeenCalledWith(businessId, album.id, expect.objectContaining({ cover: null })))
  })

  it('adds a video link with rights confirmation and shows it as a video tile', async () => {
    const user = userEvent.setup()
    portfolio.getPortfolio.mockResolvedValue([video])
    renderRoute('/supplier/test-supplier/photos')

    expect(await screen.findByText('Video link')).toBeInTheDocument()
    expect(screen.getByText('youtube video')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add video link' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a video link' })
    await user.type(within(dialog).getByLabelText('Video link'), 'https://youtu.be/dQw4w9WgXcQ')
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(within(dialog).getByRole('button', { name: 'Add video' }))

    await waitFor(() => expect(portfolio.addVideoLink).toHaveBeenCalledWith(businessId, 'https://youtu.be/dQw4w9WgXcQ', '', true))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
