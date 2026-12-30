import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as usersApi from '@/lib/admin/users-api'
import * as authApi from '@/lib/auth/api'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/users-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/users-api')>()), listUsers: vi.fn(), getUser: vi.fn(), changeUserStatus: vi.fn(),
}))

const api = vi.mocked(usersApi)
const row: usersApi.AdminUser = {
  id: '01juser0000000000000000001', name: 'Test Customer', email: 'customer@example.test', roles: ['customer'], status: 'active',
  created_at: '2026-12-01T00:00:00Z', last_login_at: null, can_change_status: true,
}
const detail: usersApi.AdminUserDetail = { ...row, businesses: [], inquiries_count: 7, event_requests_count: 0, history: [] }
const page = (data: usersApi.AdminUser[]) => ({ data, meta: { current_page: 1, last_page: 1, per_page: 20, total: data.length } })

beforeEach(() => {
  dismissToast()
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
  api.listUsers.mockResolvedValue(page([row]))
  api.getUser.mockResolvedValue(detail)
})

describe('admin users', () => {
  it('searches and filters, and offers a way back from an empty result', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/users')
    // Lists mask the email; the audited View dialog shows it in full.
    await screen.findByText('c***@example.test')
    expect(screen.queryByText('customer@example.test')).not.toBeInTheDocument()
    expect(api.getUser).not.toHaveBeenCalled()

    api.listUsers.mockResolvedValue(page([]))
    await user.type(screen.getByLabelText('Name or email'), ' ana ')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await user.selectOptions(screen.getByLabelText('Status'), 'suspended')
    await waitFor(() => expect(api.listUsers).toHaveBeenLastCalledWith({ q: 'ana', role: '', status: 'suspended', page: 1 }))

    api.listUsers.mockResolvedValue(page([row]))
    await user.click(await screen.findByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('c***@example.test')).toBeInTheDocument()
    expect(screen.getByLabelText('Name or email')).toHaveValue('')
  })

  it('opens with the filters and page of the address', async () => {
    const user = userEvent.setup()
    api.listUsers.mockResolvedValue({ data: [row], meta: { current_page: 2, last_page: 3, per_page: 20, total: 50 } })
    renderRoute('/admin/users?q=ana&role=customer&page=2')
    await waitFor(() => expect(api.listUsers).toHaveBeenLastCalledWith({ q: 'ana', role: 'customer', status: '', page: 2 }))
    expect(screen.getByLabelText('Name or email')).toHaveValue('ana')
    expect(screen.getByLabelText('Role')).toHaveValue('customer')

    await user.click(await screen.findByRole('button', { name: /next/i }))
    await waitFor(() => expect(api.listUsers).toHaveBeenLastCalledWith({ q: 'ana', role: 'customer', status: '', page: 3 }))
    // A new filter starts at the first page.
    await user.selectOptions(screen.getByLabelText('Status'), 'active')
    await waitFor(() => expect(api.listUsers).toHaveBeenLastCalledWith({ q: 'ana', role: 'customer', status: 'active', page: 1 }))
  })

  it('suspends an account only with a reason', async () => {
    const user = userEvent.setup()
    api.changeUserStatus.mockResolvedValue({ ...detail, status: 'suspended' })
    renderRoute('/admin/users')
    await user.click(await screen.findByRole('button', { name: 'View Test Customer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Test Customer' })
    expect(await within(dialog).findByText('7')).toBeInTheDocument()
    expect(within(dialog).getByText('customer@example.test')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Suspend account' }))

    const confirm = await screen.findByRole('dialog', { name: 'Suspend account' })
    const button = within(confirm).getByRole('button', { name: 'Suspend account' })
    expect(button).toBeDisabled()
    await user.type(within(confirm).getByLabelText('Reason'), 'Sent fake inquiries.')
    await user.click(button)

    expect(api.changeUserStatus).toHaveBeenCalledWith(row.id, 'suspend', 'Sent fake inquiries.', false)
    expect(await screen.findByText('Test Customer is suspended.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.getUser).toHaveBeenCalledTimes(1)
  })

  it('can unpublish the businesses of a suspended account in the same step', async () => {
    const user = userEvent.setup()
    api.getUser.mockResolvedValue({ ...detail, businesses: [{ id: '01jbiz', name: 'Lens Studio', slug: 'lens-studio', status: 'published' }] })
    api.changeUserStatus.mockResolvedValue({ ...detail, status: 'suspended' })
    renderRoute('/admin/users')
    await user.click(await screen.findByRole('button', { name: 'View Test Customer' }))
    await user.click(await screen.findByRole('button', { name: 'Suspend account' }))
    const confirm = within(await screen.findByRole('dialog', { name: 'Suspend account' }))
    await user.click(confirm.getByRole('checkbox', { name: /Also unpublish the businesses they own/ }))
    await user.type(confirm.getByLabelText('Reason'), 'Sent fake inquiries.')
    await user.click(confirm.getByRole('button', { name: 'Suspend account' }))
    expect(api.changeUserStatus).toHaveBeenCalledWith(row.id, 'suspend', 'Sent fake inquiries.', true)
  })

  it('links the businesses to Publication review, also from the suspend dialog', async () => {
    const user = userEvent.setup()
    api.getUser.mockResolvedValue({ ...detail, businesses: [{ id: '01jbiz', name: 'Lens Studio', slug: 'lens-studio', status: 'published' }] })
    renderRoute('/admin/users')
    await user.click(await screen.findByRole('button', { name: 'View Test Customer' }))
    expect(await screen.findByRole('link', { name: 'Lens Studio' })).toHaveAttribute('href', '/admin/publication-review?open=01jbiz')
    await user.click(screen.getByRole('button', { name: 'Suspend account' }))
    const confirm = await screen.findByRole('dialog', { name: 'Suspend account' })
    expect(within(confirm).getByRole('link', { name: 'Lens Studio' })).toHaveAttribute('href', '/admin/publication-review?open=01jbiz')
  })

  it('reloads the account after another admin acted first, without turning the open dialog around', async () => {
    const user = userEvent.setup()
    api.getUser.mockResolvedValueOnce(detail).mockResolvedValue({ ...detail, status: 'suspended' })
    api.changeUserStatus.mockRejectedValue(new ApiError({ message: 'This account is suspended, so this action does not apply.', status: 409, code: 'USER_STATUS_CHANGED' }))
    renderRoute('/admin/users')
    await user.click(await screen.findByRole('button', { name: 'View Test Customer' }))
    await user.click(await screen.findByRole('button', { name: 'Suspend account' }))
    const confirm = await screen.findByRole('dialog', { name: 'Suspend account' })
    await user.type(within(confirm).getByLabelText('Reason'), 'Sent fake inquiries.')
    await user.click(within(confirm).getByRole('button', { name: 'Suspend account' }))

    expect(await within(confirm).findByText(/This account is suspended/)).toBeInTheDocument()
    await waitFor(() => expect(api.getUser).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('dialog', { name: 'Suspend account' })).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('button', { name: 'Reinstate account' })).toBeInTheDocument()
  })

  it('has no suspend button for an account this admin may not change', async () => {
    const user = userEvent.setup()
    api.getUser.mockResolvedValue({ ...detail, can_change_status: false })
    renderRoute('/admin/users')
    await user.click(await screen.findByRole('button', { name: 'View Test Customer' }))
    expect(await screen.findByText('Inquiries sent')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Suspend account' })).not.toBeInTheDocument()
  })
})
