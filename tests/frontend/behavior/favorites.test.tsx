import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SaveButton } from '@/components/public/save-button'
import * as authApi from '@/lib/auth/api'
import * as favoritesApi from '@/lib/public/favorites'
import { createMe } from '../fixtures/me'
import { router, startTestPages, usePage } from '../support/inertia'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/favorites', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/favorites')>()
  return { ...actual, listFavorites: vi.fn(), saveFavorite: vi.fn(), removeFavorite: vi.fn() }
})

const auth = vi.mocked(authApi)
const favs = vi.mocked(favoritesApi)
const customer = createMe({ roles: ['customer'], suppliers: [] })

function renderButton(slug = 'bloom-studio') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  startTestPages((url) => ({ component: url.startsWith('/sign-in') ? 'sign-in' : 'supplier', url, props: {} }), `/suppliers/${slug}`)
  function Page() {
    const [note, setNote] = useState('')
    return usePage().component === 'sign-in' ? <p>Sign-in page</p> : <><SaveButton slug={slug} variant="block" onNote={setNote} /><p role="status">{note}</p></>
  }
  render(
    <QueryClientProvider client={queryClient}>
      <Page />
    </QueryClientProvider>,
  )
  return router
}

describe('SaveButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    favs.saveFavorite.mockResolvedValue()
    favs.removeFavorite.mockResolvedValue()
  })

  it('shows Saved and aria-pressed when the slug is in favorites', async () => {
    auth.fetchMe.mockResolvedValue(customer)
    favs.listFavorites.mockResolvedValue([{ slug: 'bloom-studio', saved_at: '2026-12-20T00:00:00Z', available: false }])
    renderButton()
    const button = await screen.findByRole('button', { name: 'Saved' })
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })

  it('toggles save and calls PUT then DELETE', async () => {
    auth.fetchMe.mockResolvedValue(customer)
    // Behaves like the server: the list reflects saves and removals.
    const saved = new Set<string>()
    favs.listFavorites.mockImplementation(async () => [...saved].map((slug) => ({ slug, saved_at: null, available: false as const })))
    favs.saveFavorite.mockImplementation(async (slug) => void saved.add(slug))
    favs.removeFavorite.mockImplementation(async (slug) => void saved.delete(slug))
    renderButton()
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(favs.saveFavorite).toHaveBeenCalledWith('bloom-studio'))
    expect(await screen.findByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'Saved' }))
    await waitFor(() => expect(favs.removeFavorite).toHaveBeenCalledWith('bloom-studio'))
    expect(await screen.findByRole('button', { name: 'Save' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('goes back to Save when saving fails before the list ever loaded', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(customer)
    favs.listFavorites.mockRejectedValue(new Error('offline'))
    favs.saveFavorite.mockRejectedValue(new Error('offline'))
    renderButton()
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Not saved. Try again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('does not refetch or flicker while a save and an unsave overlap', async () => {
    auth.fetchMe.mockResolvedValue(customer)
    const saved = new Set<string>()
    favs.listFavorites.mockImplementation(async () => [...saved].map((slug) => ({ slug, saved_at: null, available: false as const })))
    let releasePut = () => {}
    let releaseDelete = () => {}
    favs.saveFavorite.mockImplementation((slug) => new Promise<void>((resolve) => { releasePut = () => { saved.add(slug); resolve() } }))
    favs.removeFavorite.mockImplementation((slug) => new Promise<void>((resolve) => { releaseDelete = () => { saved.delete(slug); resolve() } }))
    renderButton()

    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Saved' }))
    await waitFor(() => expect(favs.removeFavorite).toHaveBeenCalledWith('bloom-studio'))
    const listCalls = favs.listFavorites.mock.calls.length

    // The save finishes first: the list must not refetch the in-between state ("Saved").
    releasePut()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(favs.listFavorites.mock.calls.length).toBe(listCalls)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-pressed', 'false')

    releaseDelete()
    await waitFor(() => expect(favs.listFavorites.mock.calls.length).toBe(listCalls + 1))
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('guest click goes to sign-in with redirect back and save=1', async () => {
    auth.fetchMe.mockResolvedValue(null)
    const router = renderButton()
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sign-in')
    expect(new URLSearchParams(router.state.location.search).get('redirect')).toBe('/suppliers/bloom-studio?save=1')
    expect(favs.saveFavorite).not.toHaveBeenCalled()
  })

  it("renders nothing on the user's own business", async () => {
    auth.fetchMe.mockResolvedValue(createMe())
    favs.listFavorites.mockResolvedValue([])
    renderButton('test-supplier')
    await waitFor(() => expect(auth.fetchMe).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('button')).toBeNull()
  })
})
