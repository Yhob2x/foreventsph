import { useId, useState, type FormEvent } from 'react'
import { textareaClass } from '@/components/admin/control-class'
import { MIN_REASON } from '@/components/admin/reason-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { ApiError } from '@/lib/api'

export type OpenTown = { reason: string; costs_confirmed: boolean; gate_confirmed: boolean }

const check = 'flex min-h-11 items-center gap-3 text-sm [&>input]:size-5 [&>input]:shrink-0 [&>input]:accent-brand'

/** Opening another Negros town (WP-5.5, BR-046): a reason for the audit log, and a clear yes for what is not measured or not reached. */
export function OpenTownDialog({ name, gate, pending, error, onConfirm, onClose }: { name: string; gate: 'met' | 'unmet' | 'unknown'; pending: boolean; error: ApiError | null; onConfirm: (values: OpenTown) => void; onClose: () => void }) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [costs, setCosts] = useState(false)
  const [anyway, setAnyway] = useState(false)
  const ready = reason.trim().length >= MIN_REASON && costs && (gate === 'met' || anyway)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready && !pending) onConfirm({ reason: reason.trim(), costs_confirmed: costs, gate_confirmed: anyway })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Open {name}?</DialogTitle>
            <DialogDescription>Customers can search it at once, and businesses can add it as a service area. Businesses must add it themselves, so it starts empty.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5 text-sm">
            <label htmlFor={id} className="font-medium">Why now?</label>
            <textarea id={id} rows={3} required minLength={MIN_REASON} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} aria-describedby={`${id}-hint`} className={textareaClass} />
            <p id={`${id}-hint`} className="text-muted-foreground">The audit log keeps this.</p>
          </div>
          <div className="grid gap-1">
            <label className={check}><input type="checkbox" checked={costs} onChange={(event) => setCosts(event.target.checked)} />The costs are covered, and there is time to review new suppliers.</label>
            {gate !== 'met' && <label className={check}><input type="checkbox" checked={anyway} onChange={(event) => setAnyway(event.target.checked)} />{gate === 'unmet' ? 'The figures for another town are not reached yet.' : 'The figures for another town could not be loaded, so they may not be reached.'} Open it anyway.</label>}
          </div>
          <FormAlert error={error} />
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" className="h-11" disabled={pending} onClick={onClose}>Cancel</Button>
            <Button type="submit" size="lg" className="h-11" disabled={pending || !ready}>{pending ? 'Opening…' : `Open ${name}`}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
