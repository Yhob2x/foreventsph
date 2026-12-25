import { router } from '@inertiajs/react'
import { toast } from '@/lib/toast'

const RELOADED = 'reloaded-for-missing-file'

/**
 * After a new release an open tab can ask for a page file that is gone: load the new version once. Again within ten
 * seconds means the file is really missing, and reloading would never end.
 */
export function installMissingFileReload(reload = () => window.location.reload()) {
  window.addEventListener('vite:preloadError', () => {
    if (!navigator.onLine) return // the file is not gone, and a reload would lose the page
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) < 10_000) return
      sessionStorage.setItem(RELOADED, String(Date.now()))
    } catch {
      return // no storage: without the time of the last reload there is no way to stop
    }
    reload()
  })
}

/** A link that cannot load its page otherwise does nothing the visitor can see. */
export function installFailedPageMessage() {
  router.on('networkError', () => toast('That page could not be opened. Check your connection and try again.', { tone: 'error' }))
}

/** Reads the title of the page out after each move to another address: without a full page load, screen readers stay silent. */
export function installPageAnnouncer() {
  const region = document.createElement('p')
  region.setAttribute('role', 'status')
  region.className = 'sr-only'
  document.body.append(region)
  let pathname = window.location.pathname
  let moved = false
  let timer = 0
  // The new page sets its title after it is drawn.
  const say = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => { region.textContent = document.title }, 200)
  }
  router.on('navigate', () => {
    if (window.location.pathname === pathname) return
    pathname = window.location.pathname
    moved = true
    say()
  })
  // Some pages know their title only after their data has loaded, such as a supplier's name.
  new MutationObserver(() => { if (moved && document.title !== region.textContent) say() })
    .observe(document.head, { childList: true, subtree: true, characterData: true })
}
