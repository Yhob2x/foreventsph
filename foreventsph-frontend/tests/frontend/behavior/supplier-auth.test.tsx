import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return {
    ...actual,
    fetchMe: vi.fn(),
    registerSupplier: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    resendVerificationEmail: vi.fn(),
    verifyEmail: vi.fn(),
  }
})

vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const api = vi.mocked(authApi)

describe('supplier registration', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows inline errors and focuses the first invalid field', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/register')

    await user.click(screen.getByRole('button', { name: 'Create supplier account' }))

    expect(await screen.findByText('Enter your full name.')).toBeInTheDocument()
    expect(screen.getByText('Please agree to the Terms of Use and Privacy Notice.')).toBeInTheDocument()
    expect(screen.getByLabelText('Your full name')).toHaveFocus()
    expect(screen.getByLabelText('Your full name')).toHaveAttribute('aria-describedby', 'name-error')
    expect(api.registerSupplier).not.toHaveBeenCalled()
  })

  it('maps API validation errors to fields', async () => {
    const user = userEvent.setup()
    api.registerSupplier.mockRejectedValue(
      new ApiError({
        message: 'The submitted data is invalid.',
        status: 422,
        code: 'VALIDATION_ERROR',
        details: { email: ['An account with this email already exists.'] },
      }),
    )
    renderRoute('/supplier/register')

    await user.type(screen.getByLabelText('Your full name'), 'Test Owner')
    await user.type(screen.getByLabelText('Email address'), 'owner@example.test')
    await user.type(screen.getByLabelText('Business name'), 'Test Supplier')
    await user.type(screen.getByLabelText('Password'), 'long-enough-pass')
    await user.type(screen.getByLabelText('Repeat password'), 'long-enough-pass')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create supplier account' }))

    expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument()
    expect(api.registerSupplier).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'owner@example.test', business_name: 'Test Supplier', accept_terms: true }),
    )
  })

  it('opens the supplier dashboard after registering', async () => {
    const user = userEvent.setup()
    api.registerSupplier.mockResolvedValue(createMe())
    api.fetchMe.mockResolvedValue(createMe())
    renderRoute('/supplier/register')

    await user.type(screen.getByLabelText('Your full name'), 'Test Owner')
    await user.type(screen.getByLabelText('Email address'), 'owner@example.test')
    await user.type(screen.getByLabelText('Business name'), 'Test Supplier')
    await user.type(screen.getByLabelText('Password'), 'long-enough-pass')
    await user.type(screen.getByLabelText('Repeat password'), 'long-enough-pass')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create supplier account' }))

    expect(await screen.findByRole('heading', { name: 'Test Supplier' })).toBeInTheDocument()
    expect(screen.getByText('Draft — not visible to customers')).toBeInTheDocument()
  })
})

describe('supplier sign in and dashboard', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends guests from /supplier to the sign-in page', async () => {
    api.fetchMe.mockResolvedValue(null)
    renderRoute('/supplier')

    expect(await screen.findByRole('heading', { name: 'Sign in to your supplier account' })).toBeInTheDocument()
  })

  it('shows a form-level error for wrong credentials', async () => {
    const user = userEvent.setup()
    api.login.mockRejectedValue(
      new ApiError({
        message: 'The submitted data is invalid.',
        status: 422,
        code: 'VALIDATION_ERROR',
        details: { email: ['These credentials do not match our records.'] },
      }),
    )
    renderRoute('/supplier/login')

    await user.type(screen.getByLabelText('Email address'), 'owner@example.test')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('These credentials do not match our records.')).toBeInTheDocument()
  })

  it('shows a suspended account message with an error reference', async () => {
    const user = userEvent.setup()
    api.login.mockRejectedValue(
      new ApiError({ message: 'This account is suspended.', status: 403, code: 'ACCOUNT_SUSPENDED', requestId: 'req-123' }),
    )
    renderRoute('/supplier/login')

    await user.type(screen.getByLabelText('Email address'), 'owner@example.test')
    await user.type(screen.getByLabelText('Password'), 'any-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This account is suspended.')
    expect(screen.getByText('Error reference: req-123')).toBeInTheDocument()
  })

  it('lets an unverified supplier resend the verification email and sign out', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(createMe())
    api.resendVerificationEmail.mockResolvedValue('We sent a new verification link.')
    api.logout.mockResolvedValue()
    renderRoute('/supplier')

    await user.click(await screen.findByRole('button', { name: 'Send a new link' }))
    expect(await screen.findByText('We sent a new verification link.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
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
