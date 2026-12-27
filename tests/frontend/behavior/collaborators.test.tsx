import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { FeedCard } from '@/components/public/feed-card'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { FeedItem } from '@/lib/public/feed'
import { CollaborationsSection } from '@/components/supplier/collaborations-section'
import * as collaboratorsApi from '@/lib/supplier/collaborators-api'
import { renderRoute, renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn() }
})
vi.mock('@/lib/public/appreciations', () => ({ rememberAppreciation: vi.fn(), takePendingAppreciation: vi.fn(() => null), setAppreciated: vi.fn(async () => {}), recordView: vi.fn(async () => {}) }))
vi.mock('@/lib/supplier/collaborators-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/collaborators-api')>()
  return { ...actual, getCollaborations: vi.fn(), respondCollaboration: vi.fn(async () => ({ id: 'x', status: 'accepted' })) }
})
vi.mock('@/lib/public/supplier-activity', () => ({ recordProfileView: vi.fn(async () => {}) }))

const florist = { id: '01jflorist000000000000000001', name: 'Bloom Florals', slug: 'bloom-florals', logo_url: null, role: 'Flowers' }
const albumId = '01jalbum0000000000000000001'

describe('event collaborators (WP-2.17)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
  })

  it('feed card shows "owner + N" and lists the team with Contact links', async () => {
    const item: FeedItem = {
      id: '01jfake0000000000000000001', caption: null, alt_text: 'Table', appreciations: 0, views: 0, appreciated: false,
      image: { url: 'https://cdn.example.test/1.webp', width: 800, height: 600, large_url: 'https://cdn.example.test/1-l.webp' },
      supplier: { slug: 'santos-photo', name: 'Santos Photo', logo_url: null, category: null },
      collaborators: [florist],
    }
    render(<FeedCard item={item} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Santos Photo and 1 collaborator' }))
    expect(screen.getByText('Owner')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bloom Florals' })).toHaveAttribute('href', '/suppliers/bloom-florals')
    expect(screen.getByRole('link', { name: 'Contact Bloom Florals' })).toHaveAttribute('href', '/suppliers/bloom-florals?inquire=1')
    expect(screen.queryByRole('link', { name: 'Contact Santos Photo' })).toBeNull()
  })

  it('feed card without credits keeps the plain supplier link', () => {
    render(<FeedCard item={{
      id: '01jfake0000000000000000002', caption: null, alt_text: 'Cake', appreciations: 0, views: 0, appreciated: false,
      image: { url: 'https://cdn.example.test/2.webp', width: 800, height: 600, large_url: 'https://cdn.example.test/2-l.webp' },
      supplier: { slug: 'santos-photo', name: 'Santos Photo', logo_url: null, category: null },
    }} />)
    expect(screen.getByRole('link', { name: 'Santos Photo' })).toHaveAttribute('href', '/suppliers/santos-photo')
    expect(screen.queryByRole('button', { name: /collaborator/ })).toBeNull()
  })

  it('profile shows the album popover and a Collaborations section labelled by owner', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({
      slug: 'santos-photo', name: 'Santos Photo', contact: {},
      portfolio: [{ id: '01jphoto0000000000000000001', caption: 'First dance', alt_text: 'First dance', image_url: 'https://example.test/1.webp', width: 800, height: 600, album: { id: albumId, title: 'Santos wedding' } }],
      albums: [{
        id: albumId, title: 'Santos wedding', description: null, event_type: null, location: null, event_month: null, category: null,
        cover: null, items: ['01jphoto0000000000000000001'], count: 1, collaborators: [florist],
      }],
      collaborations: [{ album: { id: '01jalbum0000000000000000002', title: 'Reyes debut', photo: '01jphoto0000000000000000009' }, cover: null, owner: { name: 'Reyes Events', slug: 'reyes-events' }, role: 'Photography' }],
    }))
    renderRoute('/suppliers/santos-photo')

    await userEvent.click(await screen.findByRole('button', { name: 'Santos Photo and 1 collaborator' }))
    expect(screen.getByRole('link', { name: 'Contact Bloom Florals' })).toBeInTheDocument()

    const list = screen.getByRole('list', { name: 'Collaborations' })
    const link = within(list).getByRole('link', { name: /Reyes debut/ })
    expect(link).toHaveTextContent('by Reyes Events · Photography')
    expect(link).toHaveAttribute('href', '/suppliers/reyes-events#photo-01jphoto0000000000000000009')
  })

  it('supplier accepts an invitation and can leave an accepted credit', async () => {
    vi.mocked(collaboratorsApi.getCollaborations).mockResolvedValue([
      { id: '01jcredit000000000000000001', status: 'pending', role: 'Flowers', album: { title: 'Santos wedding', cover_url: null, url: '/suppliers/santos-photo#photo-01jphoto0000000000000000001' }, owner: { name: 'Santos Photo', slug: 'santos-photo', logo_url: null } },
      { id: '01jcredit000000000000000002', status: 'accepted', role: null, album: { title: 'Reyes debut', cover_url: null, url: null }, owner: { name: 'Reyes Events', slug: 'reyes-events', logo_url: null } },
    ])
    renderWithQueryClient(<CollaborationsSection businessId="01jbiz00000000000000000001" />)

    const invitations = await screen.findByRole('list', { name: 'Invitations' })
    expect(invitations).toHaveTextContent('by Santos Photo · you: Flowers')
    // The album can be looked at before the answer; not while its owner's profile is offline.
    expect(within(invitations).getByRole('link', { name: 'Santos wedding' })).toHaveAttribute('href', '/suppliers/santos-photo#photo-01jphoto0000000000000000001')
    expect(screen.queryByRole('link', { name: 'Reyes debut' })).toBeNull()
    await userEvent.click(within(invitations).getByRole('button', { name: 'Accept' }))
    expect(collaboratorsApi.respondCollaboration).toHaveBeenCalledWith('01jbiz00000000000000000001', '01jcredit000000000000000001', 'accept')

    await userEvent.click(screen.getByRole('button', { name: 'Leave credit on Reyes debut' }))
    expect(collaboratorsApi.respondCollaboration).toHaveBeenCalledWith('01jbiz00000000000000000001', '01jcredit000000000000000002', 'leave')
  })

  it('says why an answer was refused', async () => {
    vi.mocked(collaboratorsApi.getCollaborations).mockResolvedValue([
      { id: '01jcredit000000000000000001', status: 'pending', role: 'Flowers', album: { title: 'Santos wedding', cover_url: null, url: '/suppliers/santos-photo#photo-01jphoto0000000000000000001' }, owner: { name: 'Santos Photo', slug: 'santos-photo', logo_url: null } },
    ])
    vi.mocked(collaboratorsApi.respondCollaboration).mockRejectedValueOnce(new ApiError({ message: 'The submitted data is invalid.', status: 422, code: 'VALIDATION_FAILED', details: { action: ['This invitation was already answered.'] } }))
    renderWithQueryClient(<CollaborationsSection businessId="01jbiz00000000000000000001" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Accept' }))
    expect(await screen.findByText('This invitation was already answered.')).toBeInTheDocument()
  })

  it('shows nothing when the business has no collaborations', async () => {
    vi.mocked(collaboratorsApi.getCollaborations).mockResolvedValue([])
    const { container } = renderWithQueryClient(<CollaborationsSection businessId="01jbiz00000000000000000001" />)
    await vi.waitFor(() => expect(collaboratorsApi.getCollaborations).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})
