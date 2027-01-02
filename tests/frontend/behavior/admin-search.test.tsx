import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as searchApi from '@/lib/admin/search-api'
import { ApiError } from '@/lib/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/search-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/search-api')>()),
  getSearchInsights: vi.fn(), listSearchTerms: vi.fn(), saveSearchTerm: vi.fn(async () => {}), deleteSearchTerm: vi.fn(async () => {}),
}))

const none = { value: null, numerator: 0, denominator: 0 }
const report: searchApi.SearchInsights = {
  days: 30, from: '2026-11-26', to: '2026-12-25', searches: 4, with_results: 3, profile_visits: 2, inquiries: 0,
  zero_result_rate: { value: 0.25, numerator: 1, denominator: 4 }, corrected_rate: none, click_rate: { value: 0.5, numerator: 2, denominator: 4 }, inquiry_rate: none,
  speed: { average_ms: 12, p95_ms: null }, popular_terms: [{ label: 'lights', searches: 3, clicked: 2, inquired: 0 }],
  zero_result_terms: [{ label: 'litson', searches: 1 }], corrections: [], trending_terms: [], categories: [], locations: [],
}
const kainan: searchApi.SearchTerm = { id: 7, kind: 'synonym', phrase: 'kainan', means: 'catering', is_active: true }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
  vi.mocked(searchApi.getSearchInsights).mockResolvedValue(report)
  vi.mocked(searchApi.listSearchTerms).mockResolvedValue({ data: [kainan], meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 } })
})

describe('Admin search report (WP-9.8)', () => {
  it('shows recorded figures, and a word nobody found leads to teaching it', async () => {
    const { router } = renderRoute('/admin/search')
    const tile = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement as HTMLElement
    expect(within(await waitFor(() => tile('Without results'))).getByText('25%')).toBeInTheDocument()
    expect(within(tile('Led to a profile visit')).getByText('2 of 4')).toBeInTheDocument()
    expect(within(tile('Led to an inquiry')).getByText('Not enough data')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Add word “litson” to the search words' }))
    expect(router.state.location.pathname).toBe('/admin/search-words')
    expect(await screen.findByLabelText('Customers type')).toHaveValue('litson')
  })
})

describe('Admin search words (WP-9.8)', () => {
  it('adds a word and shows the reason when the search does not know the meaning', async () => {
    vi.mocked(searchApi.saveSearchTerm).mockRejectedValueOnce(new ApiError({ message: 'Invalid', status: 422, code: 'VALIDATION_ERROR', details: { means: ['Use the words of a category.'] } }))
    renderRoute('/admin/search-words')
    await userEvent.click(await screen.findByRole('button', { name: 'Add search word' }))
    const dialog = within(await screen.findByRole('dialog'))
    await userEvent.type(dialog.getByLabelText('Customers type'), 'litson')
    await userEvent.type(dialog.getByLabelText('Meaning'), 'pig')
    await userEvent.click(dialog.getByRole('button', { name: 'Add search word' }))
    expect(await dialog.findByText('Use the words of a category.')).toBeInTheDocument()
    await userEvent.clear(dialog.getByLabelText('Meaning'))
    await userEvent.type(dialog.getByLabelText('Meaning'), 'Catering')
    await userEvent.click(dialog.getByRole('button', { name: 'Add search word' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(searchApi.saveSearchTerm).toHaveBeenLastCalledWith(null, { phrase: 'litson', kind: 'synonym', means: 'Catering' })
  })

  it('switches a word off, and deletes only after asking', async () => {
    renderRoute('/admin/search-words')
    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate kainan' }))
    expect(searchApi.saveSearchTerm).toHaveBeenCalledWith(7, { is_active: false })
    await userEvent.click(screen.getByRole('button', { name: 'Delete kainan' }))
    expect(searchApi.deleteSearchTerm).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete search word' }))
    await waitFor(() => expect(searchApi.deleteSearchTerm).toHaveBeenCalledWith(7))
  })
})
