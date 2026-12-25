import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import * as featured from '@/lib/public/featured'
import { ApiError } from '@/lib/api'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), listSuppliers: vi.fn() }))
vi.mock('@/lib/system/health', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/system/health')>()), fetchHealth: vi.fn(() => new Promise(() => {})) }))

const supplier = (slug: string, name: string) => discovery.supplierSchema.parse({ slug, name, categories: [{ slug: 'photography', name: 'Photography' }], base_location: { slug: 'kabankalan-city', name: 'Kabankalan City' } })
const alpha = supplier('alpha-studio', 'Alpha Studio')
const bloom = supplier('bloom-studio', 'Bloom Studio')
const organicNames = () => screen.getAllByRole('article')
  .filter((card) => !card.closest('section[aria-labelledby="featured-heading"]'))
  .map((card) => within(card).getByRole('heading').textContent)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(null)
  vi.mocked(discovery.listSuppliers).mockResolvedValue({ data: [alpha, bloom], meta: { current_page: 1, last_page: 1, per_page: 12, total: 2 } })
})

describe('featured strip above supplier results', () => {
  it('shows labeled featured suppliers for the current filters and leaves organic results as they are', async () => {
    vi.mocked(featured.getFeatured).mockResolvedValue([{ label: 'Sponsored', place: '01JPLACE', supplier: bloom }])
    renderRoute('/?view=suppliers&category=photography&location=kabankalan-city')

    const strip = await screen.findByRole('region', { name: 'Featured suppliers' })
    expect(within(strip).getByText('Sponsored')).toBeInTheDocument()
    expect(within(strip).getByRole('heading', { name: 'Bloom Studio' })).toBeInTheDocument()
    expect(featured.getFeatured).toHaveBeenCalledWith({ category: 'photography', location: 'kabankalan-city' })
    // Only the paid card marks its visits, so they stay out of the rankings.
    expect(screen.getAllByRole('link', { name: 'Bloom Studio' }).map((link) => link.getAttribute('href'))).toEqual(['/suppliers/bloom-studio?ref=featured&place=01JPLACE', '/suppliers/bloom-studio'])
    // Bloom also keeps its organic place, after Alpha, as the API ordered them.
    expect(organicNames()).toEqual(['Alpha Studio', 'Bloom Studio'])
  })

  it('is hidden when there are none or the request fails', async () => {
    vi.mocked(featured.getFeatured).mockRejectedValue(new ApiError({ message: 'Server error', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/?view=suppliers')
    await screen.findByText('2 suppliers found')
    await waitFor(() => expect(featured.getFeatured).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: 'Featured suppliers' })).not.toBeInTheDocument()
    expect(screen.queryByText('Server error')).not.toBeInTheDocument()
    expect(organicNames()).toEqual(['Alpha Studio', 'Bloom Studio'])
  })
})
