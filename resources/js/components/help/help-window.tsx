import { lazy, Suspense } from 'react'
import { SkeletonPanel } from '@/components/skeletons'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const HelpChat = lazy(() => import('@/components/help/help-chat').then((module) => ({ default: module.HelpChat })))

/** The window of HelpDialog. */
export function HelpWindow({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
