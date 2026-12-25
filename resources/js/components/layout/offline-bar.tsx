import { useSyncExternalStore } from 'react'

function subscribe(changed: () => void) {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

/**
 * Last row of a sticky header while the device has no connection (UI_UX_GUIDELINES §14). The live region is always in the
 * page, so screen readers announce the text. `data-offline` makes `--header-height` taller (app.css).
 */
export function OfflineBar() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine)
  return (
    <div aria-live="polite">
      {offline && <p data-offline className="flex min-h-9 items-center justify-center bg-foreground px-4 py-1 text-center text-sm text-white">You’re offline. Some content may be outdated.</p>}
    </div>
  )
}
