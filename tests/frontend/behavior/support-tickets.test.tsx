import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as admin from '@/lib/admin/support-api'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import { duration } from '@/lib/format/duration'
import * as support from '@/lib/support'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/support', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/support')>()), listMyTickets: vi.fn(), getMyTicket: vi.fn(), openTicket: vi.fn(), replyToTicket: vi.fn() }))
vi.mock('@/lib/admin/support-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/support-api')>()),
  listSupport: vi.fn(), getSupportStats: vi.fn(), getSupportTicket: vi.fn(), replySupport: vi.fn(), noteSupport: vi.fn(), updateSupport: vi.fn(),
}))

const ID = '01jticket00000000000000000'
const at = '2026-12-26T02:00:00+00:00'
const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1 }
const ticket = { id: ID, number: 'FP-ABCD2345', category: 'technical' as const, subject: 'Photos do not load', status: 'waiting_for_customer' as const, unread: 1, created_at: at, last_message_at: at }
const question = { id: 'm1', from: 'person' as const, body: 'They stay grey.', created_at: at, attachments: [{ id: 'f1', file_name: 'screen.png', size_bytes: 2048 }] }
const answer = { id: 'm2', from: 'admin' as const, body: 'Which phone do you use?', created_at: at, attachments: [] }
const row = { id: ID, number: 'FP-ABCD2345', name: 'Bea', user_type: 'customer' as const, category: 'technical' as const, subject: 'Photos do not load', priority: 'high' as const, status: 'open' as const, assigned_admin: null, unread: 1, created_at: at, updated_at: at }
const detail: admin.SupportTicketDetail = {
  ...row, next_statuses: ['in_progress', 'waiting_for_customer', 'resolved'], first_response_at: null, resolved_at: null, closed_at: null, assigned_admin_id: null,
  assignees: [{ id: 'a1', name: 'Ana' }, { id: 'a2', name: 'Ben' }],
  person: { id: 'u1', name: 'Bea', email: 'bea@example.test', status: 'active', joined_at: at, tickets: 1, businesses: [{ id: 's1', name: 'Bloom Studio', status: 'published' }] },
  messages: [{ ...question, is_internal_note: false, sender: 'Bea' }, { ...answer, id: 'n1', body: 'Looks like a cache.', is_internal_note: true, sender: 'Ben' }], has_earlier: false,
  history: [{ action: 'support.status_changed', actor: 'Ana', from: 'new', to: 'open', created_at: at }],
}

beforeEach(() => vi.clearAllMocks())

describe('support tickets of a customer or supplier (WP-9.18)', () => {
  beforeEach(() => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
    vi.mocked(support.listMyTickets).mockResolvedValue({ data: [ticket], meta })
    vi.mocked(support.getMyTicket).mockResolvedValue({ ...ticket, messages: [question, answer], has_earlier: false })
    vi.mocked(support.openTicket).mockResolvedValue(ticket)
    vi.mocked(support.replyToTicket).mockResolvedValue()
  })

  it('lists tickets with their status and new answers', async () => {
    renderRoute('/account/support')
    const link = await screen.findByRole('link', { name: /Photos do not load/ })
    expect(link).toHaveAttribute('href', `/account/support/${ID}`)
    expect(link).toHaveTextContent('New answer')
    expect(link).toHaveTextContent('Waiting for you')
  })

  it('says what is missing, then sends the ticket with its file and opens it', async () => {
    const user = userEvent.setup()
    renderRoute('/account/support/new')
    await user.click(await screen.findByRole('button', { name: 'Send ticket' }))
    expect(await screen.findByText('Choose what this is about.')).toBeInTheDocument()
    expect(screen.getByText('Tell us what happened or what you need.')).toBeInTheDocument()
    expect(support.openTicket).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByLabelText('What is this about?')).toHaveFocus())

    await user.selectOptions(screen.getByLabelText('What is this about?'), 'technical')
    await user.type(screen.getByLabelText('Subject'), 'Photos do not load')
    await user.type(screen.getByLabelText('Description'), 'They stay grey.')
    const file = new File(['x'], 'screen.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText('Files'), file)
    await user.click(screen.getByRole('button', { name: 'Send ticket' }))
    expect(support.openTicket).toHaveBeenCalledWith({ category: 'technical', subject: 'Photos do not load', body: 'They stay grey.' }, [file])
    expect(await screen.findByRole('heading', { name: 'Photos do not load' })).toBeInTheDocument()
  })

  it('refuses a file type or a fourth file before sending', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderRoute('/account/support/new')
    const files = await screen.findByLabelText('Files')
    await user.upload(files, new File(['x'], 'run.exe'))
    expect(screen.getByRole('alert')).toHaveTextContent('run.exe is not a file we can take.')
    await user.upload(files, ['a', 'b', 'c', 'd'].map((name) => new File(['x'], `${name}.png`)))
    expect(screen.getByRole('alert')).toHaveTextContent('Add up to 3 files to one message.')
    expect(within(screen.getByRole('list', { name: 'Files to send' })).getAllByRole('listitem')).toHaveLength(3)
  })

  it('shows the conversation with a file to download, and sends a reply', async () => {
    const user = userEvent.setup()
    renderRoute(`/account/support/${ID}`)
    expect(await screen.findByText('Which phone do you use?')).toBeInTheDocument()
    expect(screen.getByText('· Support team', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download screen.png' })).toHaveAttribute('href', `/api/v1/me/support-tickets/${ID}/attachments/f1`)
    await user.type(screen.getByLabelText('Your message'), 'An old one')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(support.replyToTicket).toHaveBeenCalledWith(ID, 'An old one', [], false)
    await waitFor(() => expect(screen.getByLabelText('Your message')).toHaveValue(''))
  })

  it('opens a resolved ticket again with a message, and takes none on a closed one', async () => {
    vi.mocked(support.getMyTicket).mockResolvedValue({ ...ticket, status: 'resolved', messages: [question], has_earlier: false })
    const user = userEvent.setup()
    const view = renderRoute(`/account/support/${ID}`)
    await user.type(await screen.findByLabelText('Not solved? Tell us what is still wrong'), 'Still grey')
    await user.click(screen.getByRole('button', { name: 'Send and open again' }))
    expect(support.replyToTicket).toHaveBeenCalledWith(ID, 'Still grey', [], true)
    view.unmount()

    vi.mocked(support.getMyTicket).mockResolvedValue({ ...ticket, status: 'closed', messages: [question], has_earlier: false })
    renderRoute(`/account/support/${ID}`)
    expect(await screen.findByText(/Open a new ticket and mention FP-ABCD2345/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('loads older messages above the newest', async () => {
    vi.mocked(support.getMyTicket).mockImplementation(async (_, before) => before
      ? { ...ticket, messages: [{ ...question, id: 'm0', body: 'The very first' }], has_earlier: false }
      : { ...ticket, messages: [question, answer], has_earlier: true })
    const user = userEvent.setup()
    renderRoute(`/account/support/${ID}`)
    await user.click(await screen.findByRole('button', { name: 'Show earlier messages' }))
    await screen.findByText('The very first')
    expect(support.getMyTicket).toHaveBeenLastCalledWith(ID, 'm1')
    expect(within(screen.getByRole('list', { name: 'Messages with foreventsPh' })).getAllByText(/very first|grey|phone/).map((item) => item.textContent)).toEqual(['The very first', 'They stay grey.', 'Which phone do you use?'])
    expect(screen.queryByRole('button', { name: 'Show earlier messages' })).not.toBeInTheDocument()
  })
})

describe('customer support for admins (WP-9.18)', () => {
  beforeEach(() => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ id: 'a1', name: 'Ana', roles: ['admin'], permissions: ['admin.access', 'support.manage'], suppliers: [] }))
    vi.mocked(admin.listSupport).mockResolvedValue({ data: [row], meta })
    vi.mocked(admin.getSupportStats).mockResolvedValue({ total: 12, by_status: { new: 1, open: 2, in_progress: 3, waiting_for_customer: 4, waiting_for_admin: 0, resolved: 1, closed: 1 }, unassigned: 5, average_first_response_seconds: 5400, average_resolution_seconds: null })
    vi.mocked(admin.getSupportTicket).mockResolvedValue(detail)
    for (const call of [admin.replySupport, admin.noteSupport, admin.updateSupport]) vi.mocked(call).mockResolvedValue()
  })

  it('shows the numbers and the tickets, and sends the chosen filters', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/support')
    const overview = await screen.findByLabelText('Overview')
    expect(overview).toHaveTextContent('Average first answer1.5 h')
    expect(overview).toHaveTextContent('Average time to resolveNot enough data')
    expect(await screen.findByRole('link', { name: /Photos do not load/ })).toHaveAttribute('href', `/admin/support/${ID}`)
    await user.click(screen.getByRole('button', { name: 'Unassigned' }))
    await user.selectOptions(screen.getByLabelText('Category'), 'billing')
    await user.selectOptions(screen.getByLabelText('Sort by'), 'priority-desc')
    await waitFor(() => expect(admin.listSupport).toHaveBeenLastCalledWith({ status: 'unassigned', category: 'billing', sort: 'priority', direction: 'desc' }, 1))
    await user.selectOptions(screen.getByLabelText('Status'), 'closed')
    await waitFor(() => expect(admin.listSupport).toHaveBeenLastCalledWith({ status: 'closed', category: 'billing', sort: 'priority', direction: 'desc' }, 1))
  })

  it('answers, and keeps the text of a note away from the answer', async () => {
    const user = userEvent.setup()
    renderRoute(`/admin/support/${ID}`)
    expect(await screen.findByText('Internal note, only admins see this')).toBeInTheDocument()
    expect(screen.getByText(/changed the status from New to Open/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Internal note' }))
    await user.type(screen.getByRole('textbox', { name: 'Internal note' }), 'Private thought')
    await user.click(screen.getByRole('button', { name: 'Reply' }))
    expect(screen.getByLabelText('Your answer to Bea')).toHaveValue('')
    await user.type(screen.getByLabelText('Your answer to Bea'), 'Try again now')
    await user.selectOptions(screen.getByLabelText('Then'), 'in_progress')
    await user.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(admin.replySupport).toHaveBeenCalledWith(ID, 'Try again now', [], 'in_progress')
    expect(await screen.findByText('Answer sent to Bea.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Internal note' }))
    await user.click(screen.getByRole('button', { name: 'Add note' }))
    expect(admin.noteSupport).toHaveBeenCalledWith(ID, 'Private thought', [])
    expect(admin.replySupport).toHaveBeenCalledTimes(1)
  })

  it('assigns, sets the priority, and resolves only after asking', async () => {
    vi.mocked(admin.updateSupport).mockResolvedValueOnce().mockResolvedValueOnce().mockRejectedValueOnce(new ApiError({ status: 409, code: 'SUPPORT_NEW_MESSAGE', message: 'There is a new message in this ticket.' }))
    const user = userEvent.setup()
    renderRoute(`/admin/support/${ID}`)
    await user.click(await screen.findByRole('button', { name: 'Assign to me' }))
    expect(admin.updateSupport).toHaveBeenLastCalledWith(ID, { assigned_admin: 'a1' })
    await waitFor(() => expect(screen.getByLabelText('Priority')).toBeEnabled())
    await user.selectOptions(screen.getByLabelText('Priority'), 'urgent')
    expect(admin.updateSupport).toHaveBeenLastCalledWith(ID, { priority: 'urgent' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mark as resolved' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Mark as resolved' }))
    expect(admin.updateSupport).toHaveBeenCalledTimes(2)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark as resolved' }))
    // The newest message the person can see, not the internal note after it.
    expect(admin.updateSupport).toHaveBeenLastCalledWith(ID, { status: 'resolved', seen: 'm1' })
    expect(await screen.findByText('There is a new message in this ticket.')).toBeInTheDocument()
  })
})

it('writes an average as a short time', () => {
  expect([20, 90, 3599, 5400, 86400, 172800].map(duration)).toEqual(['Under 1 min', '2 min', '1 h', '1.5 h', '24 h', '2 days'])
})
