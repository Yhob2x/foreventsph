import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'

const NOTICE = /Open this page in Chrome or Safari to sign in/
const agents = {
  'Messenger on Android': 'Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0.0;]',
  'Facebook on iPhone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.0;FBDV/iPhone14,5]',
  'Messenger on iPhone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0.0.0]',
  'Instagram on iPhone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0',
}
const open = (agent: string) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent)
  render(<GoogleSignInButton onCredential={() => {}} />)
}

describe('Google sign-in inside another app', () => {
  afterEach(() => vi.restoreAllMocks())

  it.each(Object.entries(agents))('%s: says to open a real browser', (_, agent) => {
    open(agent)
    expect(screen.getByText(NOTICE)).toBeInTheDocument()
  })

  it.each([
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ])('stays quiet in a real browser', (agent) => {
    open(agent)
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  it('copies the address of the page, and shows it when the app forbids copying', async () => {
    const user = userEvent.setup() // brings a working clipboard
    open(agents['Messenger on Android'])
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByText(/Link copied/)).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(window.location.href)

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByRole('textbox', { name: 'Page address' })).toHaveValue(window.location.href)
  })
})
