import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Props = { open: boolean; title: string; description: ReactNode; confirmLabel: string; dismissLabel?: string; /** For a step that takes nothing away. */ isSafe?: boolean; onConfirm: () => void; onClose: () => void }

/** Asks before a change that affects others; the page shows progress and errors after confirming. */
export function ConfirmDialog({ open, title, description, confirmLabel, dismissLabel = 'Cancel', isSafe = false, onConfirm, onClose }: Props) {
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" size="lg" className="h-11" onClick={onClose}>{dismissLabel}</Button>
          <Button variant={isSafe ? 'default' : 'destructive'} size="lg" className="h-11" onClick={onConfirm}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
