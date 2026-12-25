import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { InquiryThread } from '@/components/inquiry-thread'
import { NOT_A_BOOKING } from '@/components/public/contact-consent-dialog'
import { ProposalActions } from '@/components/public/proposal-comparison'
import { AVAILABILITY_LABEL, MY_PROPOSAL_STATUS } from '@/components/public/proposal-status'
import { Loading, SkeletonAvatar, SkeletonButton, SkeletonText } from '@/components/skeletons'
import { useContactActions } from '@/components/public/use-contact-actions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { peso } from '@/lib/format/price'
import { threadKey } from '@/lib/inquiry-messages'
import { declineMyProposal, getMyProposal, myProposalKey, myProposalsKey } from '@/lib/public/proposals'

const formatDate = (value: string) => new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(new Date(value.length === 10 ? `${value}T00:00:00` : value))

/**
 * One proposal on the customer's own event request (WP-3.3). Opening it marks it viewed. The customer may
 * decline, accept or share their contact (WP-3.4); accepting is never a booking or payment (BR-185).
 */
export function AccountProposalPage({ id, contactConsent }: { id: string; contactConsent?: string | null }) {
  usePageTitle('Proposal')
  const client = useQueryClient()
  const { data: me } = useMe()
  const contact = useContactActions(contactConsent)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const proposal = useQuery({ queryKey: myProposalKey(id), queryFn: () => getMyProposal(id) })
  const decline = useMutation({
    mutationFn: () => declineMyProposal(id, reason.trim() || null),
    onSuccess: (updated) => {
      setDeclining(false)
      client.setQueryData(myProposalKey(id), updated)
      void client.invalidateQueries({ queryKey: threadKey({ side: 'customer', proposal: id }) }) // it takes no more messages
      return client.invalidateQueries({ queryKey: myProposalsKey(updated.event_request_id) })
    },
  })

  if (me === null) return <MeStatus />
  if (proposal.isPending) {
    return (
      <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:py-16">
        <Loading label="Loading proposal…">
          <SkeletonText className="mt-3 w-40" />
          <div className="skeleton mt-10 h-9 w-2/3 rounded" />
          <div className="mt-6 flex items-center gap-3 rounded-lg border border-border p-4"><SkeletonAvatar className="size-12" /><SkeletonText className="w-40" /></div>
          <SkeletonText lines={3} className="mt-6 gap-1" />
          <SkeletonText lines={5} className="mt-6 gap-4 border-y border-border py-4" />
          <SkeletonButton className="mt-6 w-44" />
        </Loading>
      </section>
    )
  }
  if (!proposal.data) {
    return (
      <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Proposal</h1>
        <div className="mt-6"><FormAlert error={toApiError(proposal.error)} onRetry={() => void proposal.refetch()} /></div>
      </section>
    )
  }
  const p = proposal.data

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:py-16">
      <Link href="/account/event-requests" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Back to event requests</Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{p.category?.name ?? 'Proposal'}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{p.title}</h1>
        </div>
        <span className="rounded-full border border-border px-3 py-1 text-sm">{MY_PROPOSAL_STATUS[p.status]}</span>
      </div>

      <div className="mt-6 flex items-center gap-3 rounded-lg border border-border p-4">
        {p.supplier.logo_url
          ? <img src={p.supplier.logo_url} alt={`${p.supplier.name} logo`} className="size-12 rounded-full object-cover" />
          : <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-muted font-semibold">{p.supplier.name.charAt(0)}</span>}
        <div>
          {p.supplier.listed
            ? <Link href={`/suppliers/${p.supplier.slug}`} className="font-semibold hover:underline">{p.supplier.name}</Link>
            : <p className="font-semibold">{p.supplier.name} <span className="font-normal text-muted-foreground">(no longer listed)</span></p>}
          {p.supplier.listed && p.supplier.verified && <p className="text-sm text-primary">Verified business</p>}
          {p.applied && <p className="text-sm text-muted-foreground">Applied to your request</p>}
        </div>
      </div>

      {p.summary && <p className="mt-6 whitespace-pre-wrap">{p.summary}</p>}

      <table className="mt-6 w-full text-sm">
        <caption className="sr-only">Proposal items</caption>
        <thead className="border-b border-border text-left text-muted-foreground">
          <tr><th scope="col" className="py-2 font-medium">Item</th><th scope="col" className="py-2 text-right font-medium">Qty</th><th scope="col" className="py-2 text-right font-medium">Unit price</th><th scope="col" className="py-2 text-right font-medium">Amount</th></tr>
        </thead>
        <tbody className="divide-y divide-border">
          {p.items.map((item, i) => (
            <tr key={i}><td className="py-2">{item.description}</td><td className="py-2 text-right">{Number(item.quantity)}</td><td className="py-2 text-right">{peso(item.unit_price)}</td><td className="py-2 text-right">{peso(item.line_total)}</td></tr>
          ))}
        </tbody>
        <tfoot className="border-t border-border font-semibold">
          <tr><th scope="row" colSpan={3} className="py-2 text-left">Total</th><td className="py-2 text-right">{peso(p.total_amount)}</td></tr>
        </tfoot>
      </table>

      <p className="mt-4 text-sm">Valid until {formatDate(p.valid_until)}</p>
      <p className="mt-1 text-sm">Free on your date: {AVAILABILITY_LABEL[p.availability ?? 'unknown']}.{p.availability === 'available' && ' This does not reserve the date. Ask again before you agree.'}</p>
      {p.exclusions && (
        <div className="mt-4">
          <h2 className="text-sm font-semibold">Not included</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm">{p.exclusions}</p>
        </div>
      )}
      {p.terms_note && (
        <div className="mt-4">
          <h2 className="text-sm font-semibold">Terms</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm">{p.terms_note}</p>
        </div>
      )}
      {p.photos.length > 0 && (
        <div className="mt-6">
          <h2 className="text-sm font-semibold">Their work</h2>
          <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {p.photos.map((photo) => <li key={photo.id}><img src={photo.url ?? undefined} srcSet={photo.srcset ?? undefined} sizes="(min-width: 640px) 18rem, 45vw" loading="lazy" alt={photo.alt_text ?? photo.caption ?? `Work of ${p.supplier.name}`} className="aspect-[4/3] w-full rounded-lg bg-muted object-cover" /></li>)}
          </ul>
        </div>
      )}
      <p className="mt-6 text-sm text-muted-foreground">
        {p.contact_shared_at ? `${p.supplier.name} can see your ${me && !me.mobile_number ? 'name and email address' : 'name, email address and mobile number'}.` : `Your contact details stay hidden from ${p.supplier.name}.`}{' '}
        Confirm prices and payment directly with the supplier; foreventsPh does not take payments.
      </p>
      {p.status === 'accepted' && <p className="mt-3 text-sm font-medium">You accepted this proposal. {NOT_A_BOOKING}</p>}
      {p.status === 'declined' && <p className="mt-3 text-sm">You declined this proposal.</p>}
      {contact.message && <div className="mt-4">{contact.message}</div>}

      <div className="mt-6 flex flex-wrap items-start gap-3">
        <ProposalActions proposal={p} onAction={contact.open} />
        {p.can_decline && (
          <Button type="button" variant="outline" className="h-11" onClick={() => { setReason(''); decline.reset(); setDeclining(true) }}>Decline proposal</Button>
        )}
      </div>
      {contact.dialog}
      {p.thread && (
        <InquiryThread thread={{ side: 'customer', proposal: p.id }} summary={p.thread} otherName={p.supplier.name} defaultOpen={p.thread.total > 0} startLabel="Ask a question"
          note={p.contact_shared_at ? undefined : `${p.supplier.name} does not see your name. Phone numbers and email addresses you write here stay hidden until you share your contact.`} />
      )}

      <Dialog open={declining} onOpenChange={setDeclining}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline this proposal?</DialogTitle>
            <DialogDescription>{p.supplier.name} is told the proposal was declined. {p.contact_shared_at ? 'They can still see the contact details you shared.' : 'Your contact details stay hidden.'}</DialogDescription>
          </DialogHeader>
          <label className="grid gap-1.5 text-sm font-medium">
            Reason (optional)
            <textarea maxLength={255} value={reason} onChange={(event) => setReason(event.target.value)} className="min-h-20 rounded-md border border-input bg-background p-3 font-normal" />
          </label>
          {decline.isError && <FormAlert error={toApiError(decline.error)} />}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setDeclining(false)}>Keep proposal</Button>
            <Button type="button" size="lg" disabled={decline.isPending} onClick={() => decline.mutate()}>{decline.isPending ? 'Declining…' : 'Decline proposal'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export default AccountProposalPage
