import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { toApiError, type ApiError } from '@/lib/api'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount, peso } from '@/lib/format/price'
import {
  getPackages, packagesKey, saveProposal, sendProposal, withdrawProposal,
  type ProposalInput, type SupplierLead, type SupplierProposal,
} from '@/lib/supplier/api'
import { manilaDate } from '@/lib/supplier/billing'
import { lineCents, PROPOSAL_STATUS_LABEL } from '@/lib/supplier/proposals'
import { confirmDiscard, useReportUnsaved } from '@/lib/unsaved'

type Item = ProposalInput['items'][number]

const MAX_ITEMS = 30
const field = 'h-11 w-full rounded-md border border-input bg-background px-3 text-sm font-normal'
const blank = (): Item => ({ description: '', quantity: '1', unit_price: '' })

const pesoCents = (cents: number) => peso((cents / 100).toFixed(2)) ?? '₱0'

function fromProposal(proposal: SupplierProposal | null): ProposalInput {
  if (!proposal || proposal.status === 'withdrawn') return { title: '', summary: null, valid_until: '', terms_note: null, items: [blank()] }
  return {
    title: proposal.title,
    summary: proposal.summary,
    valid_until: proposal.status === 'expired' ? '' : proposal.valid_until, // passed: choose a new date
    terms_note: proposal.terms_note,
    items: proposal.items.map(({ description, quantity, unit_price }) => ({ description, quantity, unit_price })),
  }
}

function FieldErrors({ error }: { error: ApiError | null }) {
  const details = error?.details
  if (!details || typeof details !== 'object') return null
  const messages = [...new Set(Object.values(details as Record<string, string[]>).flat())]
  return messages.length ? <ul className="mt-2 list-disc pl-5 text-sm text-destructive">{messages.map((message) => <li key={message}>{message}</li>)}</ul> : null
}

/**
 * Proposal for one lead (WP-3.3, §9.4): write a draft (optionally from a package), send it, or withdraw it.
 * Sending never shares the customer's contact. No booking or payment language (UI_UX §16).
 */
export function ProposalEditor({ businessId, lead, onSaved }: { businessId: string; lead: SupplierLead; onSaved: (lead: SupplierLead) => void }) {
  const proposal = lead.proposal
  const [form, setForm] = useState<ProposalInput>(() => fromProposal(proposal))
  const [start, setStart] = useState(form) // as opened or last saved, to notice unsaved changes
  const [editing, setEditing] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  // Manila calendar day, matching the server's valid_until rule.
  const [today] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))
  const packages = useQuery({ queryKey: packagesKey(businessId), queryFn: () => getPackages(businessId), enabled: editing })
  const save = useMutation({
    mutationFn: async ({ input, andSend }: { input: ProposalInput; andSend: boolean }) => {
      const saved = await saveProposal(businessId, lead.id, input)
      // The draft is stored now, also if sending it fails.
      setStart(input)
      onSaved(saved)
      return andSend ? sendProposal(businessId, lead.id) : saved
    },
    onSuccess: (updated) => {
      if (updated.proposal?.status !== 'draft') setEditing(false)
      onSaved(updated)
    },
  })
  const withdraw = useMutation({
    mutationFn: () => withdrawProposal(businessId, lead.id),
    onSuccess: (updated) => {
      setForm(fromProposal(null))
      onSaved(updated)
    },
  })

  const live = lead.status === 'delivered' || lead.status === 'viewed' || lead.status === 'responded'
  const writable = live && (!proposal || proposal.status === 'draft' || proposal.status === 'withdrawn' || proposal.status === 'expired')
  const dirty = editing && writable && JSON.stringify(form) !== JSON.stringify(start)
  useReportUnsaved(dirty) // also while saving: a save that fails after closing would lose the text silently
  useLeaveWarning(dirty)
  const open = () => {
    const next = fromProposal(proposal)
    save.reset()
    setForm(next)
    setStart(next)
    setEditing(true)
  }
  const setItem = (index: number, patch: Partial<Item>) => setForm({ ...form, items: form.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) })
  const total = form.items.reduce((sum, item) => sum + lineCents(item), 0)

  const applyPackage = (packageId: string) => {
    const chosen = packages.data?.find((item) => item.id === packageId)
    if (!chosen) return
    setForm({
      ...form,
      title: form.title || chosen.name,
      summary: form.summary || [chosen.description, chosen.inclusions.length ? `Includes: ${chosen.inclusions.join(', ')}` : null].filter(Boolean).join('\n') || null,
      items: [...form.items.filter((item) => item.description || item.unit_price), { description: chosen.name, quantity: '1', unit_price: chosen.price_from ?? '0' }].slice(0, MAX_ITEMS),
    })
  }

  if (proposal && !writable) {
    return (
      <section aria-label="Your proposal" className="mt-6 border-t border-border pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold">{proposal.title}</h4>
            <p className="text-sm text-muted-foreground">{PROPOSAL_STATUS_LABEL[proposal.status]} · Valid until {manilaDate(proposal.valid_until)}</p>
          </div>
          {(proposal.status === 'sent' || proposal.status === 'viewed') && (
            <Button type="button" variant="outline" className="h-11" disabled={withdraw.isPending} onClick={() => setWithdrawing(true)}>
              {withdraw.isPending ? 'Withdrawing…' : 'Withdraw proposal'}
            </Button>
          )}
        </div>
        {proposal.summary && <p className="mt-3 whitespace-pre-wrap text-sm">{proposal.summary}</p>}
        <ul className="mt-3 divide-y divide-border text-sm">
          {proposal.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-3 py-2"><span>{item.description} × {Number(item.quantity)}</span><span>{peso(item.line_total)}</span></li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between font-semibold"><span>Total</span><span>{peso(proposal.total_amount)}</span></p>
        {proposal.terms_note && <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{proposal.terms_note}</p>}
        {proposal.status === 'accepted' && <p className="mt-3 text-sm">The customer accepted this proposal. It can no longer be withdrawn.</p>}
        {proposal.status === 'declined' && <p className="mt-3 text-sm">The customer declined this proposal{proposal.decline_reason ? `: “${proposal.decline_reason}”` : '.'}</p>}
        {withdraw.isError && <div className="mt-3"><FormAlert error={toApiError(withdraw.error)} /></div>}
        <ConfirmDialog
          open={withdrawing}
          title="Withdraw this proposal?"
          description="The customer will see it as withdrawn."
          confirmLabel="Withdraw"
          dismissLabel="Keep it"
          onConfirm={() => { setWithdrawing(false); withdraw.mutate() }}
          onClose={() => setWithdrawing(false)}
        />
      </section>
    )
  }
  if (!writable) return null

  if (!editing) {
    return (
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <Button type="button" className="h-11" onClick={open}>
          {proposal?.status === 'draft' ? 'Edit draft proposal' : 'Send a proposal'}
        </Button>
        {proposal?.status === 'withdrawn' && <span className="text-sm text-muted-foreground">You withdrew your last proposal.</span>}
        {proposal?.status === 'expired' && <span className="text-sm text-muted-foreground">Your last proposal passed its valid-until date. The request is still open, so you can send a new one.</span>}
      </div>
    )
  }

  return (
    <form aria-label="Proposal" className="mt-6 grid gap-4 border-t border-border pt-5" onSubmit={(event) => { event.preventDefault(); save.mutate({ input: form, andSend: true }) }}>
      <h4 className="font-semibold">Your proposal</h4>
      {packages.data && packages.data.length > 0 && (
        <label className="grid gap-1.5 text-sm font-medium">
          Start from a package (optional)
          <select className={field} value="" onChange={(event) => applyPackage(event.target.value)}>
            <option value="">Choose a package</option>
            {packages.data.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      )}
      <label className="grid gap-1.5 text-sm font-medium">
        Title
        <input className={field} required maxLength={150} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Summary (optional)
        <textarea className="min-h-24 rounded-md border border-input bg-background p-3 text-sm font-normal" maxLength={5000} value={form.summary ?? ''} onChange={(event) => setForm({ ...form, summary: event.target.value || null })} />
      </label>

      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">Items</legend>
        {form.items.map((item, i) => (
          <div key={i} className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,3fr)_5rem_8rem_auto] sm:items-end">
            <label className="grid gap-1 text-xs font-medium">Description
              <input className={field} required maxLength={500} value={item.description} onChange={(event) => setItem(i, { description: event.target.value })} />
            </label>
            <label className="grid gap-1 text-xs font-medium">Qty
              <input className={field} required inputMode="decimal" pattern={AMOUNT_PATTERN} title="Enter a number only, for example 100" value={item.quantity} onChange={(event) => setItem(i, { quantity: cleanAmount(event.target.value) ?? '' })} />
            </label>
            <label className="grid gap-1 text-xs font-medium">Unit price (₱)
              <input className={field} required inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={item.unit_price} onChange={(event) => setItem(i, { unit_price: cleanAmount(event.target.value) ?? '' })} />
            </label>
            <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
              <span className="text-sm" aria-label={`Line ${i + 1} total`}>{pesoCents(lineCents(item))}</span>
              {form.items.length > 1 && <button type="button" className="text-sm underline" onClick={() => setForm({ ...form, items: form.items.filter((_, j) => j !== i) })}>Remove</button>}
            </div>
          </div>
        ))}
        {form.items.length < MAX_ITEMS && (
          <Button type="button" variant="outline" className="h-11 justify-self-start" onClick={() => setForm({ ...form, items: [...form.items, blank()] })}>Add item</Button>
        )}
        <p className="flex justify-between font-semibold"><span>Total</span><span aria-label="Proposal total">{pesoCents(total)}</span></p>
        <p className="text-xs text-muted-foreground">foreventsPh recalculates the total when you save. Payment is arranged directly with the customer.</p>
      </fieldset>

      <label className="grid gap-1.5 text-sm font-medium">
        Valid until
        <input type="date" className={field} required min={today} max={lead.event_date ?? undefined} value={form.valid_until} onChange={(event) => setForm({ ...form, valid_until: event.target.value })} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Terms (optional)
        <textarea className="min-h-20 rounded-md border border-input bg-background p-3 text-sm font-normal" maxLength={2000} value={form.terms_note ?? ''} onChange={(event) => setForm({ ...form, terms_note: event.target.value || null })} />
      </label>

      {save.isError && <div><FormAlert error={toApiError(save.error)} /><FieldErrors error={toApiError(save.error)} /></div>}
      <p className="text-sm text-muted-foreground">Sending does not share the customer’s contact details with you.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="h-11" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Send proposal'}</Button>
        <Button type="button" variant="outline" className="h-11" disabled={save.isPending} onClick={(event) => { if (event.currentTarget.form?.reportValidity()) save.mutate({ input: form, andSend: false }) }}>Save draft</Button>
        <Button type="button" variant="ghost" className="h-11" onClick={() => { if (!dirty || confirmDiscard()) setEditing(false) }}>Close</Button>
        {save.isSuccess && !dirty && <p role="status" className="self-center text-sm text-muted-foreground">Draft saved</p>}
      </div>
    </form>
  )
}
