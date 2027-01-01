import { Link } from '@inertiajs/react'
import { FadeImage } from '@/components/public/fade-image'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { useSearchParams } from '@/hooks/use-search-params'
import type { CategoryList, RankingEntry } from '@/lib/admin/monthly-ranking-api'

type Props = { month: string; title: string; label: string; entries: RankingEntry[]; categories: CategoryList[] }

/** `title` names the list; `category` is set for a category's own list. */
function Places({ title, label, entries, category, shareRef }: { title: string; label: string; entries: RankingEntry[]; category?: string; shareRef: string }) {
  return (
    <ol aria-label={title} className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {entries.map((entry) => (
        <li key={entry.id}>
          <div className="aspect-[4/3] overflow-hidden rounded-lg bg-muted">
            {entry.image.url && (
              <FadeImage src={entry.image.url} alt={entry.alt_text ?? entry.caption ?? `Work by ${entry.supplier.name}`} loading="lazy" decoding="async" className="size-full object-cover" />
            )}
          </div>
          <div className="mt-3 flex items-start gap-3">
            <span aria-label={`Rank ${entry.rank}`} className="w-9 shrink-0 text-3xl leading-none font-bold tracking-tight text-brand-strong tabular-nums">{entry.rank}</span>
            <div className="min-w-0">
              <Link href={`/suppliers/${encodeURIComponent(entry.supplier.slug)}${shareRef}`} className="block truncate font-semibold hover:underline">{entry.supplier.name}</Link>
              <p className="text-sm text-muted-foreground">
                {[category ? null : entry.supplier.category, `${entry.appreciations} ${entry.appreciations === 1 ? 'appreciation' : 'appreciations'} in ${label}`].filter(Boolean).join(' · ')}
              </p>
              <p className="text-xs text-muted-foreground">Ranked #{entry.rank}{category ? ` in ${category}` : ''}, Best of {label}. Never paid for.</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Published "Best of the month" (owner request 2026-12-24). The server sends the frozen lists; unpublished months are 404. */
export function BestOfMonthPage({ title, label, entries, categories }: Props) {
  usePublicSeo(title, `The most appreciated event work on foreventsPh during ${label}.`)
  // Opened from a shared link: carry it on, so a visit to a supplier counts for their private "Your shares".
  const [params] = useSearchParams()
  const ref = params.get('ref') === 'share-bestof' ? '?ref=share-bestof' : ''

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-16 sm:px-6 lg:px-8">
      <section className="pt-6 pb-8">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">All work</Link>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">Best of the month</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Ranked by appreciations from foreventsPh members during {label}. Rankings are never paid for.</p>
      </section>
      {entries.length === 0 ? (
        <p className="rounded-xl border border-border p-6 text-muted-foreground">No work made this list for {label}.</p>
      ) : (
        <Places title={title} label={label} entries={entries} shareRef={ref} />
      )}
      {categories.length > 0 && (
        <section aria-labelledby="by-category" className="mt-16 grid gap-10 border-t border-border pt-10">
          <div>
            <h2 id="by-category" className="text-2xl font-bold tracking-tight">By category</h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">The three suppliers with the most appreciated work in their main category. A category is listed when at least three of its suppliers have work appreciated during {label}.</p>
          </div>
          {categories.map((category) => (
            <div key={category.slug} className="grid gap-4">
              <h3 className="text-xl font-semibold">{category.name}</h3>
              <Places title={`${title}, ${category.name}`} label={label} entries={category.entries} category={category.name} shareRef={ref} />
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

export default BestOfMonthPage
