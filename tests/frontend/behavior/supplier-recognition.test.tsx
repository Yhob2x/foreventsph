import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as recognitionApi from '@/lib/supplier/recognition-api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn(), getInquiries: vi.fn(), getLeads: vi.fn(),
}))
vi.mock('@/lib/supplier/recognition-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/recognition-api')>()), getRecognition: vi.fn() }))
vi.mock('@/lib/supplier/stats-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/stats-api')>()), getSupplierStats: vi.fn(async () => { throw new Error('not needed here') }),
}))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []),
}))

const page = { data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 } }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness({ status: 'published' }))
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements())
  vi.mocked(supplierApi.getInquiries).mockResolvedValue(page)
  vi.mocked(supplierApi.getLeads).mockResolvedValue(page)
})

describe('supplier level and badges', () => {
  it('shows the level, progress to the next one with links to what is missing, and earned badges', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({
      level: { number: 2, name: 'Emerging' },
      next: { number: 3, name: 'Established', met: 2, total: 4, requirements: [
        { key: 'published', label: 'Profile published', met: true, action: null },
        { key: 'completeness', label: 'Profile 100% complete', met: true, action: 'profile' },
        { key: 'verified', label: 'Verified business', met: false, action: 'verification' },
        { key: 'days_published', label: '3 months on foreventsPh', met: false, action: null },
      ] },
      badges: [{ key: 'complete_profile', label: 'Complete profile', description: 'Every part of the profile is filled in.' }],
    })
    renderRoute('/supplier/test-supplier/dashboard')

    const section = await screen.findByRole('region', { name: 'Your level and badges' })
    expect(await within(section).findByText('Emerging')).toBeInTheDocument()
    expect(within(section).getByRole('progressbar', { name: 'Progress to Established' })).toHaveAttribute('aria-valuenow', '2')
    expect(within(section).getByRole('link', { name: 'Verified business' })).toHaveAttribute('href', '/supplier/test-supplier/verification')
    // Met items and time-only items are not links.
    expect(within(section).queryByRole('link', { name: 'Profile 100% complete' })).not.toBeInTheDocument()
    expect(within(section).queryByRole('link', { name: '3 months on foreventsPh' })).not.toBeInTheDocument()
    expect(within(section).getByText('Complete profile')).toBeInTheDocument()
    expect(within(section).getByText(/Only you see your level/)).toBeInTheDocument()
  })

  it('says so at the top level and when there are no badges yet', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({ level: { number: 5, name: 'Elite' }, next: null, badges: [] })
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('You have reached the top level.')).toBeInTheDocument()
    expect(screen.getByText(/No badges yet/)).toBeInTheDocument()
  })
})
