import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheckIcon } from 'dafyn'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { fieldClass } from '@/components/supplier/field-class'
import { PublishSteps } from '@/components/supplier/publish-card'
import { SectionCard } from '@/components/supplier/section-card'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useBusiness } from '@/hooks/use-business'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey } from '@/lib/supplier/api'
import { manilaDate } from '@/lib/supplier/billing'
import { businessStatusLabel, canSubmitForReview } from '@/lib/supplier/status'
import {
  getSupplierVerification, supplierVerificationKey, submitSupplierVerification,
  type EvidenceInput,
} from '@/lib/supplier/verification-api'

/** All files of one submission together; the server refuses a larger request. */
const MAX_TOTAL_BYTES = 50 * 1024 * 1024
/** Mirrors the evidence rules of SupplierVerificationController::store. */
const MAX_FILE_BYTES = 10 * 1024 * 1024
const acceptedFile = (file: File) => file.size <= MAX_FILE_BYTES
  && (/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type) || /\.(pdf|jpe?g|png|webp)$/i.test(file.name))
/** Why there is nothing to submit in this status. */
const PUBLICATION_NOTE: Record<string, string> = {
  pending_review: 'An admin is checking your profile. You can keep editing it.',
  published: 'Customers can find your profile. Your edits appear right away.',
  unpublished: 'foreventsPh took your profile offline. Only an admin can publish it again.',
  suspended: 'Your business is suspended, so it cannot be submitted.',
}

/** Verification status badge (App\Enums\VerificationStatus values), in sentence case. */
const STATUS_LABEL: Record<string, string> = {
  not_submitted: 'Not submitted', pending: 'Pending review', needs_info: 'Needs more information',
  verified: 'Verified', rejected: 'Rejected', revoked: 'Revoked',
}
const STATUS_TONE: Record<string, string> = {
  verified: 'bg-success/10 text-success', pending: 'bg-warning/10 text-warning',
}

const emptyEvidence = (): EvidenceInput => ({ type: 'business_document', file: null, url: '', note: '' })

export function SupplierVerificationPage() {
  usePageTitle('Business verification')
  const { active } = useActiveBusiness()
  const client = useQueryClient()
  const [note, setNote] = useState('')
  const [evidence, setEvidence] = useState<EvidenceInput[]>([emptyEvidence()])
  const [localError, setLocalError] = useState<string | null>(null)
  const query = useQuery({
    queryKey: supplierVerificationKey(active?.id ?? ''),
    queryFn: () => getSupplierVerification(active!.id),
    enabled: !!active?.id,
  })
  const refresh = () => {
    if (!active) return
    void client.invalidateQueries({ queryKey: supplierVerificationKey(active.id) })
    // The profile column and the dashboard show both statuses.
    void client.invalidateQueries({ queryKey: businessKey(active.id) })
  }
  const submit = useMutation({
    mutationFn: () => submitSupplierVerification(active!.id, note, evidence),
    onSuccess: () => { setNote(''); setEvidence([emptyEvidence()]); setLocalError(null); refresh() },
  })
  useLeaveWarning(note.trim() !== '' || evidence.some((item) => item.file || item.url?.trim() || item.note?.trim()))
  const profile = useBusiness(active?.id).data

  function updateEvidence(index: number, changes: Partial<EvidenceInput>) {
    setEvidence((current) => current.map((item, i) => i === index ? { ...item, ...changes } : item))
  }
  function chooseFile(index: number, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!acceptedFile(file)) {
      setLocalError(`Not added: ${file.name}. Choose a PDF, JPG, PNG or WebP file of 10 MB or smaller.`)
      return
    }
    setLocalError(null)
    updateEvidence(index, { file, url: '' })
  }
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError(null)
    if (evidence.length === 0 || evidence.some((item) => !item.file && !item.url?.trim())) {
      setLocalError('Add a file or an HTTPS link for every evidence item.')
      return
    }
    if (evidence.some((item) => item.file && item.url?.trim())) {
      setLocalError('Each evidence item must use either a file or a link, not both.')
      return
    }
    if (evidence.some((item) => item.url && !item.url.startsWith('https://'))) {
      setLocalError('Evidence links must use HTTPS.')
      return
    }
    if (evidence.reduce((total, item) => total + (item.file?.size ?? 0), 0) > MAX_TOTAL_BYTES) {
      setLocalError('These files are larger than 50 MB together. Remove one, or use smaller files.')
      return
    }
    submit.mutate()
  }

  if (!active) return <AddBusiness />

  const status = query.data?.status ?? 'not_submitted'
  const latest = query.data?.latest
  const canSubmit = status !== 'pending' && status !== 'verified'
  const owner = active.role === 'owner'

  return (
    <div className="grid grid-cols-1 gap-6 px-4 py-8 sm:px-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Review and verification</h2>
        <p className="mt-1 text-sm text-muted-foreground">Get your profile published, and prove your business is real for the Verified badge.</p>
      </header>

      <SectionCard id="publication-review" title="Go live" description="An admin reviews your profile before it appears in search. This is separate from the Verified badge below.">
        <p className="mb-3 text-sm">Status: <strong>{businessStatusLabel(active.status)}</strong></p>
        {canSubmitForReview(active.status) ? (
          profile ? <PublishSteps business={profile} /> : <SkeletonPanel label="Loading…" />
        ) : <p className="text-sm text-muted-foreground">{PUBLICATION_NOTE[active.status]}</p>}
      </SectionCard>

      {query.isPending ? <SkeletonPanel label="Loading verification…" /> : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <>
      <SectionCard id="verification-status" title="Verification status" description="Verification confirms business activity only. It is not a quality guarantee or identity check.">
        <p className="text-sm">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[status] ?? 'bg-muted text-muted-foreground'}`}>
            {status === 'verified' && <BadgeCheckIcon aria-hidden="true" className="size-3.5" />}
            {STATUS_LABEL[status] ?? status.replaceAll('_', ' ')}
          </span>
        </p>
        {status === 'pending' && <p className="mt-2 text-sm text-muted-foreground">An admin is checking your business. The Verified badge shows after approval. You can send evidence again if the admin asks for more.</p>}
        {status === 'verified' && <p className="mt-2 text-sm text-muted-foreground">Your business is verified. If you change its name or Facebook Page, the badge is hidden until an admin checks it again.</p>}
        {latest?.decision_reason && <p className="mt-2 text-sm text-muted-foreground">Admin feedback: {latest.decision_reason}</p>}
        {latest?.submitted_at && <p className="mt-1 text-xs text-muted-foreground">Submitted {manilaDate(latest.submitted_at)}</p>}
        {canSubmit && !owner && <p className="mt-2 text-sm">Only the owner can submit business evidence.</p>}
      </SectionCard>

      {canSubmit && owner && (
      <SectionCard id="verification-evidence" title="Submit business evidence" description="Upload supporting files or provide HTTPS links. Examples include business pages, records of completed services, or other evidence of genuine business activity.">
        <div className="mb-5 rounded-md border border-border bg-muted/40 p-3 text-sm">
          <strong>Government ID is not required.</strong> Do not upload PhilSys, passport, driver's license or other personal identity documents.
        </div>
          <form className="grid gap-4" onSubmit={onSubmit}>
            <div className="grid gap-1.5">
              <Label htmlFor="verification-note">Message to the reviewer (optional)</Label>
              <textarea id="verification-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} className={`py-2 ${fieldClass}`} placeholder="Briefly explain what your evidence shows." />
            </div>
            {evidence.map((item, index) => (
              <div key={index} className="grid gap-3 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-medium">Evidence {index + 1}</h3>
                  {evidence.length > 1 && <Button type="button" variant="outline" className="h-11" onClick={() => setEvidence((current) => current.filter((_, i) => i !== index))}>Remove</Button>}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-type-' + index}>Evidence category</Label>
                  <select id={'evidence-type-' + index} value={item.type} onChange={(event) => updateEvidence(index, { type: event.target.value as EvidenceInput['type'] })} className={`h-11 ${fieldClass}`}>
                    <option value="business_document">Business document</option>
                    <option value="business_page">Business website or page</option>
                    <option value="portfolio">Completed work or portfolio</option>
                    <option value="other">Other business evidence</option>
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-file-' + index}>Upload file (PDF, JPG, PNG or WebP · up to 10 MB)</Label>
                  <Input id={'evidence-file-' + index} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => chooseFile(index, event)} />
                  {item.file && (
                    <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                      {item.file.name} · {(item.file.size / 1024 / 1024).toFixed(2)} MB
                      <Button type="button" variant="ghost" className="h-11" onClick={() => updateEvidence(index, { file: null })}>Remove file</Button>
                    </p>
                  )}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-url-' + index}>Or evidence link (HTTPS)</Label>
                  <Input id={'evidence-url-' + index} type="url" value={item.url ?? ''} disabled={!!item.file} onChange={(event) => updateEvidence(index, { url: event.target.value })} placeholder="https://…" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-detail-' + index}>What does this show? (optional)</Label>
                  <Input id={'evidence-detail-' + index} value={item.note ?? ''} maxLength={500} onChange={(event) => updateEvidence(index, { note: event.target.value })} placeholder="Short description for the reviewer" />
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="h-11" onClick={() => setEvidence((current) => [...current, emptyEvidence()])} disabled={evidence.length >= 10}>Add another evidence item</Button>
            </div>
            {localError && <p role="alert" className="text-sm text-destructive">{localError}</p>}
            {submit.isError && <FormAlert error={withFieldMessage(submit.error)} />}
            <div><Button type="submit" className="h-11" disabled={submit.isPending}>{submit.isPending ? 'Submitting…' : 'Submit for verification'}</Button></div>
          </form>
      </SectionCard>
      )}
      </>}
    </div>
  )
}

export default SupplierVerificationPage
