import { useSyncExternalStore } from 'react'
import { router } from '@inertiajs/react'

/** Chrome, Edge and Samsung Internet send this when the site can be installed; other browsers never do. */
type InstallPrompt = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
/** `prompt`: the browser asks. `ios`: only the visitor can do it, from Safari's Share menu, so we show how. */
type State = { way: 'prompt' | 'ios' | null; /** Offer it at the top of the page. Decided when a page opens, so nothing moves while it is read. */ offer: boolean; /** The steps for iPhone are open. */ steps: boolean }

const HIDDEN_KEY = 'install-app-hidden-until'
const HIDE_DAYS = 30
let waiting: InstallPrompt | null = null
let state: State = { way: null, offer: false, steps: false }
const listeners = new Set<() => void>()

function set(changes: Partial<State>) {
  state = { ...state, ...changes }
  listeners.forEach((changed) => changed())
}

/** Opened from the home screen already. */
const installed = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

function hiddenBefore() {
  try {
    return Number(localStorage.getItem(HIDDEN_KEY)) > Date.now()
  } catch {
    return false // storage is blocked
  }
}

/** Call once at the start: the browser sends its event early and only once. */
export function installAppPrompt() {
  if (installed()) return
  // Browsers inside Messenger, Facebook and others cannot add to the home screen.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && !/FBAN|FBAV|FB_IAB|Instagram/.test(navigator.userAgent)
  if (ios) set({ way: 'ios' })
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault() // we offer it ourselves
    waiting = event as InstallPrompt
    set({ way: 'prompt' })
  })
  window.addEventListener('appinstalled', () => { waiting = null; set({ way: null, offer: false }) })
  // Not on the first page: the visitor came for something. A filter changes the address, not the page.
  let path = window.location.pathname
  router.on('navigate', () => {
    if (window.location.pathname === path) return
    path = window.location.pathname
    set({ offer: state.way !== null && !hiddenBefore() })
  })
}

export async function startInstall() {
  if (state.way === 'ios') return set({ steps: true })
  const prompt = waiting
  if (!prompt) return
  waiting = null // a prompt works once
  await prompt.prompt()
  const { outcome } = await prompt.userChoice
  set({ way: null, offer: false })
  if (outcome === 'dismissed') hideInstall()
}

export const closeInstallSteps = () => set({ steps: false })

export function hideInstall() {
  try {
    localStorage.setItem(HIDDEN_KEY, String(Date.now() + HIDE_DAYS * 86_400_000))
  } catch { /* storage is blocked: hidden until the next page */ }
  set({ offer: false })
}

export function useInstallApp() {
  return useSyncExternalStore((changed) => { listeners.add(changed); return () => listeners.delete(changed) }, () => state)
}
