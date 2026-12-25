import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDownIcon } from 'dafyn'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { copyToClipboard } from '@/lib/public/share'
import { badgeSnippet, getSupplierRankings, supplierRankingsKey, type RankPlace } from '@/lib/supplier/rankings-api'

const link = 'inline-flex min-h-11 items-center text-brand-strong underline'

function Badge({ place }: { place: RankPlace }) {
  const [note, setNote] = useState('')
  const snippet = badgeSnippet(place)
  return (
    <details className="group/badge">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium hover:text-foreground [&::-webkit-details-marker]:hidden">
        Add a badge to your website<ChevronDownIcon aria-hidden="true" className="size-4 transition-transform group-open/badge:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="grid gap-2 pt-1">
        <img src={place.badge.image_url} alt="" height={52} className="h-[52px] w-fit" />
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">Paste this into your website. The badge shows while you hold this rank.</span>
          <textarea readOnly value={snippet} rows={3} className="rounded-md border border-border p-2 font-mono text-xs" onFocus={(event) => event.currentTarget.select()} />
        </label>
        <Button variant="outline" className="h-11 w-fit rounded-full" onClick={async () => setNote((await copyToClipboard(snippet)) ? 'Badge code copied' : 'Copy failed')}>Copy badge code</Button>
        {note && <p role="status" className="text-sm">{note}</p>}
      </div>
    </details>
  )
}

function Place({ place }: { place: RankPlace }) {
  const [note, setNote] = useState('')
  return (
    <li className="p-4">
      <div>
        <Link href={place.url} className="font-medium hover:underline">#{place.rank} in {place.title}</Link>
        <p className="text-xs text-muted-foreground">Ranked · {place.period}</p>
      </div>
      {/* Closed at first: with many ranks, the same buttons under each one hid the ranks themselves. */}
      <details className="group">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden">
          Share<span className="sr-only">: #{place.rank} in {place.title}</span><ChevronDownIcon aria-hidden="true" className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="flex flex-wrap gap-2 pt-1 pb-2">
          <Button asChild variant="outline" className="h-11 rounded-full"><a href={`${place.image_url}${place.image_url.includes('?') ? '&' : '?'}download=1`} download>Download image</a></Button>
          <Button variant="outline" className="h-11 rounded-full" onClick={async () => setNote((await copyToClipboard(place.share_url)) ? 'Link copied' : 'Copy failed')}>Copy link</Button>
          <Button asChild variant="outline" className="h-11 rounded-full">
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(place.share_url)}`} target="_blank" rel="noopener noreferrer">Share on Facebook</a>
          </Button>
        </div>
        {note && <p role="status" className="text-sm">{note}</p>}
        <Badge place={place} />
      </details>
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
  if (!query.data) body = query.isError ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <SkeletonPanel label="Loading your rankings…" lines={6} />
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
    <section aria-labelledby="rankings-heading" className="mt-8">
      <h3 id="rankings-heading" className="mb-3 text-lg font-medium">Your rankings</h3>
      {body}
    </section>
  )
}
