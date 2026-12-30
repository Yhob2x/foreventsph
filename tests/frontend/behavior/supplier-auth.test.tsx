import { act, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as supplierApiModule from '@/lib/supplier/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return {
    ...actual,
    fetchMe: vi.fn(),
    googleSignIn: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    resendVerificationEmail: vi.fn(),
    verifyEmail: vi.fn(),
  }
})

// Stands in for the Google Identity Services button: clicking it yields an ID token.
vi.mock('@/components/auth/google-sign-in-button', () => ({
  GoogleSignInButton: ({ onCredential }: { onCredential: (credential: string) => void }) => (
    <button type="button" onClick={() => onCredential('google-token')}>
      Continue with Google
    </button>
  ),
}))

vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return {
    ...actual,
    listCategories: vi.fn(async () => [
      { slug: 'photography', name: 'Photography', description: null, icon_key: 'camera', published_supplier_count: 0 },
      { slug: 'catering', name: 'Catering', description: null, icon_key: 'utensils', published_supplier_count: 0 },
    ]),
  }
})

vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, replaceSelection: vi.fn() }
})

vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const api = vi.mocked(authApi)
const supplierApi = vi.mocked(supplierApiModule)

const registrationRequired = new ApiError({
  message: 'Tell us your business name to create your supplier account.',
  status: 422,
  code: 'REGISTRATION_REQUIRED',
  details: { name: 'Test Owner', email: 'owner@example.test' },
})

describe('supplier Google sign-in', () => {
  beforeEach(() => vi.clearAllMocks())

  // Guests are sent from /supplier to the sign-in page by the server (tests/Feature/PageRoutesTest.php).

  it('keeps a signed-in supplier signed in on public pages', async () => {
    api.fetchMe.mockResolvedValue(createMe())
    renderRoute('/about')

    expect(await screen.findByLabelText('Account menu')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('opens the business profile for a returning supplier', async () => {
    const user = userEvent.setup()
    api.googleSignIn.mockResolvedValue(createMe())
    api.fetchMe.mockResolvedValue(createMe())
    const { router } = renderRoute('/supplier/login')

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/supplier/test-supplier'))
    expect(api.googleSignIn).toHaveBeenCalledWith({ credential: 'google-token' })
  })

  it('tells a signed-in customer to use the same Google account', async () => {
    api.fetchMe.mockResolvedValue(createMe({ roles: ['customer'], suppliers: [], email: 'customer@example.test' }))
    renderRoute('/supplier/register')
    expect(await screen.findByText('customer@example.test')).toBeInTheDocument()
    expect(screen.getByText(/Choose the same Google account below/)).toBeInTheDocument()
  })

  it('asks a new supplier for the business name and consent, then creates the account', async () => {
    const user = userEvent.setup()
    api.googleSignIn.mockRejectedValueOnce(registrationRequired).mockResolvedValueOnce(createMe())
    api.fetchMe.mockResolvedValue(createMe())
    renderRoute('/supplier/register')
    expect(screen.getByRole('heading', { name: 'List your business for free' })).toBeInTheDocument()
    expect(screen.getByText('A profile picture and a cover photo')).toBeInTheDocument()
    expect(screen.getByText('The link of your Facebook Page or personal profile')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByText(/Signed in with Google as owner@example.test/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Enter the name of your business.')).toBeInTheDocument()
    expect(screen.getByText('Please agree to the Terms of Use and Privacy Notice.')).toBeInTheDocument()
    expect(api.googleSignIn).toHaveBeenCalledTimes(1)

    await user.type(screen.getByLabelText('Business name'), 'Test Supplier')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('heading', { name: 'What does your business offer?' })).toBeInTheDocument()
    expect(api.googleSignIn).toHaveBeenLastCalledWith({ credential: 'google-token', business_name: 'Test Supplier', accept_terms: true })
  })

  it('saves the picked categories in order and opens the dashboard', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(createMe())
    supplierApi.replaceSelection.mockResolvedValue({ id: createMe().suppliers[0].id } as never)
    renderRoute('/supplier/welcome')

    const continueButton = await screen.findByRole('button', { name: 'Continue to my profile' })
    expect(continueButton).toBeDisabled()

    await user.click(await screen.findByRole('button', { name: /Catering/ }))
    await user.click(screen.getByRole('button', { name: /Photography/ }))
    expect(screen.getByRole('button', { name: /Catering/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('2 selected.')).toBeInTheDocument()

    await user.click(continueButton)
    await waitFor(() =>
      expect(supplierApi.replaceSelection).toHaveBeenCalledWith(createMe().suppliers[0].id, 'categories', ['catering', 'photography']),
    )
  })

  it('shows a suspended account message with an error reference', async () => {
    const user = userEvent.setup()
    api.googleSignIn.mockRejectedValue(
      new ApiError({ message: 'This account is suspended.', status: 403, code: 'ACCOUNT_SUSPENDED', requestId: 'req-123' }),
    )
    renderRoute('/supplier/login')

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This account is suspended.')
    expect(screen.getByText('Error reference: req-123')).toBeInTheDocument()
  })

  it('signs out from the dashboard', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(createMe())
    api.logout.mockResolvedValue()
    renderRoute('/supplier')

    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(api.logout).toHaveBeenCalled())
    expect(await screen.findByRole('heading', { name: 'Sign in to your supplier account' })).toBeInTheDocument()
  })

  it('signing out forgets everything loaded for the account, also what arrives late', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    api.logout.mockResolvedValue()
    const { queryClient } = renderRoute('/about')
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    queryClient.setQueryData(['private'], 'inquiry of the last user')
    // A refresh of the account itself is still under way.
    let arrive: (value: ReturnType<typeof createMe>) => void = () => {}
    api.fetchMe.mockReturnValue(new Promise((resolve) => { arrive = resolve }))
    void queryClient.refetchQueries({ queryKey: authApi.meQueryKey })

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('link', { name: 'For suppliers' })).toBeInTheDocument()
    await act(async () => arrive(createMe({ roles: ['customer'], suppliers: [] })))
    expect(queryClient.getQueryData(['private'])).toBeUndefined()
    expect(queryClient.getQueryData(authApi.meQueryKey)).toBeNull()
  })

  it('a failed sign-out says so and stays signed in', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    api.logout.mockRejectedValue(new ApiError({ message: 'offline', status: null, code: 'NETWORK_ERROR' }))
    const { router, queryClient } = renderRoute('/about')
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    queryClient.setQueryData(['private'], 'still mine')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('You are still signed in.')
    expect(router.state.location.pathname).toBe('/about')
    expect(screen.getByRole('button', { name: 'Account menu' })).toBeInTheDocument()
    expect(queryClient.getQueryData(['private'])).toBe('still mine')
    // The message outlives the menu, so it is not missed on a shared device.
    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent('You are still signed in.')
  })

  it('asks about unsaved work before it signs out', async () => {
    const user = userEvent.setup()
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    api.fetchMe.mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    api.logout.mockResolvedValue()
    renderRoute('/about')
    const editor = renderHook(() => useLeaveWarning(true))
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(api.logout).not.toHaveBeenCalled()

    ask.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('link', { name: 'For suppliers' })).toBeInTheDocument()
    expect(ask).toHaveBeenCalledTimes(2) // once per click: the visit that follows does not ask again
    editor.unmount()
    ask.mockRestore()
  })

  it('a page that needs the account offers to sign in once the session is gone', async () => {
    api.fetchMe.mockResolvedValue(null)
    renderRoute('/account/saved')
    expect(await screen.findByText(/You are signed out\./)).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?redirect=%2Faccount%2Fsaved')
  })

  it('signing in as someone else forgets the data of the user before', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(null)
    api.googleSignIn.mockResolvedValue(createMe())
    const { router, queryClient } = renderRoute('/supplier/login')
    queryClient.setQueryData(['private'], 'of the last user')
    await user.click(screen.getByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/supplier/test-supplier'))
    expect(queryClient.getQueryData(['private'])).toBeUndefined()
  })
})

describe('password reset and email verification', () => {
  beforeEach(() => vi.clearAllMocks())

  it('always shows the same neutral message after requesting a reset link', async () => {
    const user = userEvent.setup()
    api.requestPasswordReset.mockResolvedValue('If an account exists for that email, we sent a link to reset the password.')
    renderRoute('/forgot-password')

    await user.type(screen.getByLabelText('Email address'), 'someone@example.test')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))

    expect(await screen.findByText(/If an account exists for that email/)).toBeInTheDocument()
  })

  it('a new password leads to the admin sign-in, which confirms it and links back to the reset form', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(null)
    api.resetPassword.mockResolvedValue(undefined as never)
    const { router } = renderRoute('/reset-password?token=abc&email=admin%40example.test')
    await user.type(screen.getByLabelText('New password'), 'a-new-password-1')
    await user.type(screen.getByLabelText('Repeat new password'), 'a-new-password-1')
    await user.click(screen.getByRole('button', { name: 'Save new password' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/login'))
    expect(screen.getByText('Your password was changed. Sign in with the new one.')).toHaveAttribute('role', 'status')
    await user.click(screen.getByRole('link', { name: 'Forgot password?' }))
    expect(await screen.findByLabelText('Email address')).toBeInTheDocument()
    expect(screen.getAllByRole('link').some((link) => link.getAttribute('href') === '/admin/login')).toBe(true)
  })

  it('explains an incomplete reset link', () => {
    renderRoute('/reset-password')
    expect(screen.getByRole('heading', { name: 'This reset link is incomplete' })).toBeInTheDocument()
  })

  it('refuses verification links that do not point at the foreventsPh API', () => {
    renderRoute(`/verify-email?verify_url=${encodeURIComponent('https://evil.example/auth/email/verify/x/y')}`)

    expect(screen.getByRole('heading', { name: 'This verification link is not valid' })).toBeInTheDocument()
    expect(api.verifyEmail).not.toHaveBeenCalled()
  })

  it('verifies a trusted link', async () => {
    api.verifyEmail.mockResolvedValue({ message: 'Email verified.', already_verified: false })
    api.fetchMe.mockResolvedValue(null)
    const url = 'http://localhost:8000/api/v1/auth/email/verify/01jfake/abc?expires=1&signature=x'
    renderRoute(`/verify-email?verify_url=${encodeURIComponent(url)}`)

    expect(await screen.findByRole('heading', { name: 'Your email is verified' })).toBeInTheDocument()
    expect(api.verifyEmail).toHaveBeenCalledWith(url)
  })
})
