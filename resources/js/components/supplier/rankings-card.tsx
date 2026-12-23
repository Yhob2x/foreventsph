import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDownIcon } from 'dafyn'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { copyToClipboard } from '@/lib/public/share'
import { getSupplierRankings, supplierRankingsKey, type RankPlace } from '@/lib/supplier/rankings-api'

const link = 'inline-flex min-h-11 items-center text-brand-strong underline'

function Place({ place }: { place: RankPlace }) {
  const [note, setNote] = useState('')
  return (
    <li className="grid gap-3 p-4">
      <Link href={place.url} className="font-medium hover:underline">#{place.rank} in {place.title}</Link>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" className="h-11 rounded-full"><a href={`${place.image_url}${place.image_url.includes('?') ? '&' : '?'}download=1`} download>Download image</a></Button>
        <Button variant="outline" className="h-11 rounded-full" onClick={async () => setNote((await copyToClipboard(place.share_url)) ? 'Link copied' : 'Copy failed')}>Copy link</Button>
        <Button asChild variant="outline" className="h-11 rounded-full">
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(place.share_url)}`} target="_blank" rel="noopener noreferrer">Share on Facebook</a>
        </Button>
      </div>
      {note && <p role="status" className="text-sm">{note}</p>}
    </li>
  )
}

/**
 * "Your rankings" (owner request 2026-12-24): ranks held now, how each list is counted, and real actions. Members only.
 * Calm by design: no countdowns, no drop alerts, no other suppliers' numbers.
 */
export function RankingsCard({ businessId, slug }: { businessId: string; slug: string }) {
  const query = useQuery({ queryKey: supplierRankingsKey(businessId), queryFn: () => getSupplierRankings(businessId) })

  let body
  if (query.isError) body = <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  else if (!query.data) body = <p role="status" className="text-sm text-muted-foreground">Loading your rankings…</p>
  else {
    const { places, lists, open_inquiries: open } = query.data
    body = (
      <div className="grid gap-5 rounded-xl border border-border p-4 sm:p-6">
        {places.length === 0
          ? <p className="text-sm text-muted-foreground">Not in a top 10 yet.</p>
          : <ul aria-label="Your rankings" className="divide-y divide-border rounded-lg border border-border">{places.map((place) => <Place key={place.url} place={place} />)}</ul>}

        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium hover:text-foreground [&::-webkit-details-marker]:hidden">
            How it's counted<ChevronDownIcon aria-hidden="true" className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <dl className="grid gap-3 pt-1 text-sm">
            {lists.map((list) => (
              <div key={list.key}>
                <dt className="font-medium">{list.title}</dt>
                {list.rules.map((rule) => <dd key={rule} className="text-muted-foreground">{rule}</dd>)}
              </div>
            ))}
          </dl>
        </details>

        <div className="border-t border-border pt-4">
          <h4 className="font-medium">What helps</h4>
          <ul className="mt-1 text-sm">
            <li><Link href={`/supplier/${slug}/photos`} className={link}>Add new work</Link></li>
            {open > 0 && <li><Link href={`/supplier/${slug}/inquiries`} className={link}>Answer {open} open {open === 1 ? 'inquiry' : 'inquiries'}</Link></li>}
            <li><Link href={`/supplier/${slug}`} className={link}>Finish your profile</Link></li>
          </ul>
        </div>

        <p className="text-xs text-muted-foreground">Your plan, badges and points never change your rank.</p>
      </div>
    )
  }
  return (
    <section aria-labelledby="rankings-heading" className="mt-10">
      <h3 id="rankings-heading" className="mb-3 text-lg font-medium">Your rankings</h3>
      {body}
    </section>
  )
}
