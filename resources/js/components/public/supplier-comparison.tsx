import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode, Ref, RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { guestRange } from '@/lib/format/count'
import { packagePrice, perHead, servicePrice } from '@/lib/format/price'
import { discoveryKeys, getSupplier, type PublicSupplier } from '@/lib/public/discovery'

export const MAX_COMPARE = 4
const MAX_OFFERS = 4

export type ComparedRow = { id: string; supplier: PublicSupplier }
export type ComparisonLine<T> = [label: string, cell: (row: T) => ReactNode]

/** Packages with their prices, or services when there are no packages; without a price last. The list only has the short card, so the profile is loaded. */
function Offers({ slug }: { slug: string }) {
  const full = useQuery({ queryKey: discoveryKeys.detail(slug), queryFn: () => getSupplier(slug) })
  if (full.isPending) return <span role="status" className="text-muted-foreground">Loading…</span>
  if (!full.data) return <button type="button" className="min-h-11 text-left underline" onClick={() => void full.refetch()}>Could not load. Try again</button>
  const { packages, services, presentation } = full.data
  const offers = packages.length > 0
    ? packages.map((item) => ({ name: item.name, from: item.price_type === 'on_request' ? null : item.price_from, price: packagePrice(item) + perHead(presentation, item), guests: guestRange(item.min_guests, item.max_guests) }))
    : services.map((item) => ({ name: item.name, from: item.price_from, price: servicePrice(item), guests: null }))
  offers.sort((a, b) => (Number(a.from) || Infinity) - (Number(b.from) || Infinity) || 0)
  if (offers.length === 0) return 'None listed'
  return (
    <>
      <ul className="grid gap-2">
        {offers.slice(0, MAX_OFFERS).map((offer, index) => (
          <li key={index}><span className="block font-medium">{offer.name}</span>{offer.price}{offer.guests && <span className="block text-muted-foreground">{offer.guests}</span>}</li>
        ))}
      </ul>
      {offers.length > MAX_OFFERS && <p className="mt-2 text-muted-foreground">And {offers.length - MAX_OFFERS} more on the profile.</p>}
    </>
  )
}

/** Phones have no room for a column of labels, so each cell carries its own; screen readers keep the row header. */
export const PhoneLabel = ({ children }: { children: string }) => <span aria-hidden="true" className="mb-0.5 block text-xs font-medium text-muted-foreground sm:hidden">{children}</span>

/** Suppliers side by side: in a plan and in Saved suppliers. `before` and `after` are the page's own lines. */
export function SupplierComparison<T extends ComparedRow>({ rows, before, after, level = 3, ref }: { rows: T[]; /** Heading level, one below the heading above it. */ level?: 2 | 3; before: ComparisonLine<T>[]; after: ComparisonLine<T>[]; ref: Ref<HTMLElement> }) {
  const Heading = `h${level}` as const
  const lines: ComparisonLine<T>[] = [
    ...before,
    ['Offers, lowest price first', ({ supplier }) => <Offers slug={supplier.slug} />],
    ['Based in', ({ supplier }) => supplier.base_location?.name ?? 'Not stated'],
    ['Verified', ({ supplier }) => (supplier.verification_status === 'verified' ? 'Verified business' : 'Not verified')],
    ['Takes', ({ supplier }) => supplier.event_types.map((type) => type.name).join(', ') || 'Not stated'],
    ['Work shown', ({ supplier }) => <Link href={`/suppliers/${supplier.slug}`} className="inline-flex min-h-11 items-center underline">{supplier.public_portfolio_count} in portfolio</Link>],
    ...after,
  ]
  return (
    <section ref={ref} tabIndex={-1} aria-label="Compare suppliers" className="mt-6 scroll-mt-20 outline-none">
      <Heading className="text-lg font-semibold">Side by side</Heading>
      <div className="relative mt-2 overflow-x-auto rounded-lg border border-border" tabIndex={0} aria-label="Supplier comparison, scrolls sideways">
        <table className="w-full min-w-max table-fixed text-left text-sm">
          <colgroup><col className="w-px sm:w-32" />{rows.map((row) => <col key={row.id} className="w-40 sm:w-56" />)}</colgroup>
          <thead>
            <tr className="border-b border-border align-top">
              <th scope="row" className="font-medium text-muted-foreground sm:p-3"><span className="max-sm:sr-only">Supplier</span></th>
              {rows.map((row) => <th key={row.id} scope="col" className="p-3 font-semibold break-words">{row.supplier.name}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lines.map(([label, cell]) => (
              <tr key={label} className="align-top">
                <th scope="row" className="font-medium text-muted-foreground sm:p-3"><span className="max-sm:sr-only">{label}</span></th>
                {rows.map((row) => <td key={row.id} className="p-3 break-words"><PhoneLabel>{label}</PhoneLabel>{cell(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function CompareBox({ name, checked, count, onChange }: { name: string; checked: boolean; /** Ticked so far. */ count: number; onChange: () => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="size-5 accent-primary" checked={checked} disabled={!checked && count >= MAX_COMPARE} onChange={onChange} />
      Compare{' '}<span className="sr-only">{name}</span>
    </label>
  )
}

export function CompareHint({ count }: { count: number }) {
  return <p role="status" className="text-sm text-muted-foreground">{count < 2 ? `Tick "Compare" on 2 to ${MAX_COMPARE} suppliers to see them side by side.` : `Comparing ${count} suppliers above.`}</p>
}

/** The table is above a long list: on a phone a tick far below would seem to do nothing. */
export function SeeSideBySide({ count, table }: { count: number; table: RefObject<HTMLElement | null> }) {
  if (count < 2) return null
  return <Button type="button" size="lg" className="sticky bottom-[calc(var(--tab-bar)+1rem)] z-10 justify-self-center shadow-md" onClick={() => { table.current?.focus({ preventScroll: true }); table.current?.scrollIntoView() }}>See {count} side by side</Button>
}
