import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FadeImage } from '@/components/public/fade-image'
import { scrollBehavior } from '@/lib/motion/reduced-motion'

// Motion and image states (MOTION_DESIGN_GUIDELINES.md, UX_UI_AUDIT G-7, G-8, G-14).
describe('FadeImage', () => {
  it('stays transparent until the image has loaded, then shows it', () => {
    render(<FadeImage src="https://example.test/a.webp" alt="Garden wedding" className="w-full" />)
    const img = screen.getByRole('img', { name: 'Garden wedding' })
    expect(img).toHaveClass('opacity-0', 'w-full')
    fireEvent.load(img)
    expect(img).not.toHaveClass('opacity-0')
  })

  it('shows a quiet placeholder with the same name when the image fails', () => {
    render(<FadeImage src="https://example.test/missing.webp" alt="Garden wedding" className="w-full" />)
    fireEvent.error(screen.getByRole('img', { name: 'Garden wedding' }))
    const placeholder = screen.getByRole('img', { name: 'Garden wedding' })
    expect(placeholder.tagName).toBe('SPAN')
    expect(placeholder).toHaveClass('bg-muted', 'w-full')
  })

  it('keeps a failed decorative image hidden from screen readers', () => {
    const { container } = render(<FadeImage src="https://example.test/missing.webp" alt="" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('[data-slot="image-failed"]')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('scrollBehavior', () => {
  afterEach(() => vi.unstubAllGlobals())
  const stubMotion = (reduce: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce'), media: query }))

  it('scrolls smoothly by default', () => {
    stubMotion(false)
    expect(scrollBehavior()).toBe('smooth')
  })

  it('jumps when the visitor asked for less motion', () => {
    stubMotion(true)
    expect(scrollBehavior()).toBe('auto')
  })
})
