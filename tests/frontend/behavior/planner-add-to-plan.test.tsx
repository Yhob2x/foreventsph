import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AddToPlanButton } from '@/components/planner/add-to-plan-button'
import { PhotoViewer } from '@/components/public/photo-viewer'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import * as plans from '@/lib/event-plans'
import * as discovery from '@/lib/public/discovery'
import { createPlan, createPlanSummary, PLAN_ID, planSupplier } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { router } from '../support/inertia'
import { renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/event-plans')>()), listMyPlans: vi.fn(), addPlanSupplier: vi.fn(), addPlanItem: vi.fn() }))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), getSupplier: vi.fn() }))
vi.mock('@/lib/public/appreciations', () => ({ rememberAppreciation: vi.fn(), takePendingAppreciation: vi.fn(() => null), setAppreciated: vi.fn(async () => {}), recordView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/favorites', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/favorites')>()), listFavorites: vi.fn(async () => []) }))

const supplier = { slug: 'bloom-studio', name: 'Bloom Studio' }
const button = () => screen.findByRole('button', { name: 'Add to plan' })
const page = (data = [createPlanSummary(), createPlanSummary({ id: 'other', title: 'Only viewing', role: 'viewer' })]) => ({ data, meta: { current_page: 1, last_page: 1, total: data.length, max: 20, clients: 0 } })

beforeEach(() => {
  vi.restoreAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  vi.mocked(plans.listMyPlans).mockResolvedValue(page())
  vi.mocked(plans.addPlanSupplier).mockResolvedValue(createPlan())
  vi.mocked(plans.addPlanItem).mockResolvedValue(createPlan())
  vi.mocked(discovery.getSupplier).mockResolvedValue(planSupplier)
})

describe('Add to plan', () => {
  it('adds a supplier to a plan the person can change', async () => {
    renderWithQueryClient(<AddToPlanButton target={{ supplier }} variant="block" />)
    await userEvent.click(await button())
    const dialog = await screen.findByRole('dialog', { name: 'Add to plan' }, { timeout: 5000 })
    await userEvent.click(await within(dialog).findByRole('button', { name: /Garden wedding/ }))
    expect(within(dialog).queryByText('Only viewing')).not.toBeInTheDocument()
    expect(await within(dialog).findByText(/Added to Garden wedding/)).toBeInTheDocument()
    expect(plans.addPlanSupplier).toHaveBeenCalledWith(PLAN_ID, { supplier: 'bloom-studio' })
    expect(within(dialog).getByRole('link', { name: 'Open plan' })).toHaveAttribute('href', `/account/plans/${PLAN_ID}/suppliers`)
  })
  it('leads to a new plan with the supplier when there is none, and shows a refusal', async () => {
    vi.mocked(plans.listMyPlans).mockResolvedValue(page([]))
    renderWithQueryClient(<AddToPlanButton target={{ supplier }} variant="block" />)
    await userEvent.click(await button())
    expect(await screen.findByText(/You have no plan yet/, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New plan' })).toHaveAttribute('href', '/account/plans/new?supplier=bloom-studio')
  })
  it('shows why something was not added', async () => {
    vi.mocked(plans.addPlanSupplier).mockRejectedValue(new ApiError({ message: 'A plan can have up to 60 suppliers.', status: 409, code: 'PLAN_LIST_FULL' }))
    renderWithQueryClient(<AddToPlanButton target={{ supplier }} variant="block" />)
    await userEvent.click(await button())
    await userEvent.click(await screen.findByRole('button', { name: /Garden wedding/ }, { timeout: 5000 }))
    expect(await screen.findByRole('alert')).toHaveTextContent('up to 60 suppliers')
  })
  it('sends a guest to sign in and back to the photo', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    const visit = vi.spyOn(router, 'visit').mockImplementation(() => {})
    renderWithQueryClient(<AddToPlanButton target={{ supplier, photo: 'p1' }} variant="rail" />)
    await userEvent.click(await button())
    expect(visit).toHaveBeenCalledWith(`/sign-in?redirect=${encodeURIComponent('/suppliers/bloom-studio#photo-p1')}`, { replace: true })
  })
  it('is not offered on your own business', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ suppliers: [{ id: 's1', name: 'Bloom Studio', slug: 'bloom-studio', status: 'published', role: 'owner' }] }))
    renderWithQueryClient(<AddToPlanButton target={{ supplier }} variant="block" />)
    await waitFor(() => expect(authApi.fetchMe).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument())
  })
})

describe('Add to plan in the photo viewer', () => {
  const photo = { id: 'p1', url: 'https://example.test/a.webp', alt: 'Arch', caption: null, supplier: { ...supplier, category: null } }
  it('keeps the photo as inspiration', async () => {
    renderWithQueryClient(<PhotoViewer photos={[photo]} index={0} onIndex={() => {}} onClose={() => {}} />)
    await userEvent.click(await button())
    await userEvent.click(await screen.findByRole('button', { name: /Garden wedding/ }, { timeout: 5000 }))
    await waitFor(() => expect(plans.addPlanItem).toHaveBeenCalledWith(PLAN_ID, 'inspirations', { photo: 'p1' }))
    expect(await screen.findByRole('link', { name: 'Open plan' })).toHaveAttribute('href', `/account/plans/${PLAN_ID}/inspiration`)
  })
  it('is not offered for a video', async () => {
    renderWithQueryClient(<PhotoViewer photos={[{ ...photo, video: { provider: 'youtube', embed_url: 'https://example.test/v' } }]} index={0} onIndex={() => {}} onClose={() => {}} />)
    await screen.findByRole('button', { name: 'Save' })
    expect(screen.queryByRole('button', { name: 'Add to plan' })).not.toBeInTheDocument()
  })
})
