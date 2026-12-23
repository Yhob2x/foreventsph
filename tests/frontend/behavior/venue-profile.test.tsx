import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn() }
})
vi.mock('@/lib/public/appreciations', () => ({ rememberAppreciation: vi.fn(), takePendingAppreciation: vi.fn(() => null), setAppreciated: vi.fn(async () => {}), recordView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/supplier-activity', () => ({ recordProfileView: vi.fn(async () => {}) }))
vi.mock('@/lib/public/favorites', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/favorites')>()
  return { ...actual, listFavorites: vi.fn(async () => []) }
})
vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

const disc = vi.mocked(discovery)
const pkg = (name: string, max_guests: number | null) => ({ name, price_type: 'on_request', max_guests })
const profile = (over: Record<string, unknown>) => discovery.supplierSchema.parse({
  slug: 'garden-hall', name: 'Garden Hall', categories: [{ slug: 'venues', name: 'Venues' }], presentation: 'venue', contact: {}, ...over,
})

describe('venue profile facts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  })

  it('shows the largest package size and a map link for the public address', async () => {
    disc.getSupplier.mockResolvedValue(profile({ packages: [pkg('Small', 80), pkg('Grand', 1200), pkg('Custom', null)], contact: { address: 'Rizal St, Kabankalan City' } }))
    renderRoute('/suppliers/garden-hall')

    expect(await screen.findByText('Up to 1,200 guests')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=Rizal%20St%2C%20Kabankalan%20City')
  })

  it('shows neither without a package size or a public address', async () => {
    disc.getSupplier.mockResolvedValue(profile({ packages: [pkg('Custom', null)] }))
    renderRoute('/suppliers/garden-hall')

    expect(await screen.findByRole('heading', { level: 1, name: 'Garden Hall' })).toBeInTheDocument()
    expect(screen.queryByText(/^Up to .* guests$/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Open in Google Maps' })).toBeNull()
  })

  it('does not add venue facts to other presentations', async () => {
    disc.getSupplier.mockResolvedValue(profile({ presentation: 'gallery', packages: [pkg('Grand', 300)], contact: { address: 'Rizal St, Kabankalan City' } }))
    renderRoute('/suppliers/garden-hall')

    expect(await screen.findByRole('heading', { level: 1, name: 'Garden Hall' })).toBeInTheDocument()
    expect(screen.queryByText('Up to 300 guests')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Open in Google Maps' })).toBeNull()
  })
})
