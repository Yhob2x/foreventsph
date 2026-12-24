import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as billingApi from '@/lib/supplier/billing'
import * as teamApi from '@/lib/supplier/team-api'
import type { Team } from '@/lib/supplier/team-api'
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
  return {
    ...actual, fetchTeam: vi.fn(), fetchTeamActivity: vi.fn(), createInvite: vi.fn(), revokeInvite: vi.fn(),
    removeMember: vi.fn(), leaveTeam: vi.fn(), transferOwnership: vi.fn(), fetchInvite: vi.fn(), acceptInvite: vi.fn(),
  }
})

const team = vi.mocked(teamApi)
const ID = '01jfake0000000000000000001'
const OWNER = '01jfakeuser00000000000000a'
const EDITOR = '01jfakeuser00000000000000b'

// Synthetic team for tests only.
const ownerView = (overrides: Partial<Team> = {}): Team => ({
  members: [
    { id: OWNER, name: 'Test Owner', email: 'owner@example.test', role: 'owner', joined_at: '2026-12-01T00:00:00+00:00', is_you: true },
    { id: EDITOR, name: 'Test Editor', email: 'editor@example.test', role: 'editor', joined_at: '2026-12-10T00:00:00+00:00', is_you: false },
  ],
  invites: [{ id: 7, email: 'waiting@example.test', role: 'editor', expires_at: '2026-12-31T00:00:00+00:00' }],
  can_manage: true,
  seats: { used: 3, max: 5 },
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness())
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements(2))
  team.fetchTeamActivity.mockResolvedValue({
    data: [{ id: 1, action: 'supplier.team.invite_created', actor: 'Test Owner', details: { email: 'waiting@example.test', role: 'editor' }, created_at: '2026-12-20T02:00:00+00:00' }],
    meta: { current_page: 1, last_page: 1, total: 1 },
  })
})

describe('Team tab (audit R13)', () => {
  it('lets the owner invite, copy the link once and see activity', async () => {
    team.fetchTeam.mockResolvedValue(ownerView())
    team.createInvite.mockResolvedValue({ id: 8, email: 'new@example.test', role: 'editor', expires_at: '2026-12-31T00:00:00+00:00', link: 'http://localhost/supplier/invite/abc' })
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/team')

    expect(await screen.findByRole('heading', { name: 'Members' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Team' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText(/3 of 5 members on your plan/)).toBeInTheDocument()
    expect(screen.getByText('editor@example.test')).toBeInTheDocument()
    expect(screen.getByText('waiting@example.test')).toBeInTheDocument()
    expect(await screen.findByText('Test Owner: Invited waiting@example.test')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Their Google email'), 'new@example.test')
    await user.click(screen.getByRole('button', { name: 'Create invite link' }))
    expect(team.createInvite).toHaveBeenCalledWith(ID, 'new@example.test')
    expect(await screen.findByLabelText('Invite link')).toHaveValue('http://localhost/supplier/invite/abc')
    expect(screen.getByText(/foreventsPh does not send emails/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel invite' }))
    expect(team.revokeInvite).toHaveBeenCalledWith(ID, 7)
  })

  it('confirms removal and transfer by typing the business name', async () => {
    team.fetchTeam.mockResolvedValue(ownerView())
    team.removeMember.mockResolvedValue()
    team.transferOwnership.mockResolvedValue()
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/team')

    const editorRow = (await screen.findByText('Test Editor')).closest('li')!
    await user.click(within(editorRow).getByRole('button', { name: 'Remove' }))
    await user.click(within(editorRow).getByRole('button', { name: 'Yes, remove' }))
    expect(team.removeMember).toHaveBeenCalledWith(ID, EDITOR)

    await user.click(within(editorRow).getByRole('button', { name: 'Make owner' }))
    const submit = within(editorRow).getByRole('button', { name: 'Transfer ownership' })
    expect(submit).toBeDisabled()
    await user.type(within(editorRow).getByLabelText('Type Test Supplier to confirm'), 'Test Supplier')
    await user.click(submit)
    expect(team.transferOwnership).toHaveBeenCalledWith(ID, EDITOR, 'Test Supplier')
  })

  it('shows the full team message when no seat is left', async () => {
    team.fetchTeam.mockResolvedValue(ownerView({ seats: { used: 2, max: 2 } }))
    renderRoute('/supplier/test-supplier/team')
    // No paid plan is on sale: do not send anyone to upgrade.
    expect(await screen.findByText('Your team is full. Remove someone first to invite another person.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Their Google email')).not.toBeInTheDocument()
  })

  it('explains a plan with one seat, and mentions upgrading only while plans are on sale', async () => {
    team.fetchTeam.mockResolvedValue(ownerView({ seats: { used: 1, max: 1 } }))
    const { unmount } = renderRoute('/supplier/test-supplier/team')
    expect(await screen.findByText('Your plan has room for the owner only.')).toBeInTheDocument()
    unmount()

    const billing = await billingApi.fetchBilling(ID)
    vi.mocked(billingApi.fetchBilling).mockResolvedValueOnce({
      ...billing, payment_instructions: 'GCash (test)', plans: [...billing.plans, { ...billing.plans[0], code: 'pro', name: 'Pro', is_default: false, is_current: false }],
    })
    renderRoute('/supplier/test-supplier/team')
    expect(await screen.findByText('Your plan has room for the owner only. Upgrade your plan in the Plan tab to add people.')).toBeInTheDocument()
  })

  it('names who ended or kept the plan', () => {
    const entry = { id: 1, actor: 'Test Owner', details: null, created_at: null }
    expect(teamApi.activityText({ ...entry, action: 'subscription.cancel_requested' })).toBe('Test Owner: Set the plan to end after this period')
    expect(teamApi.activityText({ ...entry, action: 'subscription.resumed' })).toBe('Test Owner: Kept the plan after all')
  })

  it('marks editors over the plan as view only, and tells them so on every page', async () => {
    const view = ownerView({ seats: { used: 2, max: 1 } })
    team.fetchTeam.mockResolvedValue({ ...view, members: view.members.map((member) => ({ ...member, read_only: member.role === 'editor' })) })
    const { unmount } = renderRoute('/supplier/test-supplier/team')
    expect(await screen.findByText(/Your plan has room for the owner only\. People marked/)).toBeInTheDocument()
    expect(screen.getByText(/Editor, view only/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Make owner' }))
    expect(screen.getByText(/room for the owner only, so you will only be able to view/)).toBeInTheDocument()
    expect(screen.queryByText(/You can only view/)).not.toBeInTheDocument()
    unmount()

    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({
      email_verified: true,
      suppliers: [{ id: ID, name: 'Test Supplier', slug: 'test-supplier', status: 'draft', role: 'editor', read_only: true }],
    }))
    renderRoute('/supplier/test-supplier/team')
    expect(await screen.findByText(/You can only view Test Supplier/)).toBeInTheDocument()
  })

  it('gives editors a read-only list and a Leave button', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({
      email_verified: true,
      suppliers: [{ id: ID, name: 'Test Supplier', slug: 'test-supplier', status: 'draft', role: 'editor' }],
    }))
    team.fetchTeam.mockResolvedValue({
      members: [
        { id: OWNER, name: 'Test Owner', email: null, role: 'owner', joined_at: null, is_you: false },
        { id: EDITOR, name: 'Test Editor', email: null, role: 'editor', joined_at: null, is_you: true },
      ],
      invites: [], can_manage: false, seats: { used: 2, max: 5 },
    })
    team.leaveTeam.mockResolvedValue()
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/team')

    expect(await screen.findByText('Only the owner can invite or remove people.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Invite an editor' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Activity' })).not.toBeInTheDocument()
    expect(team.fetchTeamActivity).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Leave business' }))
    await user.click(screen.getByRole('button', { name: 'Yes, leave' }))
    expect(team.leaveTeam).toHaveBeenCalledWith(ID)
  })
})

describe('Invite link page', () => {
  const TOKEN = 'a'.repeat(48)

  it('lets the signed-in invitee join', async () => {
    team.fetchInvite.mockResolvedValue({ business: 'Test Supplier', role: 'editor', email_hint: 'o••••@example.test', usable: true, expires_at: '2026-12-31T00:00:00+00:00' })
    team.acceptInvite.mockResolvedValue({ business: { id: ID, slug: 'test-supplier', name: 'Test Supplier' } })
    const user = userEvent.setup()
    renderRoute(`/supplier/invite/${TOKEN}`)

    expect(await screen.findByRole('heading', { name: 'Join Test Supplier' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Join Test Supplier' }))
    expect(team.acceptInvite).toHaveBeenCalledWith(TOKEN)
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
    team.fetchTeam.mockResolvedValue(ownerView())
    let resized = () => {}
    const observed: Element[] = []
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resized = callback }
      observe(element: Element) { observed.push(element) }
      disconnect() {}
    })
    // jsdom has no layout: the Team link starts at 700, then at 760 once the web font is in; the bar shows 360 px.
    let left = 700
    const offset = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return this.textContent === 'Team' ? left : 0 })
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(40)
    const client = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(360)
    try {
      renderRoute('/supplier/test-supplier/team')
      const nav = await screen.findByRole('navigation', { name: 'Your profile' })
      expect(nav.scrollLeft).toBe(540)
      expect(observed).toContain(within(nav).getByRole('link', { name: 'Team' }))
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
    team.fetchTeam.mockResolvedValue(ownerView())
    const first = renderRoute('/supplier/test-supplier/team')
    expect(await screen.findByRole('heading', { level: 1, name: 'Test Supplier' })).toHaveClass('truncate')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    // Changing the logo stays on the Work tab on phones.
    expect(screen.getByRole('button', { name: 'Change logo' }).parentElement).toHaveClass('hidden', 'lg:block')
    first.unmount()

    renderRoute('/supplier/test-supplier')
    expect(await screen.findByRole('heading', { level: 1, name: 'Test Supplier' })).not.toHaveClass('truncate')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Change logo' }).parentElement).not.toHaveClass('hidden')
  })
})
