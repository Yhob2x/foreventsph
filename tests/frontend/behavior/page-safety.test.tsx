import { router } from '@inertiajs/react'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from '@/components/error-boundary'
import { installMissingFileReload, installPageAnnouncer } from '@/lib/page-events'

afterEach(() => vi.restoreAllMocks())

describe('A page that fails', () => {
  it('shows a way on instead of an empty page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = () => { throw new Error('broken') }
    render(<ErrorBoundary><Broken /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('This page stopped working')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
  })
})

describe('A page file that is gone after a release', () => {
  beforeEach(() => sessionStorage.clear())

  it('reloads once, not forever', () => {
    const reload = vi.fn()
    installMissingFileReload(reload)
    window.dispatchEvent(new Event('vite:preloadError'))
    window.dispatchEvent(new Event('vite:preloadError'))
    expect(reload).toHaveBeenCalledOnce()
  })
})

describe('Moving to another page', () => {
  it('reads out its title, and again when the real one arrives', async () => {
    const on = vi.spyOn(router, 'on')
    installPageAnnouncer()
    const region = screen.getByRole('status')
    document.title = 'Supplier'
    window.history.pushState({}, '', '/suppliers/bloom-studio')
    on.mock.calls[0][1](new CustomEvent('navigate') as never)
    await waitFor(() => expect(region).toHaveTextContent('Supplier'))
    document.title = 'Bloom Studio'
    await waitFor(() => expect(region).toHaveTextContent('Bloom Studio'))
    window.history.pushState({}, '', '/')
  })
})
