import { Link } from '@inertiajs/react'
import { usePublicSeo } from '@/hooks/use-public-seo'
import type { RankingEntry } from '@/lib/admin/monthly-ranking-api'

type Props = { month: string; title: string; label: string; entries: RankingEntry[] }

/** Published "Best of the month" (owner request 2026-12-24). The server sends the frozen list; unpublished months are 404. */
export function BestOfMonthPage({ title, label, entries }: Props) {
  usePublicSeo(title, `The most appreciated event work on foreventsPh during ${label}.`)

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-16 sm:px-6 lg:px-8">
      <section className="pt-6 pb-6">
        <Link href="/" className="text-sm text-brand-strong underline">All work</Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Ranked by appreciations from foreventsPh members during {label}. Rankings are never paid for.</p>
      </section>
      <ol aria-label={title} className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {entries.map((entry) => (
          <li key={entry.id}>
            <div className="relative aspect-[4/3] overflow-hidden rounded bg-muted">
              {entry.image.url && (
                <img src={entry.image.url} alt={entry.alt_text ?? entry.caption ?? `Work by ${entry.supplier.name}`} loading="lazy" decoding="async" className="size-full object-cover" />
              )}
              <span className="absolute top-3 left-3 flex size-10 items-center justify-center rounded-full bg-brand text-lg font-bold text-white" aria-label={`Rank ${entry.rank}`}>{entry.rank}</span>
            </div>
            <Link href={`/suppliers/${encodeURIComponent(entry.supplier.slug)}`} className="mt-2 block truncate font-semibold hover:underline">{entry.supplier.name}</Link>
            <p className="text-sm text-muted-foreground">
              {[entry.supplier.category, `${entry.appreciations} ${entry.appreciations === 1 ? 'appreciation' : 'appreciations'} in ${label}`].filter(Boolean).join(' · ')}
            </p>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default BestOfMonthPage
