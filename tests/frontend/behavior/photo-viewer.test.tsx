import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as appreciations from '@/lib/public/appreciations'
import * as discovery from '@/lib/public/discovery'
import * as favorites from '@/lib/public/favorites'
import * as feed from '@/lib/public/feed'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn(), listSuppliers: vi.fn() }
})
vi.mock('@/lib/public/appreciations', () => ({ rememberAppreciation: vi.fn(), takePendingAppreciation: vi.fn(() => null), setAppreciated: vi.fn(async () => {}), recordView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/favorites', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/favorites')>()
  return { ...actual, listFavorites: vi.fn(async () => []), saveFavorite: vi.fn(async () => {}), removeFavorite: vi.fn() }
})
vi.mock('@/lib/public/feed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/feed')>()
  return { ...actual, getFeed: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const photo = (id: string, slug: string, name: string, alt: string) => ({
  id,
  caption: null,
  alt_text: alt,
  image: { url: `https://example.test/${id}.webp`, width: 800, height: 600, large_url: `https://example.test/${id}-l.webp` }, appreciations: 0, views: 0, appreciated: false,
  supplier: { slug, name, logo_url: null, category: { slug: 'photography', name: 'Photography' } },
})
const bloom = discovery.supplierSchema.parse({ slug: 'bloom-studio', name: 'Bloom Studio', contact: { messenger_url: 'https://m.me/bloom' } })
const clipboardWriteText = vi.fn().mockResolvedValue(undefined)

describe('Home feed photo viewer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    vi.mocked(discovery.getSupplier).mockResolvedValue(bloom)
    vi.mocked(feed.getFeed).mockImplementation(async (_category, _cursor, options) =>
      options?.excludeSupplier
        ? { data: [], meta: { next_cursor: null, per_page: 12 } }
        : {
            data: [photo('01jfeed000000000000000001', 'bloom-studio', 'Bloom Studio', 'Garden wedding'), photo('01jfeed000000000000000002', 'lens-co', 'Lens Co', 'Church baptism')],
            meta: { next_cursor: null, per_page: 24 },
          },
    )
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboardWriteText } })
  })

  async function openFirst() {
    const view = renderRoute('/')
    const photoLink = (await screen.findByRole('img', { name: 'Garden wedding' })).closest('a') as HTMLElement
    photoLink.focus()
    await userEvent.keyboard('{Enter}')
    const viewer = await screen.findByRole('dialog', { name: 'Photo by Bloom Studio' })
    return { ...view, viewer }
  }

  // First in this file: only the first opening downloads the viewer and draws it outside a user event.
  it('is ready for Back the moment it is on screen', async () => {
    const pushState = vi.spyOn(window.history, 'pushState')
    let readyWhenShown: boolean | null = null
    const observer = new MutationObserver(() => {
      if (readyWhenShown === null && document.querySelector('[role="dialog"]')) readyWhenShown = pushState.mock.calls.length > 0
    })
    observer.observe(document.body, { childList: true, subtree: true })
    await openFirst()
    observer.disconnect()
    pushState.mockRestore()
    expect(readyWhenShown).toBe(true)
  })

  it('Back closes the viewer and stays on the page', async () => {
    const { router } = await openFirst()
    window.history.back()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/')
  })

  it('finishes the appreciation a guest started before signing in, once', async () => {
    vi.mocked(appreciations.takePendingAppreciation).mockReturnValueOnce('01jfeed000000000000000001')
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
      slug: 'bloom-studio', name: 'Bloom Studio', portfolio: [{ id: '01jfeed000000000000000001', image_url: 'https://example.test/a.webp', alt_text: 'Garden wedding' }],
    }))
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByText('Photo appreciated.')).toBeInTheDocument()
    expect(appreciations.setAppreciated).toHaveBeenCalledExactlyOnceWith('01jfeed000000000000000001', true)
  })

  it('appreciates a photo and takes it back (WP-2.3)', async () => {
    const { viewer } = await openFirst()
    const side = within(viewer).getByRole('group', { name: 'Supplier actions' })
    const button = within(side).getByRole('button', { name: 'Appreciate' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    expect(appreciations.setAppreciated).toHaveBeenLastCalledWith('01jfeed000000000000000001', true)
    expect(within(side).getByRole('button', { name: 'Appreciated, 1' })).toHaveAttribute('aria-pressed', 'true')
    // Teal when on: the white background must not stay alongside it.
    expect(within(side).getByRole('button', { name: 'Appreciated, 1' })).toHaveClass('bg-brand')
    expect(within(side).getByRole('button', { name: 'Appreciated, 1' })).not.toHaveClass('bg-white')
    await userEvent.click(within(side).getByRole('button', { name: 'Appreciated, 1' }))
    expect(appreciations.setAppreciated).toHaveBeenLastCalledWith('01jfeed000000000000000001', false)
    expect(within(side).getByRole('button', { name: 'Appreciate' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('sends guests to sign in to appreciate', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    const { viewer, router } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Appreciate' }))
    expect(appreciations.setAppreciated).not.toHaveBeenCalled()
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'))
  })

  it('rolls back when appreciating fails', async () => {
    vi.mocked(appreciations.setAppreciated).mockRejectedValueOnce(new Error('down'))
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Appreciate' }))
    await waitFor(() => expect(within(viewer).getByRole('button', { name: 'Appreciate' })).toHaveAttribute('aria-pressed', 'false'))
    expect(within(viewer).getByText('Appreciation not saved. Try again.')).toHaveAttribute('role', 'status')
  })

  it('says so when saving the supplier fails', async () => {
    vi.mocked(favorites.saveFavorite).mockRejectedValueOnce(new Error('down'))
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Save' }))
    expect(await within(viewer).findByText('Not saved. Try again.')).toHaveAttribute('role', 'status')
    expect(within(viewer).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('offers no Message on your own business', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['supplier'], suppliers: [{ ...createMe().suppliers[0], slug: 'bloom-studio' }] }))
    const { viewer } = await openFirst()
    // The supplier is loaded (the button would show by now), and the next one still has it.
    await waitFor(() => expect(discovery.getSupplier).toHaveBeenCalled())
    await userEvent.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    expect(await within(viewer).findByRole('button', { name: /^Message/ })).toBeInTheDocument()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Previous photo' }))
    await waitFor(() => expect(within(viewer).queryByRole('button', { name: /^Message/ })).not.toBeInTheDocument())
  })

  it('records one view per photo while it is open', async () => {
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    await userEvent.click(within(viewer).getByRole('button', { name: 'Previous photo' }))
    await waitFor(() => expect(appreciations.recordView).toHaveBeenCalledTimes(2))
    expect(vi.mocked(appreciations.recordView).mock.calls.map((c) => c[0])).toEqual(['01jfeed000000000000000001', '01jfeed000000000000000002'])
  })

  it('swipes to the next photo on a touch screen and shows the position (UX_UI_AUDIT G-1, G-4)', async () => {
    const { viewer } = await openFirst()
    expect(viewer).toHaveTextContent('1 of 2')
    const frame = within(viewer).getByRole('img', { name: 'Garden wedding' }).closest('.touch-pan-y') as HTMLElement
    // Too short, then mostly vertical: neither steps.
    fireEvent.touchStart(frame, { touches: [{ clientX: 200, clientY: 300 }] })
    fireEvent.touchMove(frame, { touches: [{ clientX: 170, clientY: 300 }] })
    fireEvent.touchEnd(frame, { changedTouches: [{ clientX: 170, clientY: 300 }] })
    fireEvent.touchStart(frame, { touches: [{ clientX: 200, clientY: 300 }] })
    fireEvent.touchMove(frame, { touches: [{ clientX: 190, clientY: 200 }] })
    fireEvent.touchEnd(frame, { changedTouches: [{ clientX: 120, clientY: 100 }] })
    expect(screen.getByRole('dialog', { name: 'Photo by Bloom Studio' })).toBeInTheDocument()
    // A sideways swipe of 50 px or more steps.
    fireEvent.touchStart(frame, { touches: [{ clientX: 200, clientY: 300 }] })
    fireEvent.touchMove(frame, { touches: [{ clientX: 150, clientY: 305 }] })
    fireEvent.touchEnd(frame, { changedTouches: [{ clientX: 120, clientY: 305 }] })
    expect(await screen.findByRole('dialog', { name: 'Photo by Lens Co' })).toHaveTextContent('2 of 2')
  })

  it('shows the photo tools below the photo on small screens and over it from lg (UX_UI_AUDIT G-5)', async () => {
    const { viewer } = await openFirst()
    const tools = within(viewer).getByRole('group', { name: 'Photo actions' })
    expect(tools).toHaveClass('lg:absolute')
    expect(tools).not.toHaveClass('absolute')
  })

  it('keeps an appreciation on the profile page after the viewer closes and reopens', async () => {
    // First load only; later refetches stay pending so the test sees the cached profile, not a fresh server answer.
    vi.mocked(discovery.getSupplier).mockResolvedValueOnce(discovery.supplierSchema.parse({
      slug: 'bloom-studio', name: 'Bloom Studio', contact: { messenger_url: 'https://m.me/bloom' },
      portfolio: [{ id: '01jfake0000000000000000099', caption: 'Garden', alt_text: 'Garden', image_url: 'https://example.test/a.webp', appreciations: 5 }],
    })).mockImplementation(() => new Promise(() => {}))
    renderRoute('/suppliers/bloom-studio')
    const open = async () => {
      await userEvent.click((await screen.findByRole('img', { name: 'Garden' })).closest('button') as HTMLElement)
      return screen.findByRole('dialog', { name: 'Photo by Bloom Studio' })
    }
    let viewer = await open()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Appreciate, 5' }))
    await userEvent.click(within(viewer).getByRole('button', { name: 'Close' }))
    viewer = await open()
    expect(within(viewer).getByRole('button', { name: 'Appreciated, 6' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens on Home without leaving the page', async () => {
    const { router, viewer } = await openFirst()
    expect(router.state.location.pathname).toBe('/')
    expect(within(viewer).getByRole('link', { name: 'Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio')
  })

  it("shows the supplier's logo in the header and on the Profile button", async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue({ ...bloom, logo_url: 'https://example.test/bloom-logo.webp' })
    const { viewer } = await openFirst()
    const profile = within(viewer).getByRole('link', { name: 'View Bloom Studio' })
    await waitFor(() => expect(profile.querySelector('img')).toHaveAttribute('src', 'https://example.test/bloom-logo.webp'))
    expect(viewer.querySelector('header img')).toHaveAttribute('src', 'https://example.test/bloom-logo.webp')
  })

  it('has More Like This and Copy link on top, and Message, Save, Share on the side', async () => {
    const { viewer } = await openFirst()
    const top = within(viewer).getByRole('group', { name: 'Photo actions' })
    expect(within(top).getByRole('button', { name: 'More Like This' })).toBeInTheDocument()
    expect(within(top).getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    const side = within(viewer).getByRole('group', { name: 'Supplier actions' })
    expect(await within(side).findByRole('button', { name: 'Message' })).toBeInTheDocument()
    expect(within(side).getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(within(side).getByRole('button', { name: 'Share' })).toBeInTheDocument()
  })

  it('Share sends the API preview page that carries Open Graph tags', async () => {
    const shareSpy = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: shareSpy })
    const { viewer } = await openFirst()
    await userEvent.click(await within(viewer).findByRole('button', { name: 'Share' }))
    expect(shareSpy).toHaveBeenCalledWith({
      title: 'Bloom Studio on foreventsPh',
      url: 'http://localhost:8000/share/suppliers/bloom-studio?photo=01jfeed000000000000000001&ref=share-profile',
    })
    Reflect.deleteProperty(navigator, 'share')
  })

  it('Message opens the inquiry form for that supplier', async () => {
    const { viewer } = await openFirst()
    await userEvent.click(await within(viewer).findByRole('button', { name: 'Message' }))
    expect(await screen.findByRole('heading', { name: 'Message Bloom Studio' })).toBeInTheDocument()
  })

  it('closing the Message form puts focus back on Message', async () => {
    const { viewer } = await openFirst()
    const message = await within(viewer).findByRole('button', { name: 'Message' })
    await userEvent.click(message)
    const form = await screen.findByRole('dialog', { name: 'Message Bloom Studio' })
    await userEvent.click(within(form).getByRole('button', { name: 'Close' }))
    // Radix Dialog returns focus to the opener once it has unmounted.
    await waitFor(() => expect(document.activeElement).toBe(message))
  })

  it('Copy link copies the photo permalink', async () => {
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Copy link' }))
    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalledWith(`${window.location.origin}/suppliers/bloom-studio#photo-01jfeed000000000000000001`))
    expect(await within(viewer).findByText('Link copied')).toBeInTheDocument()
  })

  it('Copy link says it failed when the clipboard refuses', async () => {
    clipboardWriteText.mockRejectedValueOnce(new Error('denied'))
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Copy link' }))
    expect(await within(viewer).findByText('Copy failed')).toBeInTheDocument()
    expect(within(viewer).queryByText('Link copied')).toBeNull()
  })

  it('Copy link says it failed when there is no clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Copy link' }))
    expect(await within(viewer).findByText('Copy failed')).toBeInTheDocument()
  })

  it('Next moves to the next feed photo and its supplier', async () => {
    const { viewer } = await openFirst()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    expect(await screen.findByRole('dialog', { name: 'Photo by Lens Co' })).toBeInTheDocument()
  })

  it('locks page scroll while open and the round Close button closes it', async () => {
    const { viewer } = await openFirst()
    expect(document.body.style.overflow).toBe('hidden')
    await userEvent.click(within(viewer).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: /Photo by/ })).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('photo actions sit on the photo', async () => {
    const { viewer } = await openFirst()
    const stage = within(viewer).getByRole('img', { name: 'Garden wedding' }).parentElement as HTMLElement
    expect(within(stage).getByRole('group', { name: 'Photo actions' })).toBeInTheDocument()
  })

  it('Tab stays inside the viewer and wraps around', async () => {
    const { viewer } = await openFirst()
    // Report (WP-2.11) is the last control in the viewer.
    const last = await within(viewer).findByRole('button', { name: 'Report this photo' })
    last.focus()
    await userEvent.tab()
    expect(viewer.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).toBe(within(viewer).getByRole('link', { name: 'Bloom Studio' }))
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(last)
  })

  it('closing returns focus to the photo that opened it', async () => {
    await openFirst()
    await userEvent.keyboard('{Escape}')
    expect(document.activeElement).toBe(screen.getByRole('img', { name: 'Garden wedding' }).closest('a'))
  })

  it('changing the feed (Back, category) closes the viewer instead of showing another photo', async () => {
    const { router } = await openFirst()
    vi.mocked(feed.getFeed).mockResolvedValue({ data: [photo('01jfeed000000000000000003', 'reel-co', 'Reel Co', 'Wedding film still')], meta: { next_cursor: null, per_page: 24 } })
    await router.navigate('/?category=videography')
    await waitFor(() => expect(feed.getFeed).toHaveBeenCalledWith('videography', null, expect.anything()))
    await screen.findByRole('img', { name: 'Wedding film still' })
    expect(screen.queryByRole('dialog', { name: /Photo by/ })).toBeNull()
  })

  it('Escape closes the viewer', async () => {
    await openFirst()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: /Photo by/ })).toBeNull()
  })
})

describe('PhotoViewer under StrictMode', () => {
  it('keeps focus on Close after opening (no focus stolen by the double mount)', async () => {
    const { StrictMode } = await import('react')
    const { render } = await import('@testing-library/react')
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
    const { PhotoViewer } = await import('@/components/public/photo-viewer')
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(bloom)
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const photos = [{ id: 'p1', url: 'https://example.test/a.webp', alt: 'Garden wedding', caption: null, supplier: { slug: 'bloom-studio', name: 'Bloom Studio', category: null } }]
    render(
      <StrictMode>
        <QueryClientProvider client={new QueryClient()}>
          <PhotoViewer photos={photos} index={0} onIndex={() => {}} onClose={() => {}} />
        </QueryClientProvider>
      </StrictMode>,
    )
    const close = await screen.findByRole('button', { name: 'Close' })
    await waitFor(() => expect(document.activeElement).toBe(close))
    opener.remove()
  })
})

// Last: it resets the modules, and a second copy of the Back layers would not know the first one.
describe('a viewer that cannot be downloaded', () => {
  it('says it is opening, and what to do when the viewer cannot be downloaded', async () => {
    vi.resetModules()
    vi.doMock('@/components/public/photo-viewer', () => { throw new Error('offline') })
    try {
      const { PhotoViewer } = await import('@/components/public/on-demand')
      const onClose = vi.fn()
      render(<PhotoViewer photos={[]} index={0} onIndex={() => {}} onClose={onClose} />)
      expect(screen.getByRole('status')).toHaveTextContent('Opening…')
      const dialog = await screen.findByRole('alertdialog', { name: 'This could not be opened' })
      expect(within(dialog).getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
      await userEvent.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(2)
    } finally {
      vi.doUnmock('@/components/public/photo-viewer')
      vi.resetModules()
    }
  })
})
