import { usePage } from '@inertiajs/react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { SkeletonPanel } from '@/components/skeletons'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { onOpenHelp, openHelp } from '@/lib/help'

const HelpChat = lazy(() => import('@/components/help/help-chat').then((module) => ({ default: module.HelpChat })))

/** One per layout. Opened from anywhere with `openHelp`. */
export function HelpDialog() {
  const [open, setOpen] = useState(false)
  useEffect(() => onOpenHelp(() => setOpen(true)), [])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Help</DialogTitle>
          <DialogDescription>Common questions, or a message to foreventsPh.</DialogDescription>
        </DialogHeader>
        <Suspense fallback={<SkeletonPanel label="Loading Help…" lines={4} />}><HelpChat /></Suspense>
      </DialogContent>
    </Dialog>
  )
}

/** Opens Help. Tells a visitor, who has no notifications, that an answer came in. */
export function HelpButton({ className }: { className?: string }) {
  const { helpAnswered } = usePage<{ helpAnswered?: boolean }>().props
  return (
    <button type="button" aria-haspopup="dialog" onClick={openHelp} className={className}>
      Help{helpAnswered && <span className="ml-1.5 rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">1 answer</span>}
    </button>
  )
}
