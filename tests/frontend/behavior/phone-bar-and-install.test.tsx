import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InstallOffer } from '@/components/layout/install-app'
import { TabBar } from '@/components/layout/tab-bar'
import { fetchMe, type Me } from '@/lib/auth/api'
import { installAppPrompt } from '@/lib/install-app'
import { router } from '../support/inertia'
import { renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(async () => null) }))
const account = (roles: string[], suppliers: { id: string; slug: string; name: string; status: string }[] = []) => ({ id: 'me', name: 'Test User', roles, suppliers, interests: [] }) as unknown as Me
const tabs = async (first = 'Explore') => {
  await screen.findByRole('link', { name: first })
  return within(screen.getByRole('navigation', { name: 'Quick links' })).getAllByRole('link').map((link) => link.textContent)
}

describe('tab bar on phones (WP-9.41)', () => {
  beforeEach(() => { vi.mocked(fetchMe).mockReset().mockResolvedValue(null); router.visit('/') })

  it('has the main places for guests and marks the current one', async () => {
    router.visit('/event-planner')
    renderWithQueryClient(<TabBar />)
    expect(await tabs()).toEqual(['Explore', 'Packages', 'Get offers', 'Planner', 'Sign in'])
    expect(screen.getByRole('link', { name: 'Planner' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Explore' })).not.toHaveAttribute('aria-current')
  })

  it('has a customer’s own pages; a plan marks Plans and not Account', async () => {
    vi.mocked(fetchMe).mockResolvedValue(account(['customer']))
    router.visit('/account/plans')
    renderWithQueryClient(<TabBar />)
    expect(await tabs()).toEqual(['Explore', 'Plans', 'Inquiries', 'Saved', 'Account'])
    expect(screen.getByRole('link', { name: 'Plans' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Account' })).not.toHaveAttribute('aria-current')
  })

  it('has a business’s sections, and before it is online the ones it needs first', async () => {
    const business = { id: 'b1', slug: 'lens-studio', name: 'Lens Studio' }
    vi.mocked(fetchMe).mockResolvedValue(account(['supplier'], [{ ...business, status: 'published' }]))
    const view = renderWithQueryClient(<TabBar />)
    expect(await tabs()).toEqual(['Explore', 'Profile', 'Inquiries', 'Photos', 'Dashboard'])
    expect(screen.getByRole('link', { name: 'Inquiries' })).toHaveAttribute('href', '/supplier/lens-studio/inquiries')
    view.unmount()
    vi.mocked(fetchMe).mockResolvedValue(account(['supplier'], [{ ...business, status: 'draft' }]))
    renderWithQueryClient(<TabBar />)
    expect(await tabs()).toEqual(['Explore', 'Profile', 'Services', 'Photos', 'Account'])
  })

  it('is not there for administrators', async () => {
    vi.mocked(fetchMe).mockResolvedValue(account(['admin']))
    renderWithQueryClient(<TabBar />)
    await vi.waitFor(() => expect(screen.queryByRole('navigation')).not.toBeInTheDocument())
  })
})

describe('offer to install the app (WP-9.41)', () => {
  it('comes from the second page on, asks the browser, and stays away after “not now”', async () => {
    const user = userEvent.setup()
    let navigated = () => {}
    vi.spyOn(router, 'on').mockImplementation((name, listener) => {
      if (name === 'navigate') navigated = () => listener(new CustomEvent('navigate'))
      return () => {}
    })
    window.history.replaceState(null, '', '/')
    installAppPrompt()
    const open = (path: string) => act(() => { window.history.replaceState(null, '', path); navigated() })
    const prompt = (outcome: string) => Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome }) })
    renderWithQueryClient(<InstallOffer />)
    const offer = () => screen.queryByRole('region', { name: 'Install the app' })

    open('/about')
    expect(offer()).toBeNull() // this browser cannot install it

    const first = prompt('dismissed')
    act(() => { window.dispatchEvent(first) })
    expect(first.defaultPrevented).toBe(true)
    expect(offer()).toBeNull() // nothing moves on a page that is open
    open('/about?tab=2')
    expect(offer()).toBeNull()
    open('/contact')
    await user.click(screen.getByRole('button', { name: 'Install' }))
    expect(first.prompt).toHaveBeenCalledOnce()
    expect(offer()).toBeNull()

    act(() => { window.dispatchEvent(prompt('accepted')) })
    open('/help')
    expect(offer()).toBeNull() // for 30 days
    localStorage.clear()
    open('/about')
    expect(offer()).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Not now' }))
    open('/contact')
    expect(offer()).toBeNull()
  })
})
