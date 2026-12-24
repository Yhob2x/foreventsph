import { LoaderIcon } from 'dafyn'
import { useEffect, useState, type ComponentType } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/**
 * Downloads a layer the first time it opens (FE-23), so browsing pages stay light. The page stays usable meanwhile, and
 * the layer adds its own Back entry only once it is there. Plain state, not Suspense: that holds content back for 300 ms.
 */
function onDemand<P extends { onClose: () => void }>(load: () => Promise<ComponentType<P>>) {
  let Loaded: ComponentType<P> | undefined
  return function OnDemand(props: P) {
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>(Loaded ? 'ready' : 'loading')
    useEffect(() => {
      if (Loaded) return
      let open = true
      load().then(
        (component) => {
          Loaded = component
          if (open) setState('ready')
        },
        () => {
          if (open) setState('failed')
        },
      )
      return () => {
        open = false
      }
    }, [])
    // Still downloading: Escape or Back cancels it, before the page underneath reacts to the key.
    const { onClose } = props
    useEffect(() => {
      if (state !== 'loading') return
      const escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }
      document.addEventListener('keydown', escape, true)
      window.addEventListener('popstate', onClose)
      return () => {
        document.removeEventListener('keydown', escape, true)
        window.removeEventListener('popstate', onClose)
      }
    }, [state, onClose])
    if (state === 'ready' && Loaded) return <Loaded {...props} />
    if (state === 'failed') {
      return (
        <Dialog open onOpenChange={(open) => { if (!open) props.onClose() }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>This could not be opened</DialogTitle>
              <DialogDescription>Check your connection, then reload the page.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={props.onClose}>Close</Button>
              <Button type="button" size="lg" onClick={() => window.location.reload()}>Reload page</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )
    }
    return (
      <p role="status" className="fixed inset-x-0 top-20 z-50 mx-auto flex w-fit items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-white">
        <LoaderIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> Opening…
      </p>
    )
  }
}

export const PhotoViewer = onDemand(() => import('@/components/public/photo-viewer').then((module) => module.PhotoViewer))
export const SupplierInquiryDialog = onDemand(() => import('@/components/public/supplier-inquiry-dialog').then((module) => module.SupplierInquiryDialog))
export const AddToPlanDialog = onDemand(() => import('@/components/planner/add-to-plan-dialog').then((module) => module.AddToPlanDialog))
