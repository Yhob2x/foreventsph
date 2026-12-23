import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

const levels = ['Newcomer', 'Emerging', 'Established', 'Professional', 'Elite']

describe('supplier level and badges', () => {
  it('shows the level track, progress to the next level, challenges with actions, and badges earned and to earn', async () => {
    const user = userEvent.setup()
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({
      level: { number: 2, name: 'Emerging' }, levels,
      next: { number: 3, name: 'Established', met: 2, total: 4, requirements: [
        { key: 'published', label: 'Profile published', met: true, action: null },
        { key: 'completeness', label: 'Profile 100% complete', met: true, action: 'profile' },
        { key: 'verified', label: 'Verified business', met: false, action: 'verification' },
        { key: 'days_published', label: '3 months on foreventsPh', met: false, action: null },
      ] },
      badges: [{ key: 'complete_profile', label: 'Complete profile', description: 'Every part of the profile is filled in.' }],
      to_earn: [{ key: 'verified', label: 'Verified', description: 'An admin checked evidence that this business is real.' }],
    })
    renderRoute('/supplier/test-supplier/dashboard')

    const section = await screen.findByRole('region', { name: 'Your level and badges' })
    expect(await within(section).findByText('Level 2 of 5')).toBeInTheDocument()
    const track = within(within(section).getByRole('list', { name: 'Levels' })).getAllByRole('listitem')
    expect(track).toHaveLength(5)
    expect(track[1]).toHaveAttribute('aria-current', 'step')
    expect(track[0]).toHaveTextContent('Newcomer, reached')
    expect(track[4]).toHaveTextContent('Elite, not yet')
    expect(within(section).getByRole('progressbar', { name: 'Progress to Established' })).toHaveAttribute('aria-valuenow', '2')
    expect(within(section).getByText('2 of 4 done')).toBeInTheDocument()

    // Unmet requirements are challenges: a reason and a button to the screen that fixes it; time-only ones have no button.
    const todo = within(section).getByRole('list', { name: 'To reach Established' })
    expect(within(todo).getByRole('link', { name: 'Get verified: Verified business' })).toHaveAttribute('href', '/supplier/test-supplier/verification')
    expect(within(todo).getByText('3 months on foreventsPh')).toBeInTheDocument()
    expect(within(todo).getAllByRole('link')).toHaveLength(1)
    expect(within(todo).queryByText('Profile 100% complete')).not.toBeInTheDocument()

    // Met requirements wait under Done.
    await user.click(within(section).getByText('Done (2)'))
    expect(within(section).getByText('Profile 100% complete')).toBeVisible()

    const badges = within(section).getByRole('list', { name: 'Badges' })
    expect(within(badges).getByText('Complete profile')).toBeInTheDocument()
    expect(within(badges).getAllByRole('listitem')[1]).toHaveTextContent('Verified, not earned yet')
    expect(within(badges).getByText('To earn: An admin checked evidence that this business is real.')).toBeInTheDocument()
    expect(within(section).getByText(/Only you see your level/)).toBeInTheDocument()
  })

  it('offers untracked ways to get noticed as plain links, never as done', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({ level: { number: 1, name: 'Newcomer' }, levels, next: null, badges: [], to_earn: [] })
    renderRoute('/supplier/test-supplier/dashboard')

    const section = await screen.findByRole('region', { name: 'Your level and badges' })
    expect(await within(section).findByRole('link', { name: 'Share your profile with a promo image' })).toHaveAttribute('href', '/supplier/test-supplier/promo')
    expect(within(section).getByRole('link', { name: 'Update your services and prices' })).toHaveAttribute('href', '/supplier/test-supplier/services')
    expect(within(section).queryByText(/Done/)).not.toBeInTheDocument()
  })

  it('says so at the top level and when there are no badges yet', async () => {
    vi.mocked(recognitionApi.getRecognition).mockResolvedValue({ level: { number: 5, name: 'Elite' }, levels, next: null, badges: [], to_earn: [] })
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('You have reached the top level.')).toBeInTheDocument()
    expect(screen.getByText(/No badges yet/)).toBeInTheDocument()
  })
})
