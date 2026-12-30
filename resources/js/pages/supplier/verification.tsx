import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheckIcon } from 'dafyn'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { HelpLink } from '@/components/help/help-link'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { fieldClass } from '@/components/supplier/field-class'
import { SectionCard } from '@/components/supplier/section-card'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { toApiError } from '@/lib/api'
import { toast } from '@/lib/toast'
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
  pending_review: 'An admin is checking your profile, usually within one working day. You can keep editing it.',
  unpublished: 'Your profile is offline. The note at the top of this page says why and how it comes back.',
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

/** People type facebook.com/name, and older links start with http. The server takes https links only. */
const withHttps = (link: string) => {
  const text = link.trim().replace(/^http:\/\//i, '')
  // Only something that looks like an address: other text stays as typed and is refused on send.
  return /^(?!https:)[^\s/]+\.\S+$/i.test(text) ? `https://${text}` : text
}

const emptyEvidence = (): EvidenceInput => ({ type: 'business_document', file: null, url: '', note: '' })

export function SupplierVerificationPage() {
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
    mutationFn: () => submitSupplierVerification(active!.id, note, evidence.map((item) => ({ ...item, url: withHttps(item.url ?? '') }))),
    onSuccess: () => { setNote(''); setEvidence([emptyEvidence()]); setLocalError(null); toast('Proof sent. An admin will check it.'); refresh() },
  })
  useLeaveWarning(note.trim() !== '' || evidence.some((item) => item.file || item.url?.trim() || item.note?.trim()))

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
      setLocalError('Add a file or a link for each proof, or remove the empty one.')
      return
    }
    if (evidence.some((item) => item.file && item.url?.trim())) {
      setLocalError('Use either a file or a link for each proof, not both.')
      return
    }
    if (evidence.some((item) => item.url?.trim() && !/^https:\/\/[^\s/]+\.\S+$/i.test(withHttps(item.url)))) {
      setLocalError('One of the links does not work. Copy it from your browser and paste it again.')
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
  // The server refuses evidence of a suspended business; the banner on top says what to do.
  const canSubmit = status !== 'pending' && status !== 'verified' && active.status !== 'suspended'
  const owner = active.role === 'owner'
  const online = active.status === 'published'

  return (
    <div className="grid grid-cols-1 gap-6 px-4 py-8 sm:px-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">{online ? 'Verification' : 'Review and verification'}</h2>
        {!online && <p className="mt-1 text-sm text-muted-foreground">Two separate checks: one puts your profile online, the other gives you the Verified badge.</p>}
      </header>

      {!online && <SectionCard id="publication-review" title="Go live" description="Your profile is checked before customers can find it. You do not need the Verified badge for this.">
        <p className="mb-3 text-sm">Status: <strong>{businessStatusLabel(active.status)}</strong></p>
        {canSubmitForReview(active.status) ? (
          <Button asChild className="h-11"><Link href={`/supplier/${active.slug}`}>Continue the steps to go live</Link></Button>
        ) : <p className="text-sm text-muted-foreground">{PUBLICATION_NOTE[active.status]}</p>}
      </SectionCard>}

      {query.isPending ? <SkeletonPanel label="Loading verification…" /> : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <>
      <SectionCard id="verification-status" title="Verified badge" description="Shows customers that an admin checked your business is real. It does not rate your work.">
        <p className="text-sm">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[status] ?? 'bg-muted text-muted-foreground'}`}>
            {status === 'verified' && <BadgeCheckIcon aria-hidden="true" className="size-3.5" />}
            {STATUS_LABEL[status] ?? status.replaceAll('_', ' ')}
          </span>
        </p>
        {status === 'pending' && <p className="mt-2 text-sm text-muted-foreground">An admin is checking your business, usually within three working days. The Verified badge shows after approval. You can send more if the admin asks for it.</p>}
        {status === 'verified' && <p className="mt-2 text-sm text-muted-foreground">Your business is verified. If you change its name or Facebook link, the badge is hidden until an admin checks it again.</p>}
        {latest?.decision_reason && <p className="mt-2 text-sm text-muted-foreground">Admin feedback: {latest.decision_reason}</p>}
        {latest?.submitted_at && <p className="mt-1 text-xs text-muted-foreground">Submitted {manilaDate(latest.submitted_at)}</p>}
        {latest && latest.evidence.length > 0 && (
          <div className="mt-3 text-sm">
            <h3 className="font-medium">What you sent</h3>
            <ul className="mt-1 grid gap-0.5 break-words text-muted-foreground">
              {latest.evidence.map((item) => <li key={item.id}>{item.file_name ?? item.url ?? 'File removed'}{item.note && `: ${item.note}`}</li>)}
            </ul>
          </div>
        )}
        {canSubmit && !owner && <p className="mt-2 text-sm">Only the owner can send proof.</p>}
      </SectionCard>

      {canSubmit && owner && (
      <SectionCard id="verification-evidence" title="Show that your business is real" description="Send at least one file or link. For example your business permit, a receipt or contract from a past event, or your business page.">
        <div className="mb-5 rounded-md border border-border bg-muted/40 p-3 text-sm">
          <strong>Government ID is not required.</strong> Do not send PhilSys, passport, driver's license or other personal identity documents.
        </div>
        <HelpLink to="which-proof" className="-mt-3 mb-2">What proof can I send?</HelpLink>
          <form className="grid gap-4" onSubmit={onSubmit}>
            <div className="grid gap-1.5">
              <Label htmlFor="verification-note">Message to the reviewer (optional)</Label>
              <textarea id="verification-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} className={`py-2 ${fieldClass}`} placeholder="Anything that helps us check, for example how long you have been in business." />
            </div>
            {evidence.map((item, index) => (
              <div key={index} className="grid gap-3 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-medium">Proof {index + 1}</h3>
                  {evidence.length > 1 && <Button type="button" variant="outline" className="h-11" onClick={() => setEvidence((current) => current.filter((_, i) => i !== index))}>Remove</Button>}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-type-' + index}>What kind of proof is it?</Label>
                  <select id={'evidence-type-' + index} value={item.type} onChange={(event) => updateEvidence(index, { type: event.target.value as EvidenceInput['type'] })} className={`h-11 ${fieldClass}`}>
                    <option value="business_document">Business document (permit, receipt, contract)</option>
                    <option value="business_page">Business website or page</option>
                    <option value="portfolio">Completed work</option>
                    <option value="other">Something else</option>
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-file-' + index}>Upload a file (PDF, JPG, PNG or WebP, up to 10 MB)</Label>
                  <Input id={'evidence-file-' + index} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => chooseFile(index, event)} />
                  {item.file && (
                    <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                      {item.file.name} · {(item.file.size / 1024 / 1024).toFixed(2)} MB
                      <Button type="button" variant="ghost" className="h-11" onClick={() => updateEvidence(index, { file: null })}>Remove file</Button>
                    </p>
                  )}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-url-' + index}>Or paste a link</Label>
                  <Input id={'evidence-url-' + index} type="text" inputMode="url" autoCapitalize="none" value={item.url ?? ''} disabled={!!item.file} onChange={(event) => updateEvidence(index, { url: event.target.value })} onBlur={() => updateEvidence(index, { url: withHttps(item.url ?? '') })} placeholder="For example facebook.com/yourbusiness" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={'evidence-detail-' + index}>What does this show? (optional)</Label>
                  <Input id={'evidence-detail-' + index} value={item.note ?? ''} maxLength={500} onChange={(event) => updateEvidence(index, { note: event.target.value })} placeholder="Short description for the reviewer" />
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="h-11" onClick={() => setEvidence((current) => [...current, emptyEvidence()])} disabled={evidence.length >= 10}>Add another file or link</Button>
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
