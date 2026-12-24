import { Link } from '@inertiajs/react'
import { Button } from '@/components/ui/button'
import type { RankingEntry } from '@/lib/public/rankings'

export type MoreFromRanking = { heading: string; list_url: string; browse_url: string; entries: RankingEntry[] }

/**
 * Under a shared link (owner request 2026-12-24): up to 4 other suppliers from the same ranking list, so a visitor who
 * came for one supplier can keep browsing. Real entries from the server; shown only when there are some. No counts.
 */
export function MoreFromRankingStrip({ more }: { more: MoreFromRanking }) {
  return (
    <section aria-labelledby="more-ranking-heading" className="mt-12 border-t border-border pt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="more-ranking-heading" className="text-lg font-semibold">{more.heading}</h2>
        <Link href={more.list_url} className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">See the ranking</Link>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {more.entries.map((entry) => (
          <li key={entry.slug}>
            <Link href={`/suppliers/${encodeURIComponent(entry.slug)}`} className="group flex min-h-11 items-center gap-3 rounded-lg border border-border p-3 hover:border-foreground/40">
              <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-lg font-bold text-white">
                {entry.logo_url ? <img src={entry.logo_url} alt="" loading="lazy" className="size-full object-cover" /> : entry.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold group-hover:underline">{entry.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{[entry.category, entry.town].filter(Boolean).join(' · ')}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Button asChild variant="outline" className="mt-4 h-11 rounded-full"><Link href={more.browse_url}>Browse suppliers</Link></Button>
    </section>
  )
}
