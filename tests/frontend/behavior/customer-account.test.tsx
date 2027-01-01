import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as feedModule from '@/lib/public/feed'
import { createMe } from '../fixtures/me'
import { renderRoute, renderRouteInApp } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return {
    ...actual,
    fetchMe: vi.fn(),
    googleSignIn: vi.fn(),
    logout: vi.fn(),
    updateAccount: vi.fn(),
    exportAccount: vi.fn(),
    deleteAccount: vi.fn(),
    setInterests: vi.fn(),
  }
})

vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return {
    ...actual,
    listCategories: vi.fn(async () => [
      { slug: 'photography', name: 'Photography', description: null, icon_key: 'camera', published_supplier_count: 1 },
    ]),
    listLocations: vi.fn(async () => []),
  }
})

vi.mock('@/lib/public/feed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/feed')>()
  return { ...actual, getFeed: vi.fn(async () => ({ data: [], meta: { next_cursor: null, per_page: 24 } })) }
})

// Stands in for the Google Identity Services button: clicking it yields an ID token.
vi.mock('@/components/auth/google-sign-in-button', () => ({
  GoogleSignInButton: ({ onCredential }: { onCredential: (credential: string) => void }) => (
    <button type="button" onClick={() => onCredential('google-token')}>
      Continue with Google
    </button>
  ),
}))

vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const api = vi.mocked(authApi)
const feedApi = vi.mocked(feedModule)
const registrationRequired = new ApiError({
  message: 'Accept the Terms.',
  status: 422,
  code: 'REGISTRATION_REQUIRED',
  details: { name: 'Test Customer', email: 'customer@example.test' },
})
const customer = createMe({ name: 'Test Customer', email: 'customer@example.test', roles: ['customer'], suppliers: [] })

describe('work beside the sign-in (WP-9.46)', () => {
  const page = (data: unknown[]) => ({ data, meta: { next_cursor: null, per_page: 1 } }) as never
  const work = { id: '01jfeed000000000000000001', caption: null, alt_text: null, image: { url: '/card.webp', large_url: '/large.webp', width: 800, height: 600 }, supplier: { slug: 'sample-lens', name: 'Sample Lens', logo_url: null, category: null } }
  const wide = (matches: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches && query.includes('min-width'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  beforeEach(() => {
    vi.clearAllMocks()
    api.fetchMe.mockResolvedValue(null)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows the newest work with its maker while there is no admin pick', async () => {
    wide(true)
    feedApi.getFeed.mockResolvedValueOnce(page([work])) // the shared setup has no picks
    renderRoute('/sign-in')
    expect(await screen.findByText('Sample Lens')).toBeInTheDocument()
    expect(feedApi.getFeed).toHaveBeenCalledWith('', null, { perPage: 1 })
  })

  it('suppliers get the same card, with the way back for customers', async () => {
    wide(true)
    feedApi.getFeed.mockResolvedValueOnce(page([work]))
    renderRoute('/supplier/login')
    expect(await screen.findByText('Sample Lens')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in as a customer' })).toHaveAttribute('href', '/sign-in')
  })

  it('loads no photo on a small screen, and still signs in', async () => {
    wide(false)
    renderRoute('/sign-in')
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in as a supplier' })).toHaveAttribute('href', '/supplier/login')
    expect(feedApi.getFeed).not.toHaveBeenCalled()
  })
})

describe('customer accounts (WP-2.1)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('new planner: account card, role choice, topics, then the For you feed', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(null)
    api.googleSignIn.mockRejectedValueOnce(registrationRequired).mockResolvedValueOnce(customer)
    api.setInterests.mockResolvedValue({ ...customer, interests: ['photography'] })
    renderRoute('/sign-in')

    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByRole('heading', { name: 'Welcome to foreventsPh' })).toBeInTheDocument()
    expect(screen.getByText('Signed in with Google as customer@example.test')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Please agree to the Terms of Use and Privacy Notice.')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    await user.click(await screen.findByRole('button', { name: /I’m planning an event/ }))
    await waitFor(() =>
      expect(api.googleSignIn).toHaveBeenLastCalledWith({ credential: 'google-token', account_type: 'customer', accept_terms: true }),
    )

    expect(await screen.findByRole('heading', { name: 'What are you planning?' })).toBeInTheDocument()
    const show = screen.getByRole('button', { name: 'Show my feed' })
    expect(show).toBeDisabled()
    await user.click(await screen.findByRole('button', { name: /Photography/ }))
    // The only call is the photo beside the sign-in: the tiles' photos come with the categories.
    expect(feedApi.getFeed.mock.calls).toEqual([['', null, { perPage: 1 }]])
    await user.click(show)
    await waitFor(() => expect(api.setInterests).toHaveBeenCalledWith(['photography']))
    expect(await screen.findByRole('link', { name: 'For you' })).toHaveAttribute('aria-current', 'true')
    expect(feedApi.getFeed).toHaveBeenLastCalledWith('', null, { followed: ['photography'], filters: {} })
  })

  it('new planner who tapped Save goes back to that profile after topics, also when skipping', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(null)
    api.googleSignIn.mockRejectedValueOnce(registrationRequired).mockResolvedValueOnce(customer)
    api.setInterests.mockResolvedValue({ ...customer, interests: ['photography'] })
    const back = '/suppliers/bloom-studio?save=1'
    const { router } = renderRoute(`/sign-in?redirect=${encodeURIComponent(back)}`)

    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await user.click(await screen.findByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await user.click(await screen.findByRole('button', { name: /I’m planning an event/ }))

    expect(await screen.findByRole('heading', { name: 'What are you planning?' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', back))
    await user.click(await screen.findByRole('button', { name: /Photography/ }))
    await user.click(screen.getByRole('button', { name: 'Show my feed' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/suppliers/bloom-studio'))
  })

  it('topics never redirect outside the customer area', async () => {
    api.fetchMe.mockResolvedValue(customer)
    renderRoute('/topics?welcome=1&redirect=%2F%2Fevil.example')
    expect(await screen.findByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', '/')
  })

  it('new supplier who also plans events names the business and gets both roles', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(null)
    const both = createMe({ roles: ['customer', 'supplier'] })
    api.googleSignIn.mockRejectedValueOnce(registrationRequired).mockResolvedValue(both)
    renderRoute('/sign-in')

    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await user.click(await screen.findByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await user.click(await screen.findByRole('button', { name: /I’ll do both/ }))
    // A wrong pick is not a dead end: Back returns to the choice.
    await user.click(await screen.findByRole('button', { name: 'Back' }))
    await user.click(await screen.findByRole('button', { name: /I’ll do both/ }))
    await user.type(await screen.findByLabelText('Business name'), 'Sample Lights')
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(api.googleSignIn).toHaveBeenCalledWith({ credential: 'google-token', account_type: 'supplier', business_name: 'Sample Lights', accept_terms: true }),
    )
    await waitFor(() => expect(api.googleSignIn).toHaveBeenLastCalledWith({ credential: 'google-token', account_type: 'customer' }))
  })

  it('a new business that came from a plan invitation goes back to it', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(null)
    api.googleSignIn.mockRejectedValueOnce(registrationRequired).mockResolvedValue(createMe())
    const invite = `/event-plans/invite/${'a'.repeat(48)}`
    renderRoute(`/sign-in?redirect=${encodeURIComponent(invite)}`)
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await user.click(await screen.findByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await user.click(await screen.findByRole('button', { name: /I run an event business/ }))
    await user.type(await screen.findByLabelText('Business name'), 'Sample Lights')
    api.fetchMe.mockResolvedValue(createMe())
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', invite)
  })

  it('a new business from any other page starts with its profile', async () => {
    api.fetchMe.mockResolvedValue(createMe())
    renderRoute('/supplier/welcome?redirect=%2Fadmin')
    expect(await screen.findByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', '/supplier/profile')
  })

  it('guests see a Sign in link to the customer sign-in page', async () => {
    api.fetchMe.mockResolvedValue(null)
    renderRoute('/about')

    const links = await screen.findAllByRole('link', { name: 'Sign in' })
    for (const link of links) expect(link).toHaveAttribute('href', '/sign-in')
  })

  // Guests are sent from /account to sign-in by the server (tests/Feature/PageRoutesTest.php).

  it('customer edits the profile and deletes the account after confirming', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(customer)
    api.updateAccount.mockResolvedValue({ ...customer, mobile_number: '09171234567' })
    api.deleteAccount.mockResolvedValue()
    renderRoute('/account')

    const mobile = await screen.findByLabelText('Mobile number (optional)')
    await user.type(mobile, '123')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Enter a Philippine mobile number, like 09171234567.')).toBeInTheDocument()
    expect(api.updateAccount).not.toHaveBeenCalled()

    await user.clear(mobile)
    await user.type(mobile, '0917 123 4567')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.updateAccount).toHaveBeenCalledWith({ name: 'Test Customer', mobile_number: '0917 123 4567' }))

    await user.click(screen.getByRole('button', { name: 'Delete my account' }))
    expect(api.deleteAccount).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Delete account' }))
    await waitFor(() => expect(api.deleteAccount).toHaveBeenCalled())
  })

  it('supplier members are told to contact support instead of deleting', async () => {
    api.fetchMe.mockResolvedValue(createMe())
    renderRoute('/account')

    expect(await screen.findByText(/This account manages a supplier business/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete my account' })).not.toBeInTheDocument()
  })
})

describe('another tab changes who is signed in', () => {
  const other = createMe({ id: '01jfakeuser000000000000002', name: 'Second Customer', email: 'second@example.test', mobile_number: null, roles: ['customer'], suppliers: [], interests: [] })
  const backToTab = () => fireEvent(window, new Event('visibilitychange'))
  beforeEach(() => vi.clearAllMocks())

  it('checks at once on return and never leaves the first person in the profile form', async () => {
    api.fetchMe.mockResolvedValue({ ...customer, mobile_number: '09170000001' })
    renderRouteInApp('/account')
    expect(await screen.findByDisplayValue('09170000001')).toBeInTheDocument()

    api.fetchMe.mockResolvedValue(other)
    backToTab()
    expect(await screen.findByDisplayValue('Second Customer')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('09170000001')).not.toBeInTheDocument()
  })

  it('starts the topics again for the second person, and says so when nobody is signed in', async () => {
    api.fetchMe.mockResolvedValue({ ...customer, interests: ['photography'] })
    renderRouteInApp('/topics')
    expect(await screen.findByRole('button', { name: /Photography/, pressed: true })).toBeInTheDocument()

    api.fetchMe.mockResolvedValue(other)
    backToTab()
    expect(await screen.findByRole('button', { name: /Photography/, pressed: false })).toBeInTheDocument()

    api.fetchMe.mockResolvedValue(null)
    backToTab()
    const signedOut = await screen.findByText(/You are signed out/)
    expect(within(signedOut).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?redirect=%2Ftopics')
  })
})
