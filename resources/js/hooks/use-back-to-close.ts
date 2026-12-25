import { router } from '@inertiajs/react'
import { useEffect, useLayoutEffect, useRef } from 'react'

/** Answers the next Back press while a layer is open; null passes it on to Inertia. */
let onBack: (() => void) | null = null

/**
 * Must run before Inertia starts (called first in app.tsx): browsers call window popstate listeners in the order they
 * were added, and only the first one can keep Inertia from re-rendering the page and scrolling it to the top.
 */
export function installBackToClose() {
  window.addEventListener('popstate', (event) => {
    if (!onBack) return
    event.stopImmediatePropagation()
    const handle = onBack
    onBack = null
    handle()
  })
}

/**
 * Lets the browser's Back button close a full-screen layer. Adds one history entry with the page's own state while
 * the layer is open; the page behind keeps its scroll and data. One layer at a time.
 * Links inside the layer use `replace`, so they take over that entry and Back returns to the page in one press.
 * Returns the function for the layer's own close button, which takes that entry away again.
 */
export function useBackToClose(onClose: () => void): () => void {
  const latest = useRef(onClose)
  const added = useRef(false)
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
    onBack = handle
    return () => {
      if (onBack === handle) onBack = null
    }
  }, [])

  return () => {
    if (added.current) {
      added.current = false
      latest.current()
      // Answered here too: only our own entry goes away, the page stays as it is.
      onBack = () => {}
      window.history.back()
      return
    }
    latest.current()
  }
}
