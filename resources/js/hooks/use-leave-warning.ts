import { router } from '@inertiajs/react'
import { use, useEffect, useId } from 'react'
import { backGuards } from '@/hooks/use-back-to-close'
import { usePageUrl } from '@/hooks/use-search-params'
import { UnsavedContext, confirmDiscard } from '@/lib/unsaved'

let editors = 0 // open editors that hold unsaved work
let free = false // the user already agreed to lose it

// Several forms can be open at once (the sections of the profile dialog): one event is one question.
let asked: { event: Event; leave: boolean } | null = null
const leaves = (event: Event) => {
  if (asked?.event !== event) asked = { event, leave: confirmDiscard() }
  return asked.leave
}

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
    // Not a listener of its own: on `window` even a capture listener runs after Inertia's, which opens the previous page.
    const back = (event: PopStateEvent) => {
      const samePage = window.location.pathname === pathname && window.location.search === search // only a #hash changed
      if (samePage || leaves(event)) return false
      // shortcut: after the Forward button this puts the page one step later in the history, where nothing is lost.
      window.history.pushState(state, '', href)
      return true
    }
    const stopLinks = router.on('before', (event) => {
      if (!event.detail.visit.prefetch && !free && !leaves(event)) event.preventDefault()
    })
    window.addEventListener('beforeunload', unload)
    backGuards.add(back)
    return () => {
      editors--
      stopLinks()
      window.removeEventListener('beforeunload', unload)
      backGuards.delete(back)
    }
  }, [dirty, href, pathname, search])
}

/** A form section holds unsaved changes: its dialog asks before it closes (UnsavedContext), and the page before it is left. */
export function useReportUnsaved(dirty: boolean) {
  const sections = use(UnsavedContext)
  const id = useId()
  useEffect(() => {
    if (!sections || !dirty) return
    sections.add(id)
    return () => void sections.delete(id)
  }, [dirty, id, sections])
  useLeaveWarning(dirty)
}
