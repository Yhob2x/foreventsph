import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import { isFirstLoad, keepPreviousOf } from '@/lib/keep-previous'
import * as discovery from '@/lib/public/discovery'
import * as featured from '@/lib/public/featured'
import * as spotlight from '@/lib/public/spotlight'
import * as myInquiries from '@/lib/public/my-inquiries'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (original) => ({ ...await original<typeof authApi>(), fetchMe: vi.fn() }))
vi.mock('@/lib/public/discovery', async (original) => ({ ...await original<typeof discovery>(), listSuppliers: vi.fn() }))
vi.mock('@/lib/public/featured', async (original) => ({ ...await original<typeof featured>(), getFeatured: vi.fn() }))
vi.mock('@/lib/public/spotlight', async (original) => ({ ...await original<typeof spotlight>(), getSpotlight: vi.fn() }))
vi.mock('@/lib/public/my-inquiries', async (original) => ({ ...await original<typeof myInquiries>(), listMyInquiries: vi.fn() }))

const serverError = () => new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' })
const suppliers = (total: number) => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: 12, total } }) as never

describe('keeping earlier results on screen', () => {
  it('keeps them for the next page of the same business, never for another business', () => {
    const keep = keepPreviousOf(['inquiries', 'a'])
    expect(keep('old', { queryKey: ['inquiries', 'a', 1] })).toBe('old')
    expect(keep('old', { queryKey: ['inquiries', 'b', 1] })).toBeUndefined()
    expect(keep(undefined)).toBeUndefined()
  })

  it('treats a new filter after an empty list as a first load', () => {
    expect(isFirstLoad({ isPending: false, isPlaceholderData: true, data: { data: [] } })).toBe(true)
    expect(isFirstLoad({ isPending: false, isPlaceholderData: true, data: { data: [1] } })).toBe(false)
    expect(isFirstLoad({ isPending: false, isPlaceholderData: false, data: { data: [] } })).toBe(false)
  })
})

describe('loading that fails or hangs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    vi.mocked(featured.getFeatured).mockResolvedValue([])
    vi.mocked(spotlight.getSpotlight).mockResolvedValue([])
  })

  it.each(['/account/inquiries', '/supplier/test-supplier'])('asks once when the account cannot load, then waits for the reader: %s', async (path) => {
    vi.mocked(authApi.fetchMe).mockRejectedValue(serverError())
    renderRoute(path)
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error.')
    const asked = vi.mocked(authApi.fetchMe).mock.calls.length
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(authApi.fetchMe).toHaveBeenCalledTimes(asked)
  })

  it('shows the supplier results when the strips above them never answer', async () => {
    vi.mocked(featured.getFeatured).mockReturnValue(new Promise(() => {}))
    vi.mocked(discovery.listSuppliers).mockResolvedValue(suppliers(2))
    renderRoute('/?view=suppliers')
    expect(await screen.findByText('2 suppliers found', {}, { timeout: 2000 })).toBeInTheDocument()
  })

  it('keeps the results, marked busy, while a new sort loads', async () => {
    vi.mocked(discovery.listSuppliers).mockResolvedValueOnce(suppliers(2)).mockReturnValue(new Promise(() => {}))
    renderRoute('/?view=suppliers')
    await screen.findByText('2 suppliers found')
    await userEvent.click(screen.getByRole('combobox', { name: 'Sort' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Price: low to high' }))
    await waitFor(() => expect(screen.getByText('2 suppliers found').closest('[aria-busy=true]')).not.toBeNull())
  })
})
