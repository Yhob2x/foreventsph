import { router } from '@inertiajs/react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'
import { ErrorBoundary } from '@/components/error-boundary'
import { isInAppBrowser } from '@/lib/in-app-browser'
import { installMissingFileReload, installPageAnnouncer } from '@/lib/page-events'

vi.mock('@/lib/env', () => ({ env: { VITE_GOOGLE_CLIENT_ID: 'test-client' } }))

const messenger = 'Mozilla/5.0 (Linux; Android 14; SM-A155F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0;]'
const iphoneFacebook = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0;]'
const chrome = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'

afterEach(() => vi.restoreAllMocks())

describe('Sign-in inside another app', () => {
  it.each([[messenger, true], [iphoneFacebook, true], [chrome, false], [safari, false]])('%s → %s', (agent, inApp) => expect(isInAppBrowser(agent)).toBe(inApp))

  it('says how to open the page in a browser, and copies the link', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(messenger)
    const user = userEvent.setup()
    render(<GoogleSignInButton onCredential={vi.fn()} />)
    expect(screen.getByText('Open this page in Chrome or Safari to sign in')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByRole('button', { name: 'Link copied' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(window.location.href)
  })
})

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
