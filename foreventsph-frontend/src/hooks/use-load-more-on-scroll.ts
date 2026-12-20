import { useCallback, useEffect, useRef } from 'react'

/**
 * Endless scroll (WP-2.2c): calls `onLoad` when the sentinel comes within 600 px of the screen.
 * `loadedPages` changes after each load, so a sentinel still in view loads the next page too.
 * `supported` is false without IntersectionObserver; the caller then shows a Load more button.
 */
export function useLoadMoreOnScroll(onLoad: () => void, enabled: boolean, loadedPages: number) {
  const supported = typeof IntersectionObserver !== 'undefined'
  const latest = useRef(onLoad)
  const enabledRef = useRef(enabled)
  useEffect(() => {
    latest.current = onLoad
    enabledRef.current = enabled
  })
  const observer = useRef<IntersectionObserver | null>(null)
  // The observer only fires on change: if the sentinel is still in view when loading finishes
  // (a short page), load again instead of stalling.
  const visible = useRef(false)
  useEffect(() => {
    if (enabledRef.current && visible.current) latest.current()
  }, [loadedPages])
  const ref = useCallback(
    (node: HTMLElement | null) => {
      observer.current?.disconnect()
      observer.current = null
      if (!node || !supported) return
      observer.current = new IntersectionObserver(
        (entries) => {
          visible.current = entries.some((entry) => entry.isIntersecting)
          if (visible.current && enabledRef.current) latest.current()
        },
        { rootMargin: '600px' },
      )
      observer.current.observe(node)
    },
    [supported],
  )
  return { ref, supported }
}
