import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as teamApi from '@/lib/supplier/team-api'
import type { Team } from '@/lib/supplier/team-api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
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
    expect(screen.getByRole('tab', { name: 'Team' })).toHaveAttribute('aria-current', 'page')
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
    expect(await screen.findByText(/Your team is full/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Their Google email')).not.toBeInTheDocument()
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

  it('explains a used or expired link', async () => {
    team.fetchInvite.mockResolvedValue({ business: 'Test Supplier', role: 'editor', email_hint: 'o••@x.test', usable: false, expires_at: '2026-12-01T00:00:00+00:00' })
    renderRoute(`/supplier/invite/${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'This invite link no longer works' })).toBeInTheDocument()
  })
})
