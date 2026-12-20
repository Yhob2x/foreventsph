import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

  it('sends guests from /supplier to the sign-in page', async () => {
    api.fetchMe.mockResolvedValue(null)
    renderRoute('/supplier')

    expect(await screen.findByRole('heading', { name: 'Sign in to your supplier account' })).toBeInTheDocument()
  })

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

  it('asks a new supplier for the business name and consent, then creates the account', async () => {
    const user = userEvent.setup()
    api.googleSignIn.mockRejectedValueOnce(registrationRequired).mockResolvedValueOnce(createMe())
    api.fetchMe.mockResolvedValue(createMe())
    renderRoute('/supplier/register')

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

    const continueButton = await screen.findByRole('button', { name: 'Continue to my dashboard' })
    expect(continueButton).toBeDisabled()

    await user.click(await screen.findByRole('button', { name: /Catering/ }))
    await user.click(screen.getByRole('button', { name: /Photography/ }))
    expect(screen.getByRole('button', { name: /Catering/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('2 selected. Nice work!')).toBeInTheDocument()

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

    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(api.logout).toHaveBeenCalled())
    expect(await screen.findByRole('heading', { name: 'Sign in to your supplier account' })).toBeInTheDocument()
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
