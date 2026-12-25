import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as jobsApi from '@/lib/supplier/jobs-api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(), logout: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()), getLeads: vi.fn(), getLead: vi.fn(), getPackages: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/jobs-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/jobs-api')>()), listJobs: vi.fn(), applyToJob: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []) }))

const jobs = vi.mocked(jobsApi)
const url = '/supplier/test-supplier/leads'
const businessId = '01jfake0000000000000000001'
const job: jobsApi.OpenJob = {
  request: '01jrequest0000000000000001', category: { slug: 'photography', name: 'Photography' }, event_type: 'Birthday', event_date: '2027-02-14',
  location: 'City of Kabankalan', guest_count: 100, budget_band: '₱30,000–₱49,999', places: 5, places_left: 2, posted_at: '2026-12-23T08:00:00+08:00',
}
const page = (over: Partial<jobsApi.OpenJobPage['meta']> = {}, data = [job]): jobsApi.OpenJobPage => ({
  data, meta: { current_page: 1, last_page: 1, per_page: 20, total: data.length, blocked: null, categories: [job.category], locations: [{ slug: 'kabankalan-city', name: 'City of Kabankalan' }], ...over },
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
  vi.mocked(supplierApi.getLeads).mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })
  vi.mocked(supplierApi.getLead).mockReturnValue(new Promise(() => {}))
  jobs.listJobs.mockResolvedValue(page())
})

describe('open jobs', () => {
  it('is reached from an empty Leads tab, shows the places left, and Apply opens the new lead', async () => {
    jobs.applyToJob.mockResolvedValue('01jlead00000000000000000009')
    renderRoute(url)
    await userEvent.click((await screen.findAllByRole('link', { name: 'Open jobs' }))[0])
    expect(await screen.findByText('2 of 5 places left')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Photography for a Birthday' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Apply for Photography/ }))
    await waitFor(() => expect(jobs.applyToJob).toHaveBeenCalledWith(businessId, job))
    await waitFor(() => expect(supplierApi.getLead).toHaveBeenCalledWith(businessId, '01jlead00000000000000000009'))
  })

  it('lets a business that is not verified look, and says how to apply', async () => {
    jobs.listJobs.mockResolvedValue(page({ blocked: 'not_verified' }))
    renderRoute(`${url}?view=jobs`)
    expect(await screen.findByText('2 of 5 places left')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Apply/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Get verified to apply' })).toHaveAttribute('href', '/supplier/test-supplier/verification')
  })

  it('says why when the last place was taken, and loads the list again', async () => {
    jobs.applyToJob.mockRejectedValue(new ApiError({ message: 'All 5 places for this service are taken.', status: 409, code: 'APPLICATIONS_FULL' }))
    renderRoute(`${url}?view=jobs`)
    await userEvent.click(await screen.findByRole('button', { name: /^Apply/ }))
    expect(await screen.findByText('All 5 places for this service are taken.')).toBeInTheDocument()
    await waitFor(() => expect(jobs.listJobs).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: /^Apply/ })).toBeEnabled()
  })

  it('reads the filters from the address and clears them from the empty list', async () => {
    jobs.listJobs.mockImplementation(async (_, filters) => filters.location ? page({ total: 0 }, []) : page())
    renderRoute(`${url}?view=jobs&town=bacolod-city`)
    expect(await screen.findByText('No open jobs for this choice')).toBeInTheDocument()
    expect(screen.getByLabelText('Town or city')).toHaveValue('bacolod-city')
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('2 of 5 places left')).toBeInTheDocument()
    expect(jobs.listJobs).toHaveBeenLastCalledWith(businessId, { category: undefined, location: undefined, page: 1 })
  })
})
