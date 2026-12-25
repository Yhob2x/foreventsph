import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as messages from '@/lib/inquiry-messages'
import * as myInquiries from '@/lib/public/my-inquiries'
import type { MyInquiry } from '@/lib/public/my-inquiries'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/inquiry-messages', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/inquiry-messages')>()), listInquiryMessages: vi.fn() }))
vi.mock('@/lib/public/my-inquiries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/my-inquiries')>()
  return { ...actual, listMyInquiries: vi.fn() }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const auth = vi.mocked(authApi)
const list = vi.mocked(myInquiries.listMyInquiries)
const meta = (overrides = {}) => ({ current_page: 1, last_page: 1, per_page: 20, total: 1, ...overrides })
const row = (overrides: Partial<MyInquiry> = {}): MyInquiry => ({
  id: '01jfakeinquiry000000000001',
  supplier: { name: 'Bloom Studio', slug: 'bloom-studio', logo_url: null },
  event_type: 'Wedding',
  event_date: '2027-02-14',
  created_at: '2026-12-20T08:00:00+08:00',
  status: 'sent',
  thread: { total: 0, unread: 0, can_send: true },
  full_package: null,
  ...overrides,
})

describe('Customer inquiries page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.fetchMe.mockResolvedValue(createMe({ name: 'Bea', roles: ['customer'], suppliers: [] }))
  })

  it('lists inquiries with a linked supplier and a text status', async () => {
    list.mockResolvedValue({
      data: [
        row(),
        row({ id: '2', status: 'seen', supplier: { name: 'Gone Catering', slug: null, logo_url: null } }),
        row({ id: '3', status: 'replied' }),
      ],
      meta: meta({ total: 3 }),
    })
    renderRoute('/account/inquiries')
    expect(await screen.findByRole('heading', { level: 1, name: 'Inquiries' })).toBeInTheDocument()
    expect((await screen.findAllByRole('link', { name: 'Bloom Studio' }))[0]).toHaveAttribute('href', '/suppliers/bloom-studio')
    expect(screen.getByText('Gone Catering')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Gone Catering' })).toBeNull()
    expect(screen.getByText('Sent')).toBeInTheDocument()
    expect(screen.getByText('Seen by supplier')).toBeInTheDocument()
    expect(screen.getByText('Supplier marked as replied')).toBeInTheDocument()
    expect(screen.queryByText(/booked/i)).toBeNull()
  })

  it('shows what the customer wrote, and that a message is waiting', async () => {
    vi.mocked(messages.listInquiryMessages).mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 30, total: 0, can_send: true } })
    list.mockResolvedValue({ data: [row({ status: 'seen', message: 'Are you free on March 20?', thread: { total: 1, unread: 1, can_send: true } })], meta: meta() })
    renderRoute('/account/inquiries')
    expect(await screen.findByText('New message')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Messages/ }))
    expect(await screen.findByText('Are you free on March 20?')).toBeInTheDocument()
    expect(screen.queryByText('No messages yet.')).toBeNull()
  })

  it('empty state links to Explore suppliers', async () => {
    list.mockResolvedValue({ data: [], meta: meta({ total: 0 }) })
    renderRoute('/account/inquiries')
    const empty = (await screen.findByText("You haven't sent any inquiries yet.")).parentElement as HTMLElement
    expect(within(empty).getByRole('link', { name: 'Explore suppliers' })).toHaveAttribute('href', '/?view=suppliers')
  })

  it('says when a linked inquiry is gone and offers the whole list', async () => {
    list.mockImplementation(async (_page, only) => (only ? { data: [], meta: meta({ total: 0 }) } : { data: [row()], meta: meta() }))
    renderRoute('/account/inquiries?inquiry=01jgone0000000000000000001')
    expect(await screen.findByText('This inquiry is no longer available.')).toBeInTheDocument()
    expect(screen.queryByText("You haven't sent any inquiries yet.")).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Show all inquiries' }))
    expect(await screen.findByRole('link', { name: 'Bloom Studio' })).toBeInTheDocument()
  })

  it('says why the account cannot load, with a retry, instead of an empty page', async () => {
    list.mockResolvedValue({ data: [row()], meta: meta() })
    auth.fetchMe.mockRejectedValueOnce(new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/account/inquiries')
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Bloom Studio' })).toBeInTheDocument()
  })

  it('keeps the list when a background refresh fails', async () => {
    list.mockResolvedValueOnce({ data: [row()], meta: meta() }).mockRejectedValue(new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/account/inquiries')
    await screen.findByRole('link', { name: 'Bloom Studio' })
    window.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('link', { name: 'Bloom Studio' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('pages through results', async () => {
    list.mockImplementation(async (page) => ({ data: [row({ id: String(page) })], meta: meta({ current_page: page, last_page: 2, total: 21 }) }))
    renderRoute('/account/inquiries')
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(2))
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('shows an error when the list cannot load', async () => {
    list.mockRejectedValue(new Error('nope'))
    renderRoute('/account/inquiries')
    expect(await screen.findByRole('alert')).toHaveTextContent('Unexpected error.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('avatar menu has Inquiries', async () => {
    list.mockResolvedValue({ data: [], meta: meta({ total: 0 }) })
    renderRoute('/account/inquiries')
    const button = await screen.findByLabelText('Account menu')
    await userEvent.click(button)
    expect(within(button.parentElement!).getByRole('link', { name: 'Inquiries' })).toHaveAttribute('href', '/account/inquiries')
  })
})
