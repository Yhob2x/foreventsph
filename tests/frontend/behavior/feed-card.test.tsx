import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FeedCard } from '@/components/public/feed-card'
import type { FeedItem } from '@/lib/public/feed'

const item = (over: Partial<FeedItem> = {}, logo: string | null = 'https://cdn.example.test/logo.webp'): FeedItem => ({
  id: '01jfake0000000000000000001', caption: 'Boho', alt_text: 'Lime cap', appreciations: 73, views: 403, appreciated: false,
  image: { url: 'https://cdn.example.test/1.webp', width: 800, height: 600, large_url: 'https://cdn.example.test/1-l.webp' },
  supplier: { slug: 'bloom-studio', name: 'Bloom Studio', logo_url: logo, category: null },
  ...over,
})
const show = (i: FeedItem) => render(<FeedCard item={i} />)

describe('FeedCard grid (WP-2.3)', () => {
  it('shows the caption on the photo, the supplier logo and real counts', () => {
    show(item())
    const photoLink = screen.getByRole('img', { name: 'Lime cap' }).closest('a')!
    expect(photoLink).toHaveTextContent('Boho')
    expect(document.querySelector('img[src="https://cdn.example.test/logo.webp"]')).not.toBeNull()
    expect(screen.getByLabelText('73 appreciations')).toHaveTextContent('73')
    expect(screen.getByLabelText('403 views')).toHaveTextContent('403')
  })

  it('falls back to the initial and hides zero counts', () => {
    show(item({ appreciations: 0, views: 0 }, null))
    expect(screen.getByText('B')).toBeInTheDocument()
    expect(screen.queryByLabelText(/appreciations/)).toBeNull()
    expect(screen.queryByLabelText(/views/)).toBeNull()
  })

  it('says how many photos an album has, and names it', () => {
    show(item({ album: { id: '01jalbum0000000000000000001', title: 'Team shoot' }, photos: 9 }))
    const link = screen.getByRole('link', { name: /Lime cap/ })
    expect(link).toHaveTextContent('Team shoot')
    expect(link).not.toHaveTextContent('Boho')
    expect(screen.getByRole('img', { name: 'Album, 9 photos' })).toHaveTextContent('9')
  })

  it('shortens large counts', () => {
    show(item({ views: 12500 }))
    expect(screen.getByLabelText('12,500 views')).toHaveTextContent('12.5K')
  })
})
