import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth/api')>()),
  fetchMe: vi.fn(), login: vi.fn(), submitSignInCode: vi.fn(), startTwoFactorSetup: vi.fn(), confirmTwoFactorSetup: vi.fn(),
}))

const auth = vi.mocked(authApi)
const root = createMe({ name: 'Test Root', roles: ['super_admin'], suppliers: [] })
const refused = (status: number, code: string, message: string) =>
  new ApiError({ message, status, code, details: status === 422 ? { code: [message] } : null })

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(null)
})

async function enterPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Email address'), 'root@example.test')
  await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('second sign-in step of a super admin (WP-9.6)', () => {
  it('asks for the code after the password, says when it is wrong, and then opens the page asked for', async () => {
    const user = userEvent.setup()
    auth.login.mockResolvedValue(null)
    auth.submitSignInCode.mockRejectedValueOnce(refused(422, 'VALIDATION_FAILED', 'That code is not right.')).mockResolvedValue(root)
    const { router } = renderRoute('/admin/login?redirect=%2Fadmin%2Fplans')
    await enterPassword(user)

    const code = await screen.findByLabelText('Code')
    expect(code).toHaveFocus()
    expect(router.state.location.pathname).toBe('/admin/login')
    await user.type(code, '000000')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('That code is not right.')).toBeInTheDocument()
    expect(code).toHaveAttribute('aria-invalid', 'true')

    await user.clear(code)
    await user.type(code, '123456{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/plans'))
    expect(auth.submitSignInCode).toHaveBeenLastCalledWith('123456')
  })

  it('goes back to the password, and says why, when the sign-in took too long', async () => {
    const user = userEvent.setup()
    auth.login.mockResolvedValue(null)
    auth.submitSignInCode.mockRejectedValue(refused(409, 'SIGN_IN_EXPIRED', 'Your sign-in expired. Enter your email and password again.'))
    renderRoute('/admin/login')
    await enterPassword(user)
    await user.type(await screen.findByLabelText('Code'), '123456{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('Your sign-in expired.')
    expect(screen.getByLabelText('Email address')).toBeInTheDocument()
  })

  it('sets it up with a code from the app and shows the recovery codes once', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue(root)
    auth.startTwoFactorSetup.mockResolvedValue({ secret: 'ABCDEFGHIJKLMNOP', qr_svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' })
    auth.confirmTwoFactorSetup.mockRejectedValueOnce(refused(422, 'VALIDATION_FAILED', 'That code is not right.')).mockResolvedValue(['aaaaa-11111', 'bbbbb-22222'])
    renderRoute('/admin/two-factor')
    // Not in the admin area yet: its menu would lead back here.
    expect(screen.queryByRole('link', { name: 'Plans' })).not.toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'I have the app, continue' }))
    expect(await screen.findByAltText(/QR code/)).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg\+xml,%3Csvg/))
    expect(screen.getByText('ABCD EFGH IJKL MNOP')).toBeInTheDocument()

    await user.type(screen.getByLabelText('6-digit code'), '000000{Enter}')
    expect(await screen.findByText('That code is not right.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Turn on' }))

    expect(await screen.findByRole('heading', { name: 'Save your recovery codes' })).toHaveFocus()
    expect(screen.getByText('aaaaa-11111')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'I saved them, open the admin area' })).toHaveAttribute('href', '/admin')
  })
})
