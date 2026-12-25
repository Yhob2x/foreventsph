import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as messagesApi from '@/lib/inquiry-messages'
import type { InquiryMessage, InquiryMessagePage } from '@/lib/inquiry-messages'
import * as myInquiries from '@/lib/public/my-inquiries'
import type { MyInquiry } from '@/lib/public/my-inquiries'
import * as reports from '@/lib/public/reports'
import * as supplierApi from '@/lib/supplier/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/public/my-inquiries', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/my-inquiries')>()), listMyInquiries: vi.fn() }))
vi.mock('@/lib/public/reports', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/reports')>()), submitReport: vi.fn() }))
vi.mock('@/lib/inquiry-messages', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/inquiry-messages')>()), listInquiryMessages: vi.fn(), sendInquiryMessage: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()),
  getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()),
  getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()),
  getInquiries: vi.fn(),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []) }))

const listInquiries = vi.mocked(myInquiries.listMyInquiries)
const listMessages = vi.mocked(messagesApi.listInquiryMessages)
const send = vi.mocked(messagesApi.sendInquiryMessage)
const message = (id: string, from: InquiryMessage['from'], body: string | null): InquiryMessage => ({ id, from, body, removed: body === null, created_at: '2026-12-22T10:00:00+08:00' })
const page = (data: InquiryMessage[], meta: Partial<InquiryMessagePage['meta']> = {}): InquiryMessagePage => ({ data, meta: { current_page: 1, last_page: 1, per_page: 30, total: data.length, can_send: true, ...meta } })
const row = (thread: MyInquiry['thread'], id = 'inq1'): MyInquiry => ({ id, supplier: { name: 'Bloom Studio', slug: 'bloom-studio', logo_url: null }, event_type: 'Wedding', event_date: null, created_at: '2026-12-20T08:00:00+08:00', status: 'sent', thread, full_package: null })
const meta = { current_page: 1, last_page: 1, per_page: 20, total: 1 }

describe('Inquiry messages, customer side (WP-2.6)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ name: 'Bea', roles: ['customer'], suppliers: [] }))
    listInquiries.mockResolvedValue({ data: [row({ total: 2, unread: 1, can_send: true })], meta })
    // The API is newest first.
    listMessages.mockResolvedValue(page([message('m2', 'supplier', 'Yes, it is free.'), message('m1', 'customer', 'Is the 14th free?')]))
    send.mockResolvedValue(message('m3', 'customer', 'Please hold it.'))
  })

  it('opens the thread on request, oldest first, and sends a trimmed message', async () => {
    const user = userEvent.setup()
    renderRoute('/account/inquiries')
    const toggle = await screen.findByRole('button', { name: /Messages \(2\)\s*1 new/ })
    expect(listMessages).not.toHaveBeenCalled()
    await user.click(toggle)

    const thread = await screen.findByRole('region', { name: 'Messages with Bloom Studio' })
    const items = within(thread).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('You')
    expect(items[0]).toHaveTextContent('Is the 14th free?')
    expect(items[1]).toHaveTextContent('Yes, it is free.')
    // Opening marked them read, so the list count is loaded again.
    await waitFor(() => expect(listInquiries).toHaveBeenCalledTimes(2))

    const button = within(thread).getByRole('button', { name: 'Send message' })
    expect(button).toBeDisabled()
    const box = within(thread).getByLabelText('Write a message')
    expect(box).toHaveAttribute('maxlength', '2000')
    await user.type(box, '  Please hold it.  ')
    await user.click(button)
    await waitFor(() => expect(send).toHaveBeenCalledWith({ side: 'customer', inquiry: 'inq1' }, 'Please hold it.'))
    await waitFor(() => expect(box).toHaveValue(''))
  })

  it('asks for new messages each time the thread is shown again, and keeps the text being written', async () => {
    const user = userEvent.setup()
    renderRoute('/account/inquiries')
    await user.click(await screen.findByRole('button', { name: /Messages \(2\)/ }))
    await user.type(await screen.findByLabelText('Write a message'), 'Half a reply')
    await user.click(screen.getByRole('button', { name: 'Hide messages' }))
    listMessages.mockResolvedValue(page([message('m3', 'supplier', 'Are you still there?')]))
    await user.click(screen.getByRole('button', { name: /^Messages/ }))
    expect(await screen.findByText('Are you still there?')).toBeInTheDocument()
    expect(screen.getByText(/^New message from Bloom Studio/)).toHaveAttribute('role', 'status')
    expect(screen.getByLabelText('Write a message')).toHaveValue('Half a reply')
  })

  it('asks before "Show all" throws away a message being written', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    renderRoute('/account/inquiries?inquiry=inq1')
    await user.type(await screen.findByLabelText('Write a message'), 'Half a reply')
    await user.click(screen.getByRole('button', { name: 'Show all inquiries' }))
    expect(ask).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Write a message')).toHaveValue('Half a reply')
    ask.mockRestore()
  })

  it('a notification link shows that inquiry with its messages open, then the full list', async () => {
    const user = userEvent.setup()
    renderRoute('/account/inquiries?inquiry=inq1')
    expect(await screen.findByRole('region', { name: 'Messages with Bloom Studio' })).toBeInTheDocument()
    expect(listInquiries).toHaveBeenCalledWith(1, 'inq1')
    await user.click(screen.getByRole('button', { name: 'Show all inquiries' }))
    await waitFor(() => expect(listInquiries).toHaveBeenLastCalledWith(1))
  })

  it('reports only the other side’s messages, and shows removed ones without text', async () => {
    listMessages.mockResolvedValue(page([message('m3', 'supplier', null), message('m2', 'supplier', 'Rude words'), message('m1', 'customer', 'Hello')]))
    vi.mocked(reports.submitReport).mockResolvedValue('Thanks — an admin will review this.')
    const user = userEvent.setup()
    renderRoute('/account/inquiries?inquiry=inq1')
    expect(await screen.findByText('Message removed by foreventsPh')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Report message' })) // exactly one
    const dialog = await screen.findByRole('dialog', { name: 'Report this message' })
    expect(within(dialog).getByText(/an admin reviews every report and can read this message/i)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('radio', { name: 'Inappropriate or offensive' }))
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))
    await waitFor(() => expect(reports.submitReport).toHaveBeenCalledWith({ target: { type: 'inquiry_message', id: 'm2' }, reason: 'inappropriate' }))
  })

  it('loads earlier messages, and a closed inquiry is read-only', async () => {
    listMessages.mockImplementation(async (_thread, n) => n === 1
      ? page([message('m2', 'supplier', 'Newer')], { last_page: 2, can_send: false })
      : page([message('m1', 'customer', 'Older')], { current_page: 2, last_page: 2, can_send: false }))
    const user = userEvent.setup()
    renderRoute('/account/inquiries?inquiry=inq1')
    await user.click(await screen.findByRole('button', { name: 'Show earlier messages' }))
    await screen.findByText('Older')
    expect(within(screen.getByRole('region', { name: /Messages with/ })).getAllByRole('listitem').map((item) => item.textContent)).toEqual([expect.stringContaining('Older'), expect.stringContaining('Newer')])
    expect(screen.getByText('This inquiry no longer takes messages.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Write a message')).not.toBeInTheDocument()
  })

  it('says why earlier messages did not load, and offers another try', async () => {
    listMessages.mockImplementation(async (_thread, n) => {
      if (n === 1) return page([message('m2', 'supplier', 'Newer')], { last_page: 2 })
      throw new ApiError({ code: 'SERVER_ERROR', message: 'Server trouble.', status: 500 })
    })
    const user = userEvent.setup()
    renderRoute('/account/inquiries?inquiry=inq1')
    await user.click(await screen.findByRole('button', { name: 'Show earlier messages' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Server trouble.')
    expect(screen.getByText('Newer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('keeps the text when sending fails', async () => {
    send.mockRejectedValue(new ApiError({ code: 'TOO_MANY_REQUESTS', message: 'Too many requests. Please try again later.', status: 429 }))
    const user = userEvent.setup()
    renderRoute('/account/inquiries?inquiry=inq1')
    const box = await screen.findByLabelText('Write a message')
    await user.type(box, 'Hello')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests')
    expect(box).toHaveValue('Hello')
  })
})

describe('Inquiry messages, supplier side (WP-2.6)', () => {
  const inquiry: supplierApi.SupplierInquiry = {
    id: '01jinquiry00000000000000001', contact: { name: 'Jamie Customer', email: null, mobile: null, preferred_method: null },
    event: { type: null, date: null, location: null, guest_count: null, budget: null }, message: 'Hi', status: 'new', outcome: null,
    viewed_at: null, responded_at: null, closed_at: null, created_at: '2026-12-19T10:00:00+00:00', full_package: null, thread: { total: 0, unread: 0, can_send: true },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
    vi.mocked(supplierApi.getInquiries).mockResolvedValue({ data: [inquiry, { ...inquiry, id: '01jinquiry00000000000000002', contact: { ...inquiry.contact, name: 'Guest Person' }, thread: null }], meta: { ...meta, total: 2 } })
    listMessages.mockResolvedValue(page([]))
    send.mockResolvedValue(message('m1', 'supplier', 'Hello Jamie'))
  })

  it('still says what counts after the inquiry was only marked as responded', async () => {
    vi.mocked(supplierApi.getInquiries).mockResolvedValue({ data: [{ ...inquiry, status: 'responded' }], meta: { ...meta, total: 1 } })
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: /Jamie Customer/ }))
    expect(screen.getByText(/Only a reply in Messages counts.*before you close/)).toBeInTheDocument()
  })

  it('writes to a customer with an account; a guest inquiry has no messages', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    // Rows open one at a time.
    await user.click(await screen.findByRole('button', { name: /Guest Person/ }))
    expect(screen.getByText(/Sent without an account.*does not affect your response rate/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Jamie Customer/ }))
    expect(screen.getByText(/Only a reply in Messages counts toward your response rate/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Messages' })) // exactly one
    expect(await screen.findByText('No messages yet.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Write a message'), 'Hello Jamie')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(send).toHaveBeenCalledWith({ side: 'supplier', business: '01jfake0000000000000000001', inquiry: inquiry.id }, 'Hello Jamie'))
  })

  it('keeps an unsent reply when the messages are hidden', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/inquiries')
    await user.click(await screen.findByRole('button', { name: /Jamie Customer/ }))
    await user.click(screen.getByRole('button', { name: 'Messages' }))
    await user.type(await screen.findByLabelText('Write a message'), 'Half a reply')
    await user.click(screen.getByRole('button', { name: /Hide messages|Messages/ }))
    await user.click(screen.getByRole('button', { name: /Messages/ }))
    expect(screen.getByLabelText('Write a message')).toHaveValue('Half a reply')
  })

  it('a notification link narrows the inbox to that inquiry', async () => {
    const user = userEvent.setup()
    vi.mocked(supplierApi.getInquiries).mockResolvedValue({ data: [inquiry], meta })
    renderRoute(`/supplier/test-supplier/inquiries?inquiry=${inquiry.id}`)
    expect(await screen.findByRole('region', { name: 'Messages with Jamie Customer' })).toBeInTheDocument()
    expect(supplierApi.getInquiries).toHaveBeenCalledWith('01jfake0000000000000000001', { inquiry: inquiry.id })
    await user.click(screen.getByRole('button', { name: 'Show all inquiries' }))
    expect(await screen.findByRole('group', { name: 'Filter by status' })).toBeInTheDocument()
  })
})
