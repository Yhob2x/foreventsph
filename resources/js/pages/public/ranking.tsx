import { Link } from '@inertiajs/react'
import { ChevronDownIcon } from 'dafyn'
import { usePublicSeo } from '@/hooks/use-public-seo'
import type { RankingEntry, RankingListKey } from '@/lib/public/rankings'

type Props = { list: RankingListKey; title: string; rules: string[]; minimum: number; eligible: number; entries: RankingEntry[] }

/** One public ranking (owner request 2026-12-24). Ranks and names only; profile view counts are never shown. */
export function RankingPage({ title, rules, minimum, eligible, entries }: Props) {
  usePublicSeo(title, `${rules[0]} Rankings are never paid for.`)

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-16 sm:px-6 lg:px-8">
      <section className="pt-4 pb-5 sm:pt-6">
        <Link href="/rankings" className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">All rankings</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">{rules[0]} Never paid for.</p>
        <details className="group mt-1 max-w-2xl">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-semibold text-brand-strong underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
            How it is counted
            <ChevronDownIcon aria-hidden="true" className="size-4 group-open:rotate-180" />
          </summary>
          <ul aria-label="How it is counted" className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
            {rules.slice(1).map((rule) => <li key={rule}>{rule}</li>)}
            <li>Featured placement, plans, badges, levels and points do not change this list, and it does not change search order.</li>
          </ul>
        </details>
      </section>

      {eligible < minimum ? (
        <p className="rounded-lg bg-muted px-6 py-10 text-center text-muted-foreground">
          Not enough suppliers to rank here yet. This list shows once at least {minimum} public suppliers can be compared.
        </p>
      ) : entries.length === 0 ? (
        <p className="rounded-lg bg-muted px-6 py-10 text-center text-muted-foreground">No supplier meets this list's rule right now.</p>
      ) : (
        <ol aria-label={title} className="max-w-5xl divide-y divide-border border-y border-border">
          {entries.map((entry) => (
            <li key={entry.slug} className="group relative flex items-center gap-4 py-4 transition-colors duration-150 hover:bg-muted/50">
              <span aria-label={`Rank ${entry.rank}`} className="w-10 shrink-0 text-3xl leading-none font-bold tracking-tight text-brand-strong tabular-nums">{entry.rank}</span>
              <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-lg font-bold text-white">
                {entry.logo_url ? <img src={entry.logo_url} alt="" loading="lazy" className="size-full object-cover" /> : entry.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <Link href={`/suppliers/${encodeURIComponent(entry.slug)}`} className="block truncate font-semibold group-hover:underline after:absolute after:inset-0 after:rounded-md">{entry.name}</Link>
                <p className="truncate text-sm text-muted-foreground">
                  {[entry.category, entry.town].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span aria-hidden="true" className="hidden shrink-0 gap-1 md:flex">
                {entry.photos.slice(0, 4).map((url) => <img key={url} src={url} alt="" loading="lazy" decoding="async" className="size-20 rounded-md bg-muted object-cover" />)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export default RankingPage
