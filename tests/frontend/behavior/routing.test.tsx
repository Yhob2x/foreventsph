import { screen, within, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { layoutFor, loadLayout } from '@/layouts/layout-for'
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
    renderRoute('/', { market: 'City of Kabankalan' })
    await waitFor(() => expect(document.title).toBe('foreventsPh | Event suppliers in City of Kabankalan'))
  })

  it('renders the About page with the verified-badge meaning and no booking claim', async () => {
    renderRoute('/about')

    expect(screen.getByRole('heading', { level: 1, name: 'About foreventsPh' })).toBeInTheDocument()
    expect(screen.getByText(/does not take bookings or payments for suppliers/)).toBeInTheDocument()
    expect(screen.getByText(/not a guarantee of service quality/)).toBeInTheDocument()
    expect(screen.getByText(/that supplier sees the contact details you enter/)).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Explore suppliers' })).toHaveAttribute('href', '/?view=suppliers')
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'List your business' })).toHaveAttribute('href', '/supplier/register')
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'About' })).toBeInTheDocument()
    await waitFor(() => expect(document.title).toBe('About | foreventsPh'))
  })

  it.each([
    ['/terms', 'foreventsPh Terms of Use'],
    ['/privacy', 'foreventsPh Privacy Notice'],
  ])('renders %s as a labeled draft with the privacy contact', (path, heading) => {
    renderRoute(path)

    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('Draft, pending legal review.')
    expect(screen.getByRole('link', { name: 'foreventsph@gmail.com' })).toHaveAttribute('href', 'mailto:foreventsph@gmail.com')
  })

  it('renders the Contact page with the privacy contact', async () => {
    renderRoute('/contact')

    expect(screen.getByRole('heading', { level: 1, name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'foreventsph@gmail.com' })).toHaveAttribute('href', 'mailto:foreventsph@gmail.com')
    await waitFor(() => expect(document.title).toBe('Contact | foreventsPh'))
  })

  it('shows a 404 page for unknown routes', async () => {
    renderRoute('/no-such-page')

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
    await waitFor(() => expect(document.title).toBe('Page not found | foreventsPh'))
  })
})

describe('layouts', () => {
  it('load with their area and stay the same component between its pages, so they are not remounted', async () => {
    await loadLayout('admin/overview')
    const admin = layoutFor('admin/overview')
    await loadLayout('admin/users')
    expect(layoutFor('admin/users')).toBe(admin)
    expect(admin).not.toBe(layoutFor('home'))
    expect(layoutFor('supplier/profile')).not.toBe(layoutFor('home'))
  })

  it('sign-in and invite pages use the public layout, onboarding none', () => {
    for (const name of ['admin/login', 'supplier/login', 'supplier/invite', 'public/supplier']) expect(layoutFor(name)).toBe(layoutFor('home'))
    expect(layoutFor('supplier/welcome')).toBeNull()
  })
})
