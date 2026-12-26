import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import { recordContactClick, recordProfileView } from '@/lib/public/supplier-activity'
import * as supplierApi from '@/lib/supplier/api'
import { fetchBilling, type Billing, type PlanOffer } from '@/lib/supplier/billing'
import { getSupplierStats, type SupplierStats } from '@/lib/supplier/stats-api'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute, renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn(), submitPublicInquiry: vi.fn() }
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

const noLeads = { received: 0, viewed: 0, declined: 0, proposals_sent: 0, proposals_accepted: 0, contact_shares: 0 }
const empty = { profile_views: 0, photo_views: 0, contact_clicks: 0, inquiries: { total: 0, new: 0, viewed: 0, responded: 0, closed: 0 }, leads: noLeads }
const stats = (overrides: Partial<SupplierStats>): SupplierStats => ({
  days: 30, level: 'standard', current: empty, previous: empty, daily: [], top_work: [], inquiries_by_package: [], saves: 0, appreciations: 0, response_rate: null, ...overrides,
})
const days = (values: [number, number][]) => values.map(([views, opens], i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, profile_views: views, contact_clicks: opens }))

const publicSupplier = discovery.supplierSchema.parse({
  slug: 'bloom-studio', name: 'Bloom Studio', portfolio: [], contact: { messenger_url: 'https://m.me/bloomstudio' }, inquiry_consent: 'I agree that foreventsPh will send my details to {supplier_name}.',
}) as PublicSupplier

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness())
  vi.mocked(supplierApi.getEntitlements).mockResolvedValue(createEntitlements(2))
})

describe('supplier dashboard numbers (WP-2.8)', () => {
  it('shows a friendly line when there are no numbers yet', async () => {
    renderRoute('/supplier/test-supplier/dashboard')
    expect(await screen.findByText('Numbers appear here once customers visit your profile.')).toBeInTheDocument()
    expect(getSupplierStats).toHaveBeenCalledWith('01jfake0000000000000000001', 30)
  })

  it('hides empty cards, shows the inquiry breakdown and compares only with a real previous number', async () => {
    vi.mocked(getSupplierStats).mockResolvedValue(stats({
      current: { ...empty, profile_views: 12, inquiries: { total: 3, new: 2, viewed: 0, responded: 1, closed: 0 } },
      previous: { ...empty, profile_views: 8, contact_clicks: 4 },
      saves: 5,
    }))
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('Profile views')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(screen.getByText('Up 50% from 8 in the previous 30 days')).toBeInTheDocument()
    // Zero now but not before: still shown, with the drop.
    expect(screen.getByText('Messenger opens')).toBeInTheDocument()
    expect(screen.getByText('Down 100% from 4 in the previous 30 days')).toBeInTheDocument()
    // No previous inquiries: no comparison line.
    expect(screen.getByText('2 new · 1 responded')).toBeInTheDocument()
    expect(screen.getByText('Saves')).toBeInTheDocument()
    expect(screen.queryByText('Photo views')).not.toBeInTheDocument()
    expect(screen.queryByText('Appreciations')).not.toBeInTheDocument()
    expect(screen.queryByText(/Numbers appear here/)).not.toBeInTheDocument()
  })
})

describe('supplier dashboard lead numbers (WP-3.5)', () => {
  it('shows lead cards with something to show, compares only with a real previous number, and hides the rest', async () => {
    vi.mocked(getSupplierStats).mockResolvedValue(stats({
      current: { ...empty, leads: { ...noLeads, received: 4, proposals_sent: 2, contact_shares: 1 } },
      previous: { ...empty, leads: { ...noLeads, received: 2 } },
    }))
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('Leads received')).toBeInTheDocument()
    expect(screen.getByText('Up 100% from 2 in the previous 30 days')).toBeInTheDocument()
    expect(screen.getByText('Proposals sent')).toBeInTheDocument()
    expect(screen.getByText('Contact shares')).toBeInTheDocument()
    expect(screen.queryByText('Leads declined')).not.toBeInTheDocument()
    expect(screen.queryByText('Proposals accepted')).not.toBeInTheDocument()
    expect(screen.queryByText(/Response rate/)).not.toBeInTheDocument()
  })

  it('shows the response rate only when the API returns one (minimum sample met)', async () => {
    vi.mocked(getSupplierStats).mockResolvedValue(stats({ response_rate: { rate: 0.8, sample: 10, days: 90 } }))
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('Response rate 80%')).toBeInTheDocument()
    expect(screen.getByText(/last 90 days · based on 10 inquiries and leads/)).toBeInTheDocument()
    expect(screen.queryByText(/Numbers appear here/)).not.toBeInTheDocument()
  })
})

describe('supplier dashboard insights per plan (audit R9)', () => {
  it('draws the daily trend with a text summary and says No data yet for an empty metric', async () => {
    vi.mocked(getSupplierStats).mockResolvedValue(stats({
      level: 'basic', previous: null, top_work: null, inquiries_by_package: null,
      current: { ...empty, profile_views: 6 }, daily: days([[1, 0], [0, 0], [5, 0]]),
    }))
    renderRoute('/supplier/test-supplier/dashboard')

    const chart = await screen.findByRole('img', { name: '6 profile views in 3 days. Busiest day: Dec 3 with 5.' })
    expect(chart.querySelector('path')?.getAttribute('d')).toMatch(/^M0\.0,.* L300\.0,.* L600\.0,/)
    expect(screen.getByText('Messenger opens per day').closest('figure')).toHaveTextContent('No data yet')
  })

  it('on basic shows no comparison and no extras, and the locked lines only while paid plans are offered', async () => {
    vi.mocked(getSupplierStats).mockResolvedValue(stats({
      level: 'basic', previous: null, top_work: null, inquiries_by_package: null, current: { ...empty, profile_views: 6 }, daily: days([[6, 0]]),
    }))
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('Profile views per day')).toBeInTheDocument()
    expect(screen.queryByText(/previous 30 days/)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Top work/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Download daily numbers/)).not.toBeInTheDocument()
    // The shared test setup offers no paid plans (no payment instructions): no locked lines.
    expect(screen.queryByText(/Available with/)).not.toBeInTheDocument()
  })

  it('names the offered plan in the locked lines when paid plans are offered', async () => {
    // Synthetic plans for tests only.
    const plan = (code: string, level: string, extra: Partial<PlanOffer> = {}): PlanOffer => ({
      code, name: code[0].toUpperCase() + code.slice(1), description: null, price_monthly: '0.00', price_annual: null, is_default: false, is_current: false, offered: true,
      limits: { portfolio_photos: 12, service_areas: 1, analytics_level: level, featured_eligible: false }, ...extra,
    })
    vi.mocked(fetchBilling).mockResolvedValue({
      current: null, current_plan: { code: 'free', name: 'Free' }, pending_payment: null, plan_held: false, payments: [], can_manage: true, payment_instructions: 'GCash',
      plans: [plan('free', 'basic', { is_default: true, is_current: true }), plan('pro', 'advanced')],
    } satisfies Billing)
    vi.mocked(getSupplierStats).mockResolvedValue(stats({
      level: 'basic', previous: null, top_work: null, inquiries_by_package: null, current: { ...empty, profile_views: 6 }, daily: days([[6, 0]]),
    }))
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('Comparison with the previous period, top work and inquiries per package: Available with Pro')).toBeInTheDocument()
    expect(screen.getByText('Download of your daily numbers (CSV): Available with Pro')).toBeInTheDocument()
  })

  it('hides the change when the previous period is 0 and shows top work and inquiries per package', async () => {
    vi.mocked(getSupplierStats).mockResolvedValue(stats({
      current: { ...empty, profile_views: 4, contact_clicks: 2 },
      previous: { ...empty, profile_views: 0, contact_clicks: 1 },
      top_work: [{ id: 'a', caption: 'Garden wedding', views: 12, appreciations: 3 }, { id: 'b', caption: null, views: 2, appreciations: 0 }],
      inquiries_by_package: [{ package: 'Wedding coverage', inquiries: 2 }, { package: null, inquiries: 1 }],
    }))
    renderRoute('/supplier/test-supplier/dashboard')

    expect(await screen.findByText('Up 100% from 1 in the previous 30 days')).toBeInTheDocument()
    expect(screen.getAllByText(/previous 30 days/)).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Top work · All time' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Garden wedding' })).toBeInTheDocument()
    expect(screen.getByText('No caption')).toBeInTheDocument()
    expect(screen.getByText('No package chosen')).toBeInTheDocument()
    expect(screen.getByText('Wedding coverage')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Download daily numbers/ })).not.toBeInTheDocument()
  })

  it('says No data yet for empty top work and offers the CSV on advanced', async () => {
    vi.mocked(getSupplierStats).mockResolvedValue(stats({ level: 'advanced', current: { ...empty, profile_views: 1 } }))
    renderRoute('/supplier/test-supplier/dashboard')

    const link = await screen.findByRole('link', { name: 'Download daily numbers (CSV)' })
    expect(link).toHaveAttribute('href', '/api/v1/supplier/businesses/01jfake0000000000000000001/stats.csv')
    expect(screen.getByRole('heading', { name: /Top work/ }).parentElement).toHaveTextContent('No data yet')
  })
})

describe('recording profile views and Messenger opens (WP-2.8)', () => {
  it('records one profile view per public profile load', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(publicSupplier)
    renderRoute('/suppliers/bloom-studio')

    expect(await screen.findByRole('heading', { name: 'Bloom Studio' })).toBeInTheDocument()
    await waitFor(() => expect(recordProfileView).toHaveBeenCalledWith('bloom-studio', undefined))
    expect(recordProfileView).toHaveBeenCalledTimes(1)
    expect(recordContactClick).not.toHaveBeenCalled()
  })

  it('marks a view that came from a paid place', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(publicSupplier)
    renderRoute('/suppliers/bloom-studio?ref=featured&place=01JPLACE')
    await waitFor(() => expect(recordProfileView).toHaveBeenCalledWith('bloom-studio', '01JPLACE'))
    // Out of the address, so a copied link does not count as paid; and still one view.
    await waitFor(() => expect(window.location.search).toBe(''))
    expect(recordProfileView).toHaveBeenCalledTimes(1)
  })

  it('records a Messenger open when the inquiry opens Messenger and when the link is used', async () => {
    const popup = { opener: {}, location: { replace: vi.fn() }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } })
    vi.mocked(discovery.submitPublicInquiry).mockResolvedValue({
      id: '01JFG8Z0Q5T7N4W3K2H1M9P6RX', saved: true, spam_flagged: false, supplier_name: 'Bloom Studio', messenger_url: 'https://m.me/bloomstudio',
    })
    const user = userEvent.setup()
    renderWithQueryClient(<SupplierInquiryDialog supplier={publicSupplier} onClose={vi.fn()} />)

    await user.type(screen.getByLabelText('Your name *'), 'Jamie Customer')
    await user.type(screen.getByLabelText('Mobile number'), '09171234567')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Send and open Messenger' }))

    await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
    expect(recordContactClick).toHaveBeenCalledTimes(1)
    expect(recordContactClick).toHaveBeenCalledWith('bloom-studio')

    await user.click(screen.getByRole('link', { name: 'Open Messenger' }))
    expect(recordContactClick).toHaveBeenCalledTimes(2)
  })
})
