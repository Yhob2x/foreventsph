import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn(() => new Promise(() => {})) }
})

describe('routing and layout', () => {
  it('renders the public shell with landmarks and exact brand casing', () => {
    renderRoute('/')

    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('foreventsPh')
    expect(screen.getByRole('link', { name: 'foreventsPh home' })).toHaveTextContent('foreventsPh')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
  })

  it('sets the home document title', async () => {
    renderRoute('/')
    await waitFor(() => expect(document.title).toBe('foreventsPh — Event suppliers in Kabankalan City'))
  })

  it('shows a 404 page for unknown routes', async () => {
    renderRoute('/no-such-page')

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
    await waitFor(() => expect(document.title).toBe('Page not found · foreventsPh'))
  })
})
