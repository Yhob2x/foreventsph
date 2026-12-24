import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as reviewApi from '@/lib/admin/review-api'
import * as discovery from '@/lib/public/discovery'
import * as spotlightApi from '@/lib/public/spotlight'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), listSuppliers: vi.fn() }))
vi.mock('@/lib/public/spotlight', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/spotlight')>()), getSpotlight: vi.fn() }))
vi.mock('@/lib/public/feed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/public/feed')>()), getFeed: vi.fn(async () => ({ data: [], meta: { next_cursor: null, per_page: 24 } })),
}))
vi.mock('@/lib/public/best-of', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/public/best-of')>()), getBestOf: vi.fn(async () => ({ data: [], meta: { next_cursor: null, per_page: 24 } })),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []), listEventTypes: vi.fn(async () => []),
}))
vi.mock('@/lib/system/health', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/system/health')>()), fetchHealth: vi.fn(() => new Promise(() => {})) }))
vi.mock('@/lib/admin/review-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/review-api')>()), listSpotlight: vi.fn(), createSpotlight: vi.fn(), endSpotlight: vi.fn(),
}))

const card = (slug: string, name: string) => discovery.supplierSchema.parse({ slug, name, categories: [{ slug: 'photography', name: 'Photography' }], contact: {} })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(discovery.listSuppliers).mockResolvedValue({ data: [card('bloom-studio', 'Bloom Studio')], meta: { current_page: 1, last_page: 1, per_page: 12, total: 1 } } as never)
  vi.mocked(spotlightApi.getSpotlight).mockResolvedValue([{ kind: 'supplier_of_the_week', label: 'Supplier of the week', supplier: card('lens-studio', 'Lens Studio') }])
})

describe("Editor's picks", () => {
  it('shows labeled picks above the unfiltered supplier list, apart from the results', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    renderRoute('/?view=suppliers')

    const strip = await screen.findByRole('region', { name: "Editor's picks" })
    expect(within(strip).getByText('Supplier of the week')).toBeInTheDocument()
    expect(within(strip).getByRole('link', { name: 'Lens Studio' })).toBeInTheDocument()
    expect(strip).toHaveTextContent('Never paid for, and not a quality guarantee.')
    expect(screen.getByRole('status')).toHaveTextContent('1 supplier found')
  })

  it('stays out of a search', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    renderRoute('/?view=suppliers&q=bloom')

    expect(await screen.findByRole('link', { name: 'Bloom Studio' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: "Editor's picks" })).not.toBeInTheDocument()
  })

  it('lets an admin schedule a pick with a reason', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
    vi.mocked(reviewApi.listSpotlight).mockResolvedValue([])
    renderRoute('/admin/best-of')

    const section = await screen.findByRole('region', { name: 'Supplier spotlight' })
    expect(await within(section).findByText('No spotlight picks are live or scheduled.')).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Schedule' })).toBeDisabled()
  })

  it('ends a pick only with a reason', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
    const pick = { id: '01jpick000000000000000001', supplier: { name: 'Lens Studio', slug: 'lens-studio' }, kind: 'supplier_of_the_week' as const, label: 'Supplier of the week', starts_at: '2026-12-20T00:00:00Z', ends_at: '2026-12-31T00:00:00Z', showing: false }
    vi.mocked(reviewApi.listSpotlight).mockResolvedValue([pick])
    vi.mocked(reviewApi.endSpotlight).mockResolvedValue(pick)
    renderRoute('/admin/best-of')

    expect(await screen.findByText('Not showing')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'End spotlight of Lens Studio' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/Reason/), 'Supplier asked to stop.')
    await user.click(within(dialog).getByRole('button', { name: 'End now' }))
    await waitFor(() => expect(reviewApi.endSpotlight).toHaveBeenCalledWith(pick.id, 'Supplier asked to stop.'))
  })
})
