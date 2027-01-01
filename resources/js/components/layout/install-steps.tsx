import { ShareIcon } from 'dafyn'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { closeInstallSteps } from '@/lib/install-app'

/** iPhone and iPad have no install button for sites, so this says where the browser keeps it. */
export function InstallSteps() {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) closeInstallSteps() }}>
      <DialogContent>
        <DialogTitle className="pr-10 text-lg font-semibold">Install foreventsPh</DialogTitle>
        <DialogDescription>It takes three taps in your browser.</DialogDescription>
        <ol className="grid list-decimal gap-3 pl-5 text-base">
          <li>Tap Share <ShareIcon aria-hidden="true" className="inline size-5 align-text-bottom" /> in the browser’s bar.</li>
          <li>Choose “Add to Home Screen”.</li>
          <li>Tap Add.</li>
        </ol>
      </DialogContent>
    </Dialog>
  )
}
