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
    googleSignIn: vi.fn(),
    logout: vi.fn(),
    updateAccount: vi.fn(),
    exportAccount: vi.fn(),
    deleteAccount: vi.fn(),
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

vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const api = vi.mocked(authApi)
const customer = createMe({ name: 'Test Customer', email: 'customer@example.test', roles: ['customer'], suppliers: [] })

describe('customer accounts (WP-2.1)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('first sign-in asks for consent, then creates a customer account', async () => {
    const user = userEvent.setup()
    api.fetchMe.mockResolvedValue(null)
    api.googleSignIn
      .mockRejectedValueOnce(new ApiError({ message: 'Accept the Terms.', status: 422, code: 'REGISTRATION_REQUIRED', details: { name: 'Test Customer', email: 'customer@example.test' } }))
      .mockResolvedValueOnce(customer)
    renderRoute('/sign-in?redirect=%2Fabout')

    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByRole('heading', { name: 'Create your foreventsPh account' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Please agree to the Terms of Use and Privacy Notice.')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() =>
      expect(api.googleSignIn).toHaveBeenLastCalledWith({ credential: 'google-token', accept_terms: true, account_type: 'customer' }),
    )
    expect(await screen.findByLabelText('Account menu')).toBeInTheDocument()
  })

  it('guests see a Sign in link to the customer sign-in page', async () => {
    api.fetchMe.mockResolvedValue(null)
    renderRoute('/about')

    const links = await screen.findAllByRole('link', { name: 'Sign in' })
    for (const link of links) expect(link).toHaveAttribute('href', '/sign-in')
  })

  it('sends guests from /account to sign-in', async () => {
    api.fetchMe.mockResolvedValue(null)
    renderRoute('/account')

    expect(await screen.findByRole('heading', { name: 'Sign in to foreventsPh' })).toBeInTheDocument()
  })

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
