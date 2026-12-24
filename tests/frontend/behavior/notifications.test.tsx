import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as notifications from '@/lib/public/notifications'
import type { AppNotification } from '@/lib/public/notifications'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/notifications')>()
  return {
    ...actual,
    listNotifications: vi.fn(),
    fetchUnreadCount: vi.fn(),
    markNotificationRead: vi.fn(async () => {}),
    markAllNotificationsRead: vi.fn(async () => {}),
  }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const auth = vi.mocked(authApi)
const api = vi.mocked(notifications)
const meta = (overrides = {}) => ({ current_page: 1, last_page: 1, per_page: 20, total: 2, ...overrides })
const row = (overrides: Partial<AppNotification> = {}): AppNotification => ({
  id: 'n1',
  type: 'inquiry.seen',
  title: 'Supplier saw your inquiry',
  body: 'Bloom Studio opened your inquiry.',
  link: '/account/inquiries',
  read_at: null,
  created_at: '2026-12-23T08:00:00+08:00',
  ...overrides,
})

describe('Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.fetchMe.mockResolvedValue(createMe({ name: 'Bea', roles: ['customer'], suppliers: [] }))
    api.fetchUnreadCount.mockResolvedValue(3)
    api.listNotifications.mockResolvedValue({ data: [row(), row({ id: 'n2', title: 'Event request closed', body: 'Your event request was closed.', read_at: '2026-12-22T08:00:00+08:00' })], meta: meta() })
  })

  it('shows the unread count on the bell as text and in its label', async () => {
    renderRoute('/about')
    const bell = await screen.findByRole('button', { name: 'Notifications, 3 unread' })
    expect(bell).toHaveTextContent('3')
  })

  it('opens the latest notifications, marks one read on click and all read, Escape closes', async () => {
    const user = userEvent.setup()
    renderRoute('/about')
    const bell = await screen.findByRole('button', { name: 'Notifications, 3 unread' })
    await user.click(bell)
    const link = await screen.findByRole('link', { name: /Supplier saw your inquiry/ })
    expect(link).toHaveAttribute('href', '/account/inquiries')
    expect(screen.getByRole('link', { name: 'See all notifications' })).toHaveAttribute('href', '/account/notifications')

    await user.click(screen.getByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => expect(api.markAllNotificationsRead).toHaveBeenCalledTimes(1))
    // Mark all keeps the menu open, and focus stays in it though the button goes away.
    expect(screen.getByText('Notifications', { selector: 'p' })).toHaveFocus()
    await user.click(screen.getByRole('link', { name: /Supplier saw your inquiry/ }))
    await waitFor(() => expect(api.markNotificationRead).toHaveBeenCalledWith('n1'))

    await user.click(bell)
    await screen.findByRole('link', { name: 'See all notifications' })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('link', { name: 'See all notifications' })).toBeNull()
    expect(bell).toHaveFocus()
  })

  it('closes when Tab leaves it', async () => {
    const user = userEvent.setup()
    renderRoute('/about')
    await user.click(await screen.findByRole('button', { name: 'Notifications, 3 unread' }))
    screen.getByRole('link', { name: 'See all notifications' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Account menu' })).toHaveFocus()
    expect(screen.queryByRole('link', { name: 'See all notifications' })).toBeNull()
  })

  it('does not show the bell to guests', async () => {
    auth.fetchMe.mockResolvedValue(null)
    renderRoute('/about')
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull()
    expect(api.fetchUnreadCount).not.toHaveBeenCalled()
  })

  it('page lists notifications, marks one read and pages through', async () => {
    const user = userEvent.setup()
    api.listNotifications.mockImplementation(async (page) => ({
      data: [row({ id: `p${page}`, title: `Notice on page ${page}` })],
      meta: meta({ current_page: page, last_page: 2, total: 21 }),
    }))
    renderRoute('/account/notifications')
    expect(await screen.findByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument()
    const item = (await screen.findByText('Notice on page 1')).closest('li') as HTMLElement
    expect(within(item).getByText('Unread')).toBeInTheDocument()
    await user.click(within(item).getByRole('button', { name: 'Mark as read' }))
    await waitFor(() => expect(api.markNotificationRead).toHaveBeenCalledWith('p1'))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Notice on page 2')).toBeInTheDocument()
    expect(screen.queryByText(/booked/i)).toBeNull()
  })

  it('page shows an empty state', async () => {
    api.listNotifications.mockResolvedValue({ data: [], meta: meta({ total: 0 }) })
    renderRoute('/account/notifications')
    expect(await screen.findByText('You have no notifications yet.')).toBeInTheDocument()
  })
})
