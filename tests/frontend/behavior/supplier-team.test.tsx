import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as teamApi from '@/lib/supplier/team-api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn(async () => {}) }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(), getEntitlements: vi.fn() }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []) }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/team-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/team-api')>()
  return { ...actual, fetchInvite: vi.fn(), acceptInvite: vi.fn() }
})

const team = vi.mocked(teamApi)
const ID = '01jfake0000000000000000001'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness())
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements(2))
})

describe('team access without a Team page (owner 2026-12-25)', () => {
  it('has no Team tab, and tells an editor over the plan that they can only view', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({
      email_verified: true,
      suppliers: [{ id: ID, name: 'Test Supplier', slug: 'test-supplier', status: 'draft', role: 'editor', read_only: true }],
    }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText(/You can only view Test Supplier/)).toBeInTheDocument()
    expect(within(await screen.findByRole('navigation', { name: 'Your profile' })).queryByRole('link', { name: 'Team' })).not.toBeInTheDocument()
  })
})

describe('Invite link page', () => {
  const TOKEN = 'a'.repeat(48)

  it('lets the signed-in invitee join', async () => {
    team.fetchInvite.mockResolvedValue({ business: 'Test Supplier', role: 'editor', email_hint: 'o••••@example.test', usable: true, expires_at: '2026-12-31T00:00:00+00:00' })
    team.acceptInvite.mockResolvedValue({ business: { id: ID, slug: 'test-supplier', name: 'Test Supplier' } })
    const user = userEvent.setup()
    const view = renderRoute(`/supplier/invite/${TOKEN}`)

    expect(await screen.findByRole('heading', { name: 'Join Test Supplier' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Join Test Supplier' }))
    expect(team.acceptInvite).toHaveBeenCalledWith(TOKEN)
    await vi.waitFor(() => expect(view.router.state.location.pathname).toBe('/supplier/test-supplier'))
  })

  it('lets someone signed in with the wrong account switch without losing the invite', async () => {
    team.fetchInvite.mockResolvedValue({ business: 'Test Supplier', role: 'editor', email_hint: 'e••••@example.test', usable: true, expires_at: '2026-12-31T00:00:00+00:00' })
    const user = userEvent.setup()
    const view = renderRoute(`/supplier/invite/${TOKEN}`)
    const other = await screen.findByRole('button', { name: 'Use another account' })
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    await user.click(other)
    expect(authApi.logout).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Join Test Supplier' })).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: 'Join Test Supplier' })).toBeInTheDocument()
    expect(view.router.state.location.pathname).toBe(`/supplier/invite/${TOKEN}`)
  })

  it('explains a used or expired link', async () => {
    team.fetchInvite.mockResolvedValue({ business: 'Test Supplier', role: 'editor', email_hint: 'o••@x.test', usable: false, expires_at: '2026-12-01T00:00:00+00:00' })
    renderRoute(`/supplier/invite/${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'This invite link no longer works' })).toBeInTheDocument()
  })
})

describe('workspace header on phones', () => {
  it('keeps the open page in view in the tab bar, also when the tabs get wider later', async () => {
    let resized = () => {}
    const observed: Element[] = []
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resized = callback }
      observe(element: Element) { observed.push(element) }
      disconnect() {}
    })
    // jsdom has no layout: the Plan link starts at 700, then at 760 once the web font is in; the bar shows 360 px.
    let left = 700
    const offset = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return this.textContent === 'Plan' ? left : 0 })
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(40)
    const client = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(360)
    try {
      renderRoute('/supplier/test-supplier/plan')
      const nav = await screen.findByRole('navigation', { name: 'Your profile' })
      expect(nav.scrollLeft).toBe(540)
      expect(observed).toContain(within(nav).getByRole('link', { name: 'Plan' }))
      left = 760
      resized()
      expect(nav.scrollLeft).toBe(600)
    } finally {
      for (const spy of [offset, width, client]) spy.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('marks Work as current on Manage photos, which belongs to it', async () => {
    renderRoute('/supplier/test-supplier/photos')
    const nav = await screen.findByRole('navigation', { name: 'Your profile' })
    expect(within(nav).getByRole('link', { name: 'Work' })).toHaveAttribute('aria-current', 'true')
  })

  it('is low on the management pages and full on the Work tab, with one h1 on both', async () => {
    const first = renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByRole('heading', { level: 1, name: 'Test Supplier' })).toHaveClass('truncate')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    // Changing the logo stays on the Work tab on phones.
    expect(screen.getByRole('button', { name: 'Change profile picture' }).parentElement).toHaveClass('hidden', 'lg:block')
    first.unmount()

    renderRoute('/supplier/test-supplier')
    expect(await screen.findByRole('heading', { level: 1, name: 'Test Supplier' })).not.toHaveClass('truncate')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Change profile picture' }).parentElement).not.toHaveClass('hidden')
  })
})
