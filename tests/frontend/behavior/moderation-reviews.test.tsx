import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as reviewRequests from '@/lib/admin/review-requests-api'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as moderation from '@/lib/moderation'
import * as supplierApi from '@/lib/supplier/api'
import * as portfolioApi from '@/lib/supplier/portfolio-api'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(), googleSignIn: vi.fn() }))
vi.mock('@/components/auth/google-sign-in-button', () => ({
  GoogleSignInButton: ({ onCredential }: { onCredential: (credential: string) => void }) => <button type="button" onClick={() => onCredential('google-token')}>Continue with Google</button>,
}))
vi.mock('@/lib/moderation', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/moderation')>()), askAccountReview: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn(), getInquiries: vi.fn(), getLeads: vi.fn(), askBusinessReview: vi.fn(),
}))
vi.mock('@/lib/admin/review-requests-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/review-requests-api')>()), listReviewRequests: vi.fn(), refuseReviewRequest: vi.fn(async () => {}),
}))

vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []),
}))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []), getAlbums: vi.fn(async () => []),
}))

const api = vi.mocked(supplierApi)
const none = { data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } }
const decision: moderation.Decision = {
  id: '01jdecision000000000000001', type: 'business_suspended', about: null, photo_id: null, reason: 'Photos are from another business.',
  decided_at: '2026-12-24T10:00:00+08:00', can_ask_review: true, review: null,
}
const asked = { ...decision, can_ask_review: false, review: { message: 'These are our own photos.', sent_at: '2026-12-24T12:00:00+08:00', answer: null, answered_at: null } }

beforeEach(() => {
  dismissToast()
  render(<Toaster />)
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  api.getEntitlements.mockResolvedValue(createEntitlements())
  api.getInquiries.mockResolvedValue(none)
  api.getLeads.mockResolvedValue(none)
})

describe('decisions and review requests (O-05)', () => {
  it('shows the owner why the business is suspended and sends one review request', async () => {
    const user = userEvent.setup()
    api.getBusiness.mockResolvedValue(createBusiness({ status: 'suspended', decisions: [decision] }))
    api.askBusinessReview.mockResolvedValue(createBusiness({ status: 'suspended', decisions: [asked] }))
    renderRoute('/supplier/test-supplier/dashboard')

    await screen.findByText('Photos are from another business.')
    const card = screen.getByRole('article', { name: 'Your business is suspended' })
    expect(card).toHaveTextContent('Reason: Photos are from another business.')
    // Not said a second time under "What's next".
    expect(await screen.findByText(/Nothing is waiting for you/)).toBeInTheDocument()

    await user.click(within(card).getByRole('button', { name: 'Ask for a review' }))
    expect(within(card).getByLabelText('Why should we look again?')).toHaveFocus()
    expect(within(card).getByRole('button', { name: 'Send request' })).toBeDisabled()
    await user.type(within(card).getByLabelText('Why should we look again?'), 'These are our own photos.')
    api.getBusiness.mockResolvedValue(createBusiness({ status: 'suspended', decisions: [asked] }))
    await user.click(within(card).getByRole('button', { name: 'Send request' }))
    expect(api.askBusinessReview).toHaveBeenCalledWith('01jfake0000000000000000001', decision.id, 'These are our own photos.')
    expect(await screen.findByText(/An admin will look at it again/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for a review' })).not.toBeInTheDocument()
  })

  it('shows an editor the reason and the answer, but not the request button', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({
      role: 'editor',
      decisions: [{ ...decision, type: 'badge_removed', about: 'Active' }, { ...asked, id: 'x', review: { ...asked.review, answer: 'We checked with the photographer.', answered_at: '2026-12-25T10:00:00+08:00' } }],
    }))
    renderRoute('/supplier/test-supplier/dashboard')
    await screen.findByText(/Only the owner can ask/)
    expect(screen.getByRole('article', { name: 'Badge removed: Active' })).toHaveTextContent('Only the owner can ask for a review.')
    expect(screen.getByText(/We checked with the photographer/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for a review' })).not.toBeInTheDocument()
  })

  it('shows the reason on the removed photo itself', async () => {
    const photo: portfolioApi.PortfolioItem = {
      id: '01jphoto', type: 'image', video: null, album: null, caption: null, alt_text: null, visibility: 'visible', moderation_status: 'removed',
      sort_order: 0, processing_status: 'ready', size_bytes: 1000, image: {}, created_at: null,
    }
    vi.mocked(portfolioApi.getPortfolio).mockResolvedValue([photo, { ...photo, id: '01jother' }])
    api.getBusiness.mockResolvedValue(createBusiness({ status: 'published', decisions: [{ ...decision, type: 'photo_removed', about: 'uploaded 1 Dec 2026, 10:30 AM', photo_id: '01jphoto', reason: 'Copied photo.' }] }))
    renderRoute('/supplier/test-supplier/photos')
    expect(await screen.findByText(/Reason: Copied photo\./)).toBeInTheDocument()
    expect(screen.getAllByText('Removed by foreventsPh and not shown publicly.')).toHaveLength(2)
    expect(screen.getAllByText(/Reason: /)).toHaveLength(1)
    // The status line has nothing to explain: the business itself is published.
    expect(screen.queryByRole('link', { name: 'See the reason' })).not.toBeInTheDocument()
  })

  it.each(['/supplier/login', '/sign-in'])('tells a suspended person why at %s and takes their request there', async (path) => {
    const user = userEvent.setup()
    const account = { ...decision, type: 'account_suspended', reason: 'Sent fake inquiries.' }
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(authApi.googleSignIn).mockRejectedValue(new ApiError({
      message: 'This account is suspended. You can read why below.', status: 403, code: 'ACCOUNT_SUSPENDED',
      details: { decision: account, review_url: '/api/v1/account-reviews/x?expires=1&signature=s' },
    }))
    vi.mocked(moderation.askAccountReview).mockResolvedValue({ ...asked, type: 'account_suspended' })
    renderRoute(path)
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    const card = await screen.findByRole('article', { name: 'Your account is suspended' })
    expect(card).toHaveTextContent('Sent fake inquiries.')
    await user.click(within(card).getByRole('button', { name: 'Ask for a review' }))
    await user.type(within(card).getByLabelText('Why should we look again?'), 'These are our own photos.')
    await user.click(within(card).getByRole('button', { name: 'Send request' }))
    expect(moderation.askAccountReview).toHaveBeenCalledWith('/api/v1/account-reviews/x?expires=1&signature=s', 'These are our own photos.')
    expect(await within(card).findByText(/An admin will look at it again/)).toBeInTheDocument()
  })

  it('lets an admin open where to undo a decision, or keep it with an answer', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
    const request = { id: 'r1', type: 'business_suspended', about: null, photo_id: null, reason: decision.reason, decided_at: decision.decided_at, decided_by: 'Ada Admin', message: 'These are our own photos.', sent_at: null, supplier: { id: '01jsupplier', name: 'Bloom Studio' }, user: null }
    vi.mocked(reviewRequests.listReviewRequests).mockResolvedValue({
      data: [request, { ...request, id: 'r3', type: 'photo_removed', about: 'Garden', photo_id: '01jphoto', supplier: { id: '01jother', name: 'Lens House' } }, { ...request, id: 'r2', type: 'account_suspended', supplier: null, user: { id: '01juser', name: 'Ana Cruz' } }], meta: { ...none.meta, total: 3 },
    })
    renderRoute('/admin/review-requests')
    expect(await screen.findByRole('link', { name: 'Open business: Bloom Studio' })).toHaveAttribute('href', '/admin/publication-review?open=01jsupplier')
    expect(screen.getByRole('link', { name: 'Open business: Lens House' })).toHaveAttribute('href', '/admin/publication-review?open=01jother&photo=01jphoto')
    expect(screen.getByRole('link', { name: 'Open Users: Ana Cruz' })).toHaveAttribute('href', '/admin/users?q=01juser')
    await user.click(screen.getByRole('button', { name: 'Keep decision: Bloom Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'Keep decision' })
    await user.type(within(dialog).getByLabelText('Answer'), 'The photos are still online.')
    await user.click(within(dialog).getByRole('button', { name: 'Send answer' }))
    await waitFor(() => expect(reviewRequests.refuseReviewRequest).toHaveBeenCalledWith('r1', 'The photos are still online.'))
    expect(await screen.findByText('Answer sent. The decision stays.')).toBeInTheDocument()
  })
})
