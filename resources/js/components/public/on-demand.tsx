import { LoaderIcon } from 'dafyn'
import { useEffect, useState, type ComponentType } from 'react'
import { Button } from '@/components/ui/button'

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
    // Still downloading, or failed: Escape or Back cancels it, before the page underneath reacts to the key.
    const { onClose } = props
    useEffect(() => {
      if (state === 'ready') return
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
      // Plain markup: a dialog component would have to be downloaded first, by every visitor.
      return (
        <div role="alertdialog" aria-label="This could not be opened" aria-describedby="open-failed" className="fixed inset-x-4 top-20 z-50 mx-auto max-w-sm rounded-xl border border-border bg-background p-4 text-sm shadow-lg">
          <p className="font-semibold">This could not be opened</p>
          <p id="open-failed" className="mt-1 text-muted-foreground">Check your connection, then reload the page.</p>
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" variant="outline" size="lg" autoFocus onClick={onClose}>Close</Button>
            <Button type="button" size="lg" onClick={() => window.location.reload()}>Reload page</Button>
          </div>
        </div>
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
