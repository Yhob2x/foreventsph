import { router } from '@inertiajs/react'
import { useEffect, useLayoutEffect, useRef } from 'react'

/** The open layers, topmost last: a Back press closes that one. Empty passes the press on to Inertia. */
const layers: (() => void)[] = []

/** Asked when no layer takes the press; one that answers true keeps the page (unsaved changes). */
export const backGuards = new Set<(event: PopStateEvent) => boolean>()

/**
 * Must run before Inertia starts (called first in app.tsx): browsers call window popstate listeners in the order they
 * were added, and only the first one can keep Inertia from re-rendering the page and scrolling it to the top.
 */
export function installBackToClose() {
  window.addEventListener('popstate', (event) => {
    const handle = layers.pop()
    if (handle) {
      event.stopImmediatePropagation()
      handle()
    } else if ([...backGuards].some((keeps) => keeps(event))) event.stopImmediatePropagation()
  })
}

/**
 * Lets the browser's Back button close a full-screen layer. Adds one history entry with the page's own state while
 * the layer is open; the page behind keeps its scroll and data. A layer may open above another (a photo above its album).
 * Links inside the layer use `replace`, so they take over that entry and Back returns to the page in one press.
 * Returns the function for the layer's own close button, which takes that entry away again.
 */
export function useBackToClose(onClose: () => void): () => void {
  const latest = useRef(onClose)
  const added = useRef(false)
  const own = useRef<(() => void) | null>(null)
  useEffect(() => {
    latest.current = onClose
  })
  // Before the layer is on screen: a Back press right after it appears must close it, not leave the page.
  useLayoutEffect(() => {
    if (!added.current) {
      added.current = true
      window.history.pushState(window.history.state, '', window.location.href)
    }
    const handle = () => {
      router.cancelAll({ prefetch: false }) // a link pressed just before Back must not open after all
      added.current = false
      latest.current()
    }
    own.current = handle
    layers.push(handle)
    return () => {
      const at = layers.indexOf(handle)
      if (at >= 0) layers.splice(at, 1)
    }
  }, [])

  return () => {
    if (added.current) {
      added.current = false
      latest.current()
      // Answered here too: only our own entry goes away, the page and the layer below stay as they are.
      const at = layers.findIndex((layer) => layer === own.current)
      layers.splice(at < 0 ? layers.length : at, 1, () => {})
      window.history.back()
      return
    }
    latest.current()
  }
}
