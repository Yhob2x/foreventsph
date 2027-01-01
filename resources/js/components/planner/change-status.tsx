import { useEffect } from 'react'
import type { PlanChange } from '@/components/planner/use-plan-change'

/** Says that a change was saved, or that it was not, wherever the page is scrolled to. */
export function ChangeStatus({ change: { note, error, clear } }: { change: PlanChange }) {
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(clear, 5000)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `clear` is new on every render; only a new note restarts the time
  }, [note])
  return (
    <>
      {/* Always mounted so screen readers announce the text when it changes. */}
      <p role="status" className={note ? 'pointer-events-none fixed inset-x-4 bottom-[calc(var(--tab-bar)+1rem)] z-40 mx-auto w-fit max-w-md rounded-full bg-foreground px-5 py-2.5 text-center text-sm font-semibold text-white shadow-md' : 'sr-only'}>{note}</p>
      {error && (
        <div className="fixed inset-x-4 bottom-[calc(var(--tab-bar)+1rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-lg border border-destructive/30 bg-white py-1 pr-1 pl-4 shadow-md">
          <p role="alert" className="min-w-0 flex-1 py-2 text-sm text-destructive">Not saved. {error.message}</p>
          <button type="button" onClick={clear} className="min-h-11 rounded-md px-3 text-sm font-semibold hover:bg-muted">Close</button>
        </div>
      )}
    </>
  )
}
