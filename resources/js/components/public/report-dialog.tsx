import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'
import { toApiError } from '@/lib/api'
import { REPORT_REASONS, submitReport, type ReportReason, type ReportTarget } from '@/lib/public/reports'

const fieldClass = 'mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal outline-none sm:text-sm focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30'

/**
 * Report a photo, a profile (WP-2.11) or a received inquiry message (WP-2.6). Signed-in visitors are known by their account, so the email
 * field is not shown. The supplier never sees who reported.
 */
export function ReportDialog({ target, subject, onClose }: { target: ReportTarget; /** e.g. "this photo" */ subject: string; onClose: () => void }) {
  const me = useMe()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [email, setEmail] = useState('')
  // Mounted on demand (no Radix trigger), so focus goes back to whatever opened it.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const send = useMutation({
    mutationFn: () => submitReport({
      target,
      reason: reason!,
      ...(details.trim() ? { details: details.trim() } : {}),
      ...(!me.data && email.trim() ? { reporter_email: email.trim() } : {}),
    }),
  })
  const needsDetails = reason === 'other'
  const isMessage = target.type === 'inquiry_message'
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!reason || (needsDetails && !details.trim()) || send.isPending) return
    send.mutate()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className="sm:max-w-lg"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          opener?.focus()
        }}
      >
        {send.isSuccess ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Report sent</DialogTitle>
              <DialogDescription role="status">{send.data}</DialogDescription>
            </DialogHeader>
            <DialogFooter><Button type="button" size="lg" onClick={onClose}>Done</Button></DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Report {subject}</DialogTitle>
              <DialogDescription>Tell foreventsPh what is wrong. An admin reviews every report{isMessage ? ' and can read this message. The sender' : '. The supplier'} is not told who reported.</DialogDescription>
            </DialogHeader>
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-sm font-medium">Reason</legend>
              {REPORT_REASONS.filter((item) => !isMessage || item.value !== 'copyright').map((item) => (
                <label key={item.value} className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="radio" name="reason" value={item.value} required checked={reason === item.value} onChange={() => setReason(item.value)} />
                  {item.label}
                </label>
              ))}
            </fieldset>
            <label className="block text-sm font-medium">
              {needsDetails ? 'Details' : 'Details (optional)'}
              <textarea value={details} onChange={(event) => setDetails(event.target.value)} required={needsDetails} maxLength={1000} rows={3} className={fieldClass} />
            </label>
            {!me.data && (
              <label className="block text-sm font-medium">
                Your email (optional)
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={255} autoComplete="email" className={fieldClass} />
                <span className="mt-1 block text-xs font-normal text-muted-foreground">Only foreventsPh admins see it, in case they need to ask you something.</span>
              </label>
            )}
            {send.isError && <FormAlert error={toApiError(send.error)} />}
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={onClose}>Cancel</Button>
              <Button type="submit" size="lg" disabled={!reason || (needsDetails && !details.trim()) || send.isPending}>
                {send.isPending ? 'Sending…' : 'Send report'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
