import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import { recordContactClick, recordProfileView } from '@/lib/public/supplier-activity'
import * as supplierApi from '@/lib/supplier/api'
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
const stats = (overrides: Partial<SupplierStats>): SupplierStats => ({ days: 30, current: empty, previous: empty, saves: 0, appreciations: 0, response_rate: null, ...overrides })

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
    expect(screen.getByText('Up 50% from the previous 30 days')).toBeInTheDocument()
    // Zero now but not before: still shown, with the drop.
    expect(screen.getByText('Messenger opens')).toBeInTheDocument()
    expect(screen.getByText('Down 100% from the previous 30 days')).toBeInTheDocument()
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
    expect(screen.getByText('Up 100% from the previous 30 days')).toBeInTheDocument()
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

describe('recording profile views and Messenger opens (WP-2.8)', () => {
  it('records one profile view per public profile load', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(publicSupplier)
    renderRoute('/suppliers/bloom-studio')

    expect(await screen.findByRole('heading', { name: 'Bloom Studio' })).toBeInTheDocument()
    await waitFor(() => expect(recordProfileView).toHaveBeenCalledWith('bloom-studio'))
    expect(recordProfileView).toHaveBeenCalledTimes(1)
    expect(recordContactClick).not.toHaveBeenCalled()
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
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Save and open Messenger' }))

    await waitFor(() => expect(popup.location.replace).toHaveBeenCalled())
    expect(recordContactClick).toHaveBeenCalledTimes(1)
    expect(recordContactClick).toHaveBeenCalledWith('bloom-studio')

    await user.click(screen.getByRole('link', { name: 'Open Messenger' }))
    expect(recordContactClick).toHaveBeenCalledTimes(2)
  })
})
