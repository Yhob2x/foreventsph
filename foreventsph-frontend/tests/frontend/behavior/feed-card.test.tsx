import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { FeedCard } from '@/components/public/feed-card'
import type { FeedItem } from '@/lib/public/feed'

const item = (over: Partial<FeedItem> = {}, logo: string | null = 'https://cdn.example.test/logo.webp'): FeedItem => ({
  id: '01jfake0000000000000000001', caption: 'Boho', alt_text: 'Lime cap', appreciations: 73, views: 403, appreciated: false,
  image: { url: 'https://cdn.example.test/1.webp', width: 800, height: 600, large_url: 'https://cdn.example.test/1-l.webp' },
  supplier: { slug: 'bloom-studio', name: 'Bloom Studio', logo_url: logo, category: null },
  ...over,
})
const show = (i: FeedItem) => render(<MemoryRouter><FeedCard item={i} variant="grid" /></MemoryRouter>)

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

  it('shortens large counts', () => {
    show(item({ views: 12500 }))
    expect(screen.getByLabelText('12,500 views')).toHaveTextContent('12.5K')
  })
})
