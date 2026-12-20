import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return {
    ...actual,
    fetchMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    submitTwoFactorCode: vi.fn(),
    startTwoFactorSetup: vi.fn(),
    confirmTwoFactorSetup: vi.fn(),
  }
})

const auth = vi.mocked(authApi)
const admin = createMe({ name: 'Test Admin', email: 'admin@example.test', email_verified: true, roles: ['admin'], suppliers: [] })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('admin two-factor sign-in', () => {
  it('asks for the authenticator code after the password and then signs in', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue(null)
    auth.login.mockResolvedValue({ two_factor_required: true })
    auth.submitTwoFactorCode.mockResolvedValue({ ...admin, two_factor_enabled: true })
    const { router } = renderRoute('/admin/login')

    await user.type(await screen.findByLabelText('Email address'), 'admin@example.test')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    await user.type(await screen.findByLabelText('Authentication code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))

    await waitFor(() => expect(auth.submitTwoFactorCode).toHaveBeenCalledWith('123456'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'))
  })

  it('sends an admin who must set it up to the setup page and shows recovery codes once confirmed', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue({ ...admin, two_factor_setup_required: true })
    auth.startTwoFactorSetup.mockResolvedValue({ secret: 'ABCDEFGHIJKLMNOP', otpauth_url: 'otpauth://totp/foreventsPh:admin%40example.test?secret=ABCDEFGHIJKLMNOP&issuer=foreventsPh' })
    auth.confirmTwoFactorSetup.mockResolvedValue(['aaaaa-bbbbb', 'ccccc-ddddd'])
    const { router } = renderRoute('/admin/verifications')

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/two-factor'))
    expect(await screen.findByText('Set up two-factor sign-in to use the admin area.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Start setup' }))
    expect(await screen.findByAltText(/QR code for adding foreventsPh/)).toBeInTheDocument()
    expect(screen.getByText('ABCD EFGH IJKL MNOP')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Authentication code'), '654321')
    await user.click(screen.getByRole('button', { name: 'Turn on two-factor sign-in' }))

    await waitFor(() => expect(auth.confirmTwoFactorSetup).toHaveBeenCalledWith('654321'))
    expect(await screen.findByText('aaaaa-bbbbb')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'I saved them, continue' })).toHaveAttribute('href', '/admin')
  })
})
