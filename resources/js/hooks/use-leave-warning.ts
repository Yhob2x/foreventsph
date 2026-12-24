import { router } from '@inertiajs/react'
import { useEffect } from 'react'
import { usePageUrl } from '@/hooks/use-search-params'
import { confirmDiscard } from '@/lib/unsaved'

let editors = 0 // open editors that hold unsaved work
let free = false // the user already agreed to lose it

/** For an action that ends the page another way, such as signing out: ask before it starts. */
export const mayLeave = () => editors === 0 || confirmDiscard()
/** After `mayLeave`: the visit that follows does not ask a second time. */
export const leaveFreely = () => { free = true }

/** Asks before unsaved changes are lost: closing the tab, a link to another page, or the browser's Back button. */
export function useLeaveWarning(dirty: boolean) {
  const { href, pathname, search } = usePageUrl()
  useEffect(() => {
    if (!dirty) return
    const { state } = window.history
    editors++
    free = false
    const unload = (event: BeforeUnloadEvent) => event.preventDefault()
    // Capture: runs before Inertia's own listener, which would already open the previous page.
    const back = (event: PopStateEvent) => {
      const samePage = window.location.pathname === pathname && window.location.search === search // only a #hash changed
      if (samePage || confirmDiscard()) return
      event.stopImmediatePropagation()
      window.history.pushState(state, '', href)
    }
    const stopLinks = router.on('before', (event) => {
      if (!event.detail.visit.prefetch && !free && !confirmDiscard()) event.preventDefault()
    })
    window.addEventListener('beforeunload', unload)
    window.addEventListener('popstate', back, true)
    return () => {
      editors--
      stopLinks()
      window.removeEventListener('beforeunload', unload)
      window.removeEventListener('popstate', back, true)
    }
  }, [dirty, href, pathname, search])
}
