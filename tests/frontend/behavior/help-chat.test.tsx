import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as support from '@/lib/admin/support-api'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as help from '@/lib/help'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/help', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/help')>()), getHelpChat: vi.fn(), sendHelpMessage: vi.fn() }))
vi.mock('@/lib/admin/support-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/support-api')>()), listSupport: vi.fn(), listSupportMessages: vi.fn(), replySupport: vi.fn(), closeSupport: vi.fn() }))

const at = '2026-12-26T02:00:00+00:00'
const question = { id: 'm1', from: 'person' as const, body: 'How do I get verified?', created_at: at }
const answer = { id: 'm2', from: 'admin' as const, body: 'Send your proof first.', created_at: at }

describe('Help chat (WP-9.15)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(help.getHelpChat).mockResolvedValue({ started: false, messages: [] })
    vi.mocked(help.sendHelpMessage).mockResolvedValue(question)
  })

  it('a visitor reads the ready answers, then leaves a message with an email', async () => {
    const user = userEvent.setup()
    renderRoute('/about')
    await user.click(await screen.findByRole('button', { name: 'Help' }))
    const dialog = await screen.findByRole('dialog', { name: 'Help' })
    expect(await within(dialog).findByText('Is it free for customers?')).toBeInTheDocument()
    await user.type(await within(dialog).findByLabelText('Your email'), 'me@example.test')
    await user.type(within(dialog).getByLabelText('Your question'), 'Hello')
    vi.mocked(help.getHelpChat).mockResolvedValue({ started: true, messages: [{ ...question, body: 'Hello' }] })
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }))
    expect(help.sendHelpMessage).toHaveBeenCalledWith('Hello', 'me@example.test')
    expect(await within(dialog).findByText(/We got your message/)).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Your email')).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText('Your question')).toHaveValue('')
  })

  it('a message that was not sent stays in the box', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    vi.mocked(help.sendHelpMessage).mockRejectedValue(new ApiError({ status: 422, code: 'VALIDATION_FAILED', message: 'Not sent, look again.' }))
    const user = userEvent.setup()
    renderRoute('/contact')
    await user.type(await screen.findByLabelText('Your question'), 'Hello')
    expect(screen.queryByLabelText('Your email')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await screen.findByText(/Not sent, look again/)).toBeInTheDocument()
    expect(screen.getByLabelText('Your question')).toHaveValue('Hello')
  })

  it('Help opens from the account menu, stays when the menu closes, and gives focus back', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    const user = userEvent.setup()
    renderRoute('/about')
    const menu = await screen.findByRole('button', { name: 'Account menu' })
    await user.click(menu)
    await user.click(screen.getAllByRole('button', { name: 'Help' })[0])
    expect(await screen.findByRole('dialog', { name: 'Help' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(menu).toHaveFocus())
  })

  it('tells a visitor that an answer came in', async () => {
    renderRoute('/about', { helpAnswered: true })
    expect(await screen.findByRole('button', { name: /Help.*1 answer/ })).toBeInTheDocument()
  })

  it('an admin opens a chat, answers it and closes it', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], permissions: ['admin.access'], suppliers: [] }))
    const thread = { id: 't1', status: 'waiting' as const, name: 'Bea', email: 'bea@example.test', businesses: [{ id: 's1', name: 'Bloom Studio' }], last_message: question }
    vi.mocked(support.listSupport).mockResolvedValue({ data: [thread], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    vi.mocked(support.listSupportMessages).mockResolvedValue([question, answer])
    vi.mocked(support.closeSupport).mockRejectedValueOnce(new ApiError({ status: 409, code: 'SUPPORT_NEW_MESSAGE', message: 'There is a new message in this chat.' }))
    const user = userEvent.setup()
    renderRoute('/admin/support')
    await user.click(await screen.findByRole('button', { name: 'Open chat with Bea' }))
    await user.type(await screen.findByLabelText('Your answer'), 'Done')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(support.replySupport).toHaveBeenCalledWith('t1', 'Done')
    await waitFor(() => expect(screen.getByLabelText('Your answer')).toHaveValue(''))
    await user.click(screen.getByRole('button', { name: 'Close chat' }))
    expect(support.closeSupport).toHaveBeenCalledWith('t1', 'm2')
    expect(await screen.findByText(/There is a new message in this chat/)).toBeInTheDocument()
  })
})
