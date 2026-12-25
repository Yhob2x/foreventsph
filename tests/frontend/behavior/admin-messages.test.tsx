import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as messagesApi from '@/lib/admin/messages-api'
import { listCategories, listLocations } from '@/lib/taxonomy/public'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(), listLocations: vi.fn() }))
vi.mock('@/lib/admin/messages-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/messages-api')>()),
  searchSuppliers: vi.fn(), countRecipients: vi.fn(), sendSupplierMessage: vi.fn(),
}))

const api = vi.mocked(messagesApi)
const admin = createMe({ name: 'Test Admin', email_verified: true, roles: ['admin'], suppliers: [] })

async function fill(user: ReturnType<typeof userEvent.setup>, audience: string) {
  await user.click(await screen.findByRole('radio', { name: audience }))
  await user.type(screen.getByLabelText('Subject'), 'Verification is open')
  await user.type(screen.getByLabelText('Message'), 'Send us your documents.')
}

describe('Admin Message suppliers', () => {
  beforeEach(() => {
    dismissToast()
    render(<Toaster />)
    vi.mocked(authApi.fetchMe).mockReset().mockResolvedValue(admin)
    api.searchSuppliers.mockReset().mockResolvedValue([])
    api.countRecipients.mockReset().mockResolvedValue(3)
    api.sendSupplierMessage.mockReset().mockResolvedValue(3)
    vi.mocked(listCategories).mockReset().mockResolvedValue([{ slug: 'photography', name: 'Photography' }] as never)
    vi.mocked(listLocations).mockReset().mockResolvedValue([{ slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', psgc_code: null }] as never)
  })

  it('shows the recipient count and sends after confirm', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/messages')
    await fill(user, 'Verified')

    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('This will email 3 people.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm send' })).toHaveFocus()
    expect(api.countRecipients).toHaveBeenCalledWith({ audience: 'verified', supplier: undefined, category: undefined, location: undefined })
    expect(api.sendSupplierMessage).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm send' }))
    expect(await screen.findByText('Queued 3 emails.')).toBeInTheDocument()
    expect(api.sendSupplierMessage).toHaveBeenCalledWith({ audience: 'verified', supplier: undefined, category: undefined, location: undefined, subject: 'Verification is open', body: 'Send us your documents.' })
    expect(screen.getByLabelText('Subject')).toHaveValue('')
  })

  it('narrows a group by category and area', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/messages')
    await fill(user, 'All suppliers')
    await user.selectOptions(await screen.findByLabelText('Category'), 'photography')
    await user.selectOptions(screen.getByLabelText('Area'), 'kabankalan-city')

    await user.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByText('This will email 3 people.')
    expect(api.countRecipients).toHaveBeenCalledWith({ audience: 'all', supplier: undefined, category: 'photography', location: 'kabankalan-city' })
    await user.click(screen.getByRole('button', { name: 'Confirm send' }))
    await waitFor(() => expect(api.sendSupplierMessage).toHaveBeenCalledWith(expect.objectContaining({ category: 'photography', location: 'kabankalan-city' })))
  })

  it('cancel does not send', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/messages')
    await fill(user, 'All suppliers')

    await user.click(screen.getByRole('button', { name: 'Send' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(screen.queryByText('This will email 3 people.')).not.toBeInTheDocument()
    expect(api.sendSupplierMessage).not.toHaveBeenCalled()
  })

  it('cannot send when nobody matches', async () => {
    const user = userEvent.setup()
    api.countRecipients.mockResolvedValue(0)
    renderRoute('/admin/messages')
    await fill(user, 'Verified')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByText('Nobody matches, so there is no one to email.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm send' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('sends to one picked supplier', async () => {
    const user = userEvent.setup()
    api.searchSuppliers.mockResolvedValue([{ id: '01jlens0000000000000000001', slug: 'lens-studio', name: 'Lens Studio' }])
    api.countRecipients.mockResolvedValue(1)
    api.sendSupplierMessage.mockResolvedValue(1)
    renderRoute('/admin/messages')
    await fill(user, 'One supplier')

    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    await user.type(screen.getByLabelText('Find supplier'), 'Lens')
    await user.click(await screen.findByRole('button', { name: 'Lens Studio' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('This will email 1 person.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm send' }))

    await waitFor(() => expect(api.sendSupplierMessage).toHaveBeenCalledWith(expect.objectContaining({ audience: 'supplier', supplier: '01jlens0000000000000000001' })))
  })

  it('shows server field errors', async () => {
    const user = userEvent.setup()
    api.sendSupplierMessage.mockRejectedValueOnce(new ApiError({
      message: 'The submitted data is invalid.', status: 422, code: 'VALIDATION_ERROR',
      details: { subject: ['The subject field must not be greater than 150 characters.'] },
    }))
    renderRoute('/admin/messages')
    await fill(user, 'Profile not submitted')

    await user.click(screen.getByRole('button', { name: 'Send' }))
    await user.click(await screen.findByRole('button', { name: 'Confirm send' }))

    expect(await screen.findByText('The subject field must not be greater than 150 characters.')).toBeInTheDocument()
  })
})
