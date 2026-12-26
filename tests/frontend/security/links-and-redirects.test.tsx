import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { GuideBody } from '@/components/public/guide-body'
import * as authApi from '@/lib/auth/api'
import { planInviteRedirect, safeAdminRedirect, safeCustomerRedirect, safeSupplierRedirect } from '@/lib/auth/redirect'
import * as supplierApi from '@/lib/supplier/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'
import { render } from '@testing-library/react'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()),
  getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()),
  getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()),
  getInquiries: vi.fn(), updateInquiryStatus: vi.fn(),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []) }))

const areas = ['', '/supplier', '/admin', '/event-plans/invite/x', '/suppliers/a']
const hostile = ['https://evil.example', '//evil.example', '///evil.example', '/\\evil.example', '\\\\evil.example', '/\t/evil.example', '/\n/evil.example', '\t//evil.example', ' //evil.example',
  'javascript:alert(1)', 'data:text/html,x', '/%2f/evil.example', '/%5cevil.example', '/.//evil.example', '/..//evil.example', '@evil.example', '.evil.example', '\u0000//evil.example', '/\u00a0/evil.example', '/／evil.example']

describe('redirects after sign-in', () => {
  it.each([['customer', safeCustomerRedirect], ['supplier', safeSupplierRedirect], ['admin', safeAdminRedirect], ['invite', planInviteRedirect]] as const)('%s: every value stays on this site', (_, safe) => {
    for (const area of areas) for (const value of hostile) {
      const url = new URL(safe(area + value) ?? '/', window.location.origin)
      expect(url.origin, JSON.stringify(area + value)).toBe(window.location.origin)
    }
  })
})

describe('text people write', () => {
  it('a guide never becomes markup or a link', () => {
    const { container } = render(<GuideBody text={'## <img src=x onerror=alert(1)>\n\n[click](javascript:alert(1)) <script>alert(1)</script>\n\n- <b>x</b>'} />)
    expect(container.querySelectorAll('img, script, a, b')).toHaveLength(0)
  })

  it('an inquiry address opens a mail to that address only, without extra fields', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe())
    const email = 'x?bcc=third%40evil.example&body=Hello@example.test'
    const inquiry = {
      id: '01jinquiry00000000000000001', contact: { name: 'Jamie <img src=x onerror=alert(1)>', email, mobile: '09171234567', preferred_method: 'email' },
      event: { type: 'Wedding', date: '2027-06-20', location: 'Kabankalan City', guest_count: 100, budget: '50000.00' }, message: '<script>alert(1)</script>', status: 'viewed',
      outcome: null, viewed_at: null, responded_at: null, closed_at: null, created_at: '2026-12-19T10:00:00+00:00', thread: null, full_package: null,
    } as supplierApi.SupplierInquiry
    vi.mocked(supplierApi.getInquiries).mockResolvedValue({ data: [inquiry], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } } as never)
    renderRoute('/supplier/test-supplier/inquiries')
    await userEvent.setup().click(await screen.findByRole('button', { name: /Jamie/ }))
    expect(document.querySelector('[onerror]')).toBeNull()
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument()
    const link = new URL((await screen.findByRole('link', { name: email })).getAttribute('href')!)
    expect(link.search).toBe('')
    expect(link.pathname).toBe('x%3Fbcc%3Dthird%2540evil.example%26body%3DHello@example.test')
  })
})
