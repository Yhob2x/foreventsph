import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/** Opens the receipt picture of a payment (WP-4.10). It is loaded only when opened: the server records who looked. */
export function ReceiptButton({ src, about, className }: { src: string; /** Whose payment, for the title. */ about: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <>
      <Button type="button" size="sm" variant="outline" className={className} aria-label={`View receipt: ${about}`} onClick={() => { setFailed(false); setOpen(true) }}>View receipt</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Receipt</DialogTitle>
            <DialogDescription>{about}</DialogDescription>
          </DialogHeader>
          {failed ? <p role="alert" className="text-sm">The receipt could not be loaded. Close this window and try again.</p>
            : <img src={src} alt={`Receipt: ${about}`} className="mx-auto max-w-full" onError={() => setFailed(true)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
