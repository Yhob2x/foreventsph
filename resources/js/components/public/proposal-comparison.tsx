import { Link } from '@inertiajs/react'
import { BadgeCheckIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { AVAILABILITY_LABEL, MY_PROPOSAL_STATUS } from '@/components/public/proposal-status'
import { PhoneLabel } from '@/components/public/supplier-comparison'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/admin/format'
import { peso } from '@/lib/format/price'
import { useContactActions } from '@/components/public/use-contact-actions'
import type { MyProposal } from '@/lib/public/proposals'


/** The actions a customer has on one proposal: accept, share contact, or what was already done. */
export function ProposalActions({ proposal, onAction }: { proposal: MyProposal; onAction: (mode: 'accept' | 'share', proposal: MyProposal) => void }) {
  return (
    <div className="flex flex-col items-start gap-2">
      {proposal.can_accept && <Button type="button" className="h-11" onClick={() => onAction('accept', proposal)}>Accept</Button>}
      {proposal.can_share_contact && proposal.status !== 'accepted' && (
        <Button type="button" variant="outline" className="h-11" onClick={() => onAction('share', proposal)}>Share my contact</Button>
      )}
      {proposal.contact_shared_at && <p className="text-sm text-muted-foreground">Contact shared {formatDate(proposal.contact_shared_at)}</p>}
    </div>
  )
}

/**
 * Proposals for one event request compared side by side per requested service (WP-3.4, REQ-M24-01, UI_UX §10):
 * one column per proposal, three fit the page, more scroll sideways (and on mobile). Never "Book".
 */
export function ProposalComparison({ proposals, consent, extra }: {
  proposals: MyProposal[]
  consent: string | null | undefined
  /** One more action per proposal, for example saving the supplier to an event plan. */
  extra?: (proposal: MyProposal) => ReactNode
}) {
  const { open, dialog, message } = useContactActions(consent)
  const groups = new Map<string, MyProposal[]>()
  for (const proposal of proposals) {
    const name = proposal.category?.name ?? 'Other'
    groups.set(name, [...(groups.get(name) ?? []), proposal])
  }
  const rows: [string, (p: MyProposal) => ReactNode][] = [
    ['Total', (p) => <span className="text-lg font-semibold tabular-nums">{peso(p.total_amount)}</span>],
    ['Inclusions', (p) => (
      <ul className="list-disc pl-4">{p.items.map((item, i) => <li key={i}>{item.description}{Number(item.quantity) !== 1 ? ` × ${Number(item.quantity)}` : ''}</li>)}</ul>
    )],
    ['Not included', (p) => <span className="whitespace-pre-line">{p.exclusions ?? 'Not stated'}</span>],
    ['Free on the date', (p) => AVAILABILITY_LABEL[p.availability ?? 'unknown']],
    ['Valid until', (p) => formatDate(p.valid_until)],
    ['Status', (p) => MY_PROPOSAL_STATUS[p.status]],
    ['Actions', (p) => (
      <div className="grid gap-2">
        <Link href={`/account/proposals/${p.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline">View proposal</Link>
        {!!p.thread?.unread && <Link href={`/account/proposals/${p.id}`} className="w-fit rounded-full bg-brand-subtle px-3 py-1 text-xs font-semibold text-brand-strong">{p.thread.unread} new {p.thread.unread === 1 ? 'message' : 'messages'}</Link>}
        <ProposalActions proposal={p} onAction={open} />
        {extra?.(p)}
      </div>
    )],
  ]

  return (
    <div className="mt-3 grid gap-4">
      {message}
      {[...groups].map(([category, items]) => (
        <section key={category} aria-label={`${category} proposals`} className="min-w-0">
          <h2 className="text-sm font-semibold">{category} proposals{items.length > 1 ? ` (${items.length})` : ''}</h2>
          <div className="relative mt-2 overflow-x-auto rounded-lg border border-border" tabIndex={0} aria-label={`Compare ${category} proposals`}>
            <table className="w-full min-w-max table-fixed text-left text-sm">
              <colgroup><col className="w-px sm:w-28" />{items.map((p) => <col key={p.id} className="w-40 sm:w-56" />)}</colgroup>
              <thead>
                <tr className="border-b border-border align-top">
                  <th scope="row" className="font-medium text-muted-foreground sm:p-3"><span className="max-sm:sr-only">Supplier</span></th>
                  {items.map((p) => (
                    <th key={p.id} scope="col" className="p-3">
                      <span aria-hidden="true" className="mb-2 flex size-12 items-center justify-center overflow-hidden rounded-full bg-foreground font-bold text-white">{p.supplier.logo_url ? <img src={p.supplier.logo_url} alt="" className="size-full object-cover" /> : p.supplier.name.charAt(0).toUpperCase()}</span>
                      <span className="block font-semibold break-words">{p.supplier.name}</span>
                      {p.supplier.verified && <span className="inline-flex items-center gap-1 text-xs font-medium text-success"><BadgeCheckIcon aria-hidden="true" className="size-4" />Verified</span>}
                      {p.applied && <span className="block text-xs font-medium text-muted-foreground">Applied to your request</span>}
                      <span className="mt-1 block font-normal">{p.title}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map(([label, cell]) => (
                  <tr key={label} className="align-top">
                    <th scope="row" className="font-medium text-muted-foreground sm:p-3"><span className="max-sm:sr-only">{label}</span></th>
                    {items.map((p) => <td key={p.id} className="p-3 break-words"><PhoneLabel>{label}</PhoneLabel>{cell(p)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {dialog}
    </div>
  )
}
