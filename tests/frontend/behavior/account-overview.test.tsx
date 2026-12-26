import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as plans from '@/lib/event-plans'
import * as eventRequests from '@/lib/public/event-requests'
import * as inquiries from '@/lib/public/my-inquiries'
import * as notifications from '@/lib/public/notifications'
import * as proposals from '@/lib/public/proposals'
import { createPlanSummary, PLAN_ID } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof authApi>()), fetchMe: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({ ...(await importOriginal<typeof plans>()), listMyPlans: vi.fn() }))
vi.mock('@/lib/public/event-requests', async (importOriginal) => ({ ...(await importOriginal<typeof eventRequests>()), listMyEventRequests: vi.fn() }))
vi.mock('@/lib/public/my-inquiries', async (importOriginal) => ({ ...(await importOriginal<typeof inquiries>()), listMyInquiries: vi.fn() }))
vi.mock('@/lib/public/notifications', async (importOriginal) => ({ ...(await importOriginal<typeof notifications>()), fetchUnreadCount: vi.fn() }))
vi.mock('@/lib/public/proposals', async (importOriginal) => ({ ...(await importOriginal<typeof proposals>()), listMyProposals: vi.fn() }))

const page = <T,>(data: T[]) => ({ data, meta: { current_page: 1, last_page: 1, per_page: 20, total: data.length, max: 20, clients: 0 } })
const inquiry = (id: string, name: string, unread: number) => ({ id, supplier: { name }, thread: { unread } }) as inquiries.MyInquiry
const request = { id: 'req1', status: 'open', suppliers_found: 2, applications: 0, event_type: { slug: 'wedding', name: 'Wedding' }, event_date: '2099-06-12' } as eventRequests.MyEventRequest

describe('Your account overview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
    vi.mocked(plans.listMyPlans).mockResolvedValue(page([]))
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue(page([]))
    vi.mocked(inquiries.listMyInquiries).mockResolvedValue(page([]))
    vi.mocked(notifications.fetchUnreadCount).mockResolvedValue(0)
  })

  it('shows waiting offers, new messages per supplier and the nearest event', async () => {
    vi.mocked(plans.listMyPlans).mockResolvedValue(page([
      createPlanSummary({ id: 'later', title: 'Later party', days_left: 300 }), createPlanSummary(), createPlanSummary({ id: 'past', title: 'Past party', days_left: -3 }),
    ]))
    vi.mocked(eventRequests.listMyEventRequests).mockResolvedValue(page([request, { ...request, id: 'done', status: 'cancelled' }]))
    vi.mocked(proposals.listMyProposals).mockResolvedValue([{ can_accept: true, valid_until: '2099-02-01' }, { can_accept: false, valid_until: '2099-01-01' }] as proposals.MyProposal[])
    vi.mocked(inquiries.listMyInquiries).mockResolvedValue(page([inquiry('i1', 'Bloom Studio', 1), inquiry('i2', 'Bloom Studio', 2), inquiry('i3', 'Lens Co', 0)]))
    renderRoute('/account')
    const attention = await screen.findByRole('region', { name: 'Needs your attention' })
    expect(await within(attention).findByRole('link', { name: '1 offer to compare' })).toHaveAttribute('href', '/account/event-requests')
    expect(within(attention).getByRole('link', { name: '3 new messages from Bloom Studio' })).toHaveAttribute('href', '/account/inquiries')
    expect(within(attention).queryByText(/Lens Co/)).toBeNull()
    expect(proposals.listMyProposals).toHaveBeenCalledTimes(1)
    expect(within(screen.getByRole('region', { name: 'Next event' })).getByRole('link', { name: 'Garden wedding' })).toHaveAttribute('href', `/account/plans/${PLAN_ID}`)
  })

  it('says so when nothing is waiting, and never says it when a list could not load', async () => {
    const first = renderRoute('/account')
    expect(await screen.findByText('Nothing is waiting for you right now.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Next event' })).toBeNull()
    first.unmount()

    vi.mocked(inquiries.listMyInquiries).mockRejectedValueOnce(new ApiError({ message: 'Down.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/account')
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Nothing is waiting for you right now.')).toBeInTheDocument()
  })

  it('shows a customer how to become a supplier, and does not ask a supplier again', async () => {
    const first = renderRoute('/account')
    expect(await screen.findByRole('link', { name: 'List your business for free' })).toHaveAttribute('href', '/supplier/register')
    await userEvent.click(screen.getByLabelText('Account menu'))
    expect(screen.getByRole('link', { name: 'List your business' })).toHaveAttribute('href', '/supplier/register')
    first.unmount()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer', 'supplier'] }))
    renderRoute('/account')
    await screen.findByText('Nothing is waiting for you right now.')
    expect(screen.queryByRole('link', { name: /List your business/ })).toBeNull()
  })

  it('has one menu on every account page; suppliers do not see customer-only pages', async () => {
    const first = renderRoute('/account')
    const nav = await screen.findByRole('navigation', { name: 'Your account' })
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Overview', 'Plans', 'Event requests', 'Inquiries', 'Saved', 'Notifications', 'Support'])
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    first.unmount()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['supplier'] }))
    renderRoute('/account')
    await screen.findByText('Nothing is waiting for you right now.')
    expect(within(screen.getByRole('navigation', { name: 'Your account' })).queryByRole('link', { name: 'Event requests' })).toBeNull()
  })
})
