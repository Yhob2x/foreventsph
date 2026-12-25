import { installBackToClose } from '@/hooks/use-back-to-close'
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { dismissToast } from '@/lib/toast'

// A busy machine can need more than the default second to draw a page. A passing test does not wait longer.
configure({ asyncUtilTimeout: 5_000 })

afterEach(() => {
  cleanup()
  dismissToast()
})

// jsdom has no layout, so scrollIntoView is missing; the profile editor calls it.
Element.prototype.scrollIntoView = function scrollIntoView() {}

// jsdom lacks pointer capture; Radix Select (shadcn) calls these when it opens.
Element.prototype.hasPointerCapture = function hasPointerCapture() { return false }
Element.prototype.releasePointerCapture = function releasePointerCapture() {}

// jsdom has no ResizeObserver either; the profile's tab bar uses it.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }

// Pages run against an in-memory Inertia (see inertia.tsx).
vi.mock('@inertiajs/react', () => import('./inertia'))

// "Best of foreventsPh" (WP-2.4) has no picks unless a test sets some, so other Home tests see only the feed.
vi.mock('@/lib/public/best-of', () => ({ getBestOf: vi.fn(async () => ({ data: [], meta: { next_cursor: null, per_page: 12 } })) }))
// Featured places (WP-4.4): none unless a test sets some, so other discovery tests see only organic results.
vi.mock('@/lib/public/featured', () => ({ getFeatured: vi.fn(async () => []) }))

// Search help (WP-9.8): no suggestions and no alternatives unless a test sets some.
vi.mock('@/lib/public/search', () => ({
  getSuggestions: vi.fn(async () => ({ terms: [], categories: [], suppliers: [], popular: [] })),
  getAlternatives: vi.fn(async () => ({ relaxed: null, query: {}, total: 0, suppliers: [], related_categories: [] })),
}))
beforeEach(() => {
  localStorage.clear()
  sessionStorage.removeItem('foreventsph.last-search')
})

// Dashboard counters (WP-2.8): recording is a silent no-op and the dashboard sees no numbers unless a test sets some.
vi.mock('@/lib/public/supplier-activity', () => ({ recordProfileView: vi.fn(async () => {}), recordContactClick: vi.fn(async () => {}) }))
vi.mock('@/lib/supplier/stats-api', async (importOriginal) => {
  const leads = { received: 0, viewed: 0, declined: 0, proposals_sent: 0, proposals_accepted: 0, contact_shares: 0 }
  const period = { profile_views: 0, photo_views: 0, contact_clicks: 0, inquiries: { total: 0, new: 0, viewed: 0, responded: 0, closed: 0 }, leads }
  return {
    ...(await importOriginal<typeof import('@/lib/supplier/stats-api')>()),
    getSupplierStats: vi.fn(async () => ({
      days: 30, level: 'basic', current: period, previous: null, daily: [], top_work: null, inquiries_by_package: null, saves: 0, appreciations: 0, response_rate: null,
    })),
  }
})

// Plan and payments (WP-4.2): only the free plan and no payment instructions, so nothing is offered unless a test sets it.
vi.mock('@/lib/supplier/billing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/billing')>()
  const free = { code: 'free', name: 'Free', description: null, price_monthly: '0.00', price_annual: null, is_default: true, is_current: true, offered: false, limits: { portfolio_photos: 12, service_areas: 1, analytics_level: 'basic', featured_eligible: false } }
  return {
    ...actual,
    fetchBilling: vi.fn(async () => ({ current: null, current_plan: { code: 'free', name: 'Free' }, pending_payment: null, plan_held: false, plans: [free], payment_instructions: null, payments: [], can_manage: true })),
    checkout: vi.fn(), withdrawPayment: vi.fn(), cancelPlan: vi.fn(), resumePlan: vi.fn(), startTrial: vi.fn(), markProWindow: vi.fn(async () => undefined),
  }
})

// Featured weeks (WP-4.9): payments closed and nothing bought, so the Plan page shows no section unless a test sets it.
vi.mock('@/lib/supplier/featured-weeks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/featured-weeks')>()),
  getFeaturedWeeks: vi.fn(async () => ({ price: '199.00', min_businesses: 8, open: false, on_plan: false, public: true, categories: [], towns: [], weeks: [] })),
  getWeekChoices: vi.fn(), bookWeek: vi.fn(), moveWeek: vi.fn(), askWeekRefund: vi.fn(),
}))

installBackToClose()

// Pro tools (WP-4.8): nothing saved and not in the plan, unless a test sets it.
vi.mock('@/lib/supplier/quotations', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/quotations')>()), getQuotations: vi.fn(async () => ({ data: [], meta: { can_use: false } })) }))
