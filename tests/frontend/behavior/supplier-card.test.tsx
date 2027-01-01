import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SupplierCard } from '@/components/public/supplier-card'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import { createMe } from '../fixtures/me'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(async () => null) }))
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn() }
})

const supplier = (over: Record<string, unknown> = {}) => discovery.supplierSchema.parse({
  slug: 'bloom-studio', name: 'Bloom Studio', verification_status: 'verified', min_package_price: '15000.00', min_package_price_basis: 'per event',
  base_location: { slug: 'kabankalan-city', name: 'City of Kabankalan' },
  categories: [{ slug: 'photography', name: 'Photography' }],
  logo_url: 'https://cdn.example.test/logo.webp',
  appreciations: 395600, saves: 12, views: 0,
  preview_photos: [1, 2, 3, 4].map((n) => ({ url: `https://cdn.example.test/p${n}.webp` })),
  contact: { messenger_url: 'https://m.me/bloom' }, inquiry_consent: 'I agree that foreventsPh will send my details to {supplier_name}.',
  ...over,
})
const show = (s = supplier()) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <SupplierCard supplier={s} />
  </QueryClientProvider>,
)

describe('SupplierCard (WP-2.3)', () => {
  beforeEach(() => vi.mocked(discovery.getSupplier).mockResolvedValue(supplier()))

  it('shows four work photos, the logo, town, badges and only non-zero stats', () => {
    show()
    const card = screen.getByRole('article')
    expect([...card.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual([
      'https://cdn.example.test/p1.webp', 'https://cdn.example.test/p2.webp', 'https://cdn.example.test/p3.webp', 'https://cdn.example.test/p4.webp',
      'https://cdn.example.test/logo.webp',
    ])
    expect(within(card).getByRole('link', { name: 'Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio')
    expect(card).toHaveTextContent('City of Kabankalan')
    expect(card).toHaveTextContent('Verified')
    expect(card).toHaveTextContent('Photography')
    expect(card).toHaveTextContent('395.6K')
    expect(card).toHaveTextContent('Appreciations')
    expect(card).toHaveTextContent('Saves')
    expect(card).not.toHaveTextContent('Photo views')
    expect(card).toHaveTextContent('Packages from ₱15,000 per event')
    expect(card).not.toHaveTextContent(/availab/i) // nobody asked about a date
  })

  it('shows at most two badges, Verified first, each with its rule', () => {
    const badges = [
      { key: 'verified', label: 'Verified', description: 'An admin checked evidence.' },
      { key: 'newcomer', label: 'New on foreventsPh', description: 'Published lately.' },
      { key: 'complete_profile', label: 'Complete profile', description: 'Every part is filled in.' },
      { key: 'active', label: 'Active', description: 'Updated in the last 30 days.' },
    ]
    show(supplier({ badges }))
    const card = screen.getByRole('article')
    expect(card).toHaveTextContent('Complete profile')
    expect(within(card).getByTitle('Every part is filled in.')).toBeInTheDocument()
    expect(card).not.toHaveTextContent('Updated in the last 30 days.')
    expect(card).not.toHaveTextContent('Active')
    // It would repeat on nearly every card of a list; the profile shows it (WP-9.21).
    expect(card).not.toHaveTextContent('New on foreventsPh')
    expect(within(card).getByTitle('An admin checked evidence.')).toHaveTextContent('Verified')

    show(supplier({ slug: 'other', verification_status: 'not_submitted', badges: badges.slice(1) }))
    const second = screen.getAllByRole('article')[1]
    expect(second).toHaveTextContent('Complete profile')
    expect(second).toHaveTextContent('Active')
  })

  it('lets fewer photos share the strip without empty slots and shows the initial without a logo', () => {
    show(supplier({ logo_url: null, verification_status: 'pending', preview_photos: [{ url: 'https://cdn.example.test/p1.webp' }, { url: 'https://cdn.example.test/p2.webp' }], appreciations: 0, saves: 0 }))
    const card = screen.getByRole('article')
    expect(card.querySelectorAll('img')).toHaveLength(2)
    expect(card.querySelectorAll('[data-slot="empty-photo"]')).toHaveLength(0)
    expect(within(card).getByText('B')).toBeInTheDocument()
    expect(card).not.toHaveTextContent(/verified/i)
    expect(card).not.toHaveTextContent('Appreciations')
  })

  it('on your own business the button opens the profile, as the API refuses that inquiry', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValueOnce(createMe({ suppliers: [{ ...createMe().suppliers[0], slug: 'bloom-studio' }] }))
    show()
    expect(await screen.findByRole('link', { name: 'View Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio')
    expect(screen.queryByRole('button', { name: /^Message/ })).not.toBeInTheDocument()
  })

  it.each([['available', 'Available'], ['limited', 'Limited availability'], ['unavailable', 'Unavailable'], ['not_set', 'Availability not confirmed']])('says %s for the searched date as "%s", and keeps the date on the way to the profile', (availability, label) => {
    render(<QueryClientProvider client={new QueryClient()}><SupplierCard supplier={supplier({ availability, min_package_price: null })} date="2099-03-15" /></QueryClientProvider>)
    expect(screen.getByText(label)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View profile of Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio?date=2099-03-15')
    expect(screen.getByRole('article')).not.toHaveTextContent('₱')
  })

  it('the name takes the heading level of its place on the page', () => {
    render(<QueryClientProvider client={new QueryClient()}><SupplierCard supplier={supplier()} level={3} /></QueryClientProvider>)
    expect(screen.getByRole('heading', { level: 3, name: 'Bloom Studio' })).toBeInTheDocument()
  })

  it('Message opens the inquiry form without leaving the page', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Message Bloom Studio' }))
    expect(await screen.findByRole('heading', { name: 'Message Bloom Studio' })).toBeInTheDocument()
  })

  it('says so and lets the visitor retry when the form cannot load', async () => {
    vi.mocked(discovery.getSupplier).mockRejectedValueOnce(new Error('offline'))
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Message Bloom Studio' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't open the message form.")
    await userEvent.click(screen.getByRole('button', { name: 'Message Bloom Studio' }))
    expect(await screen.findByRole('heading', { name: 'Message Bloom Studio' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('without Messenger the button opens the profile instead', () => {
    show(supplier({ contact: {} }))
    expect(screen.queryByRole('button', { name: /Message/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'View Bloom Studio' })).toHaveAttribute('href', '/suppliers/bloom-studio')
  })
})
