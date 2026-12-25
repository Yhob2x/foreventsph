import { Link } from '@inertiajs/react'
import { CheckCircleIcon, CloseIcon, WarningIcon } from 'dafyn'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { currentToast, dismissToast, subscribeToToasts, type Toast } from '@/lib/toast'

const SHOWN_MS = 6000
const actionClass = 'inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-semibold underline underline-offset-4 hover:bg-white/10'

function Message({ item }: { item: Toast }) {
  // The time stops while someone points at the message or has focus in it.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const timer = setTimeout(dismissToast, SHOWN_MS)
    return () => clearTimeout(timer)
  }, [held])
  const { action } = item
  const Icon = item.tone === 'error' ? WarningIcon : CheckCircleIcon
  return (
    <div
      // An open dialog closes on a press outside it; pressing this message is not that.
      onPointerDown={(event) => event.stopPropagation()}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto flex max-w-md items-center gap-2 rounded-lg bg-foreground py-1 pr-1 pl-4 text-white shadow-lg animate-in fade-in-0 slide-in-from-bottom-2 duration-150"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <p className="min-w-0 flex-1 py-2 text-sm">{item.message}</p>
      {action && ('href' in action
        ? <Link href={action.href} onClick={dismissToast} className={actionClass}>{action.label}</Link>
        : <button type="button" onClick={() => { dismissToast(); action.onClick() }} className={actionClass}>{action.label}</button>)}
      <button type="button" aria-label="Close message" onClick={dismissToast} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10">
        <CloseIcon aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

/**
 * The one place toasts appear (`toast()` in lib/toast.ts). The live region is always in the page, so screen readers
 * announce the text; Radix dialogs leave live regions readable. It sits above Home's footer bar and the phone Message bar,
 * and at the top while a dialog is open, whose buttons are at the bottom.
 */
export function Toaster() {
  const item = useSyncExternalStore(subscribeToToasts, currentToast)
  return (
    <div aria-live="polite" aria-atomic="true" data-toaster className="pointer-events-none fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-60 flex justify-center in-[body:has([role=dialog])]:top-4 in-[body:has([role=dialog])]:bottom-auto lg:bottom-16 lg:in-[body:has([role=dialog])]:bottom-auto">
      {item && <Message key={item.id} item={item} />}
    </div>
  )
}
