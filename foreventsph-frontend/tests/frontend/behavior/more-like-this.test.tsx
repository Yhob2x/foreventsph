import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MoreLikeThis } from '@/components/public/more-like-this'
import { api } from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, api: { ...actual.api, get: vi.fn() } }
})

const get = vi.mocked(api.get)
const item = (id: string, slug: string) => ({
  id,
  caption: 'Garden',
  alt_text: 'Garden wedding',
  image: { url: `https://example.test/${id}.webp`, width: 800, height: 600, large_url: `https://example.test/${id}-l.webp` }, appreciations: 0, views: 0, appreciated: false,
  supplier: { slug, name: 'Other Studio', logo_url: null, category: { slug: 'photography', name: 'Photography' } },
})
const page = (data: unknown[], next: string | null) => ({ data: { data, meta: { next_cursor: next, per_page: 12 } } })

function renderPanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '*', element: <MoreLikeThis category="photography" excludeSlug="bloom-studio" /> }])
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('More Like This', () => {
  beforeEach(() => vi.clearAllMocks())

  it('requests the category feed without this supplier', async () => {
    get.mockResolvedValue(page([], null))
    renderPanel()
    await waitFor(() => expect(get).toHaveBeenCalled())
    expect(get.mock.calls[0][0]).toBe('/portfolio')
    expect(get.mock.calls[0][1]).toMatchObject({ params: { category: 'photography', exclude_supplier: 'bloom-studio', per_page: 12 } })
  })

  it('each photo links to its supplier profile at the photo', async () => {
    get.mockResolvedValue(page([item('01jfake00000000000000000a1', 'other-studio')], null))
    renderPanel()
    const link = await screen.findByRole('link', { name: /Garden wedding/ })
    expect(link).toHaveAttribute('href', '/suppliers/other-studio#photo-01jfake00000000000000000a1')
  })

  it('shows No similar work yet. when empty', async () => {
    get.mockResolvedValue(page([], null))
    renderPanel()
    expect(await screen.findByText('No similar work yet.')).toBeInTheDocument()
  })

  it('Load more fetches the next cursor', async () => {
    get
      .mockResolvedValueOnce(page([item('01jfake00000000000000000a1', 'other-studio')], 'next-1'))
      .mockResolvedValueOnce(page([item('01jfake00000000000000000a2', 'third-studio')], null))
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    expect(get.mock.calls[1][1]).toMatchObject({ params: { cursor: 'next-1' } })
    expect(await screen.findAllByRole('link')).toHaveLength(2)
  })
})
