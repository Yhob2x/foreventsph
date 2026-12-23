import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import { businessStatusLabel, nextSteps } from '@/lib/supplier/status'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn(), getInquiries: vi.fn(), getLeads: vi.fn(),
}))
vi.mock('@/lib/supplier/stats-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/stats-api')>()), getSupplierStats: vi.fn(async () => { throw new Error('not needed here') }),
}))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []),
}))

const api = vi.mocked(supplierApi)
const page = (total: number) => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total } })
const done = { score: 100, missing: [] }
const none = { inquiries: 0, leads: 0, photos: 3 }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  api.getBusiness.mockResolvedValue(createBusiness())
  api.getEntitlements.mockResolvedValue(createEntitlements(3, 1))
  api.getInquiries.mockResolvedValue(page(2))
  api.getLeads.mockResolvedValue(page(0))
})

describe('supplier next steps', () => {
  it('puts waiting customers first, then the profile, and shows the plan limits', async () => {
    renderRoute('/supplier/test-supplier/dashboard')
    const section = await screen.findByRole('region', { name: "What's next" })
    const links = await within(section).findAllByRole('link')
    expect(links[0]).toHaveTextContent('2 new inquiries')
    expect(links[0]).toHaveAttribute('href', '/supplier/test-supplier/inquiries')
    expect(within(section).getByText('Complete your profile (0% done)')).toBeInTheDocument()
    expect(api.getInquiries).toHaveBeenCalledWith('01jfake0000000000000000001', { status: 'new' })

    const plan = screen.getByRole('region', { name: 'Free plan' })
    expect(within(plan).getByText('0 of 6 used')).toBeInTheDocument()
    expect(within(plan).getByText('1 of 3 used')).toBeInTheDocument()
    // The floating checklist would cover the tools on a work tab.
    expect(screen.queryByRole('button', { name: 'Hide checklist' })).not.toBeInTheDocument()
  })

  it('shows the publish card on the dashboard of a draft business, and not the same step twice', async () => {
    renderRoute('/supplier/test-supplier/dashboard')
    const card = await screen.findByRole('region', { name: 'Publish your profile' })
    expect(within(card).getByRole('button', { name: 'Submit for review' })).toBeDisabled()
    expect(screen.getAllByRole('button', { name: 'Submit for review' })).toHaveLength(1)
    expect(nextSteps(createBusiness({ status: 'draft' }), none).map((step) => step.key)).not.toContain('publish')
  })

  it('has nothing to do for a complete, published and verified business', () => {
    expect(nextSteps(createBusiness({ status: 'published', verification_status: 'verified', completeness: done }), none)).toEqual([])
  })

  it('asks a suspended business only to contact support', () => {
    expect(nextSteps(createBusiness({ status: 'suspended' }), { ...none, photos: 0 }).map((step) => step.key)).toEqual(['suspended'])
  })

  it('tells a waiting supplier to wait instead of submitting again', () => {
    const steps = nextSteps(createBusiness({ status: 'pending_review', verification_status: 'pending', completeness: done }), none)
    expect(steps.map((step) => [step.key, step.tab])).toEqual([['pending', undefined], ['verify', undefined]])
  })

  it.each(['pending_review', 'rejected', 'suspended', 'unpublished'])('never calls a %s business a draft', (status) => {
    expect(businessStatusLabel(status)).not.toMatch(/Draft|_/)
  })
})
