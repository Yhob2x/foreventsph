import { Link } from '@inertiajs/react'
import { ChevronRightIcon, EyeIcon, HeartIcon, ThumbsUpIcon, TrendUpIcon, type DafynIcon } from 'dafyn'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { rankingUrl, type Place, type RankingListKey, type RankingListSummary } from '@/lib/public/rankings'

type Props = {
  lists: RankingListSummary[]
  minimum: number
  categories: Place[]
  towns: Place[]
  pairs: { category: string; town: string }[]
}

const ICONS: Record<RankingListKey, DafynIcon> = { top: ThumbsUpIcon, rising: TrendUpIcon, 'most-viewed': EyeIcon, 'most-engaged': HeartIcon }

const chip = 'inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-semibold hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

function PlaceLinks({ id, title, links }: { id: string; title: string; links: { href: string; label: string }[] }) {
  if (links.length === 0) return null
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {links.map((link) => <li key={link.href}><Link href={link.href} className={chip}>{link.label}</Link></li>)}
      </ul>
    </section>
  )
}

/** Rankings hub (owner request 2026-12-24): only lists with suppliers on them, and categories and towns with enough public suppliers to compare. */
export function RankingsPage({ lists, minimum, categories, towns, pairs }: Props) {
  usePublicSeo('Supplier rankings', 'Event suppliers ranked by real activity on foreventsPh. Rankings are never paid for.')
  const name = (places: Place[], slug: string) => places.find((place) => place.slug === slug)?.name ?? slug

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-16 sm:px-6 lg:px-8">
      <section className="pt-6 pb-8">
        <Link href="/?view=suppliers" className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">All suppliers</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Supplier rankings</h1>
        <p className="mt-3 max-w-2xl text-lg text-muted-foreground">See who people appreciate, view and save the most. Rankings come from real activity on foreventsPh and are never paid for.</p>
      </section>

      {lists.length === 0 ? (
        <p className="rounded-lg bg-muted px-6 py-10 text-center text-muted-foreground">
          Nothing to rank yet. A ranking shows once at least {minimum} public suppliers can be compared and people have appreciated, saved or viewed their work.
        </p>
      ) : (
        <>
          <ul aria-label="Rankings" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {lists.map((list) => {
              const Icon = ICONS[list.key]
              return <li key={list.key}>
                <Link href={rankingUrl(list.key)} className="group flex h-full flex-col rounded-xl border border-border p-5 transition-colors duration-150 hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  <span aria-hidden="true" className="mb-4 flex size-12 items-center justify-center rounded-lg bg-brand-subtle text-brand-strong"><Icon className="size-6" /></span>
                  <span className="flex items-start justify-between gap-3 text-lg leading-snug font-semibold">
                    {list.title}
                    <ChevronRightIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                  </span>
                  <span className="mt-2 text-sm text-muted-foreground">{list.rules[0]}</span>
                </Link>
              </li>
            })}
          </ul>
          <PlaceLinks id="by-category" title="Most appreciated by category"
            links={categories.map((c) => ({ href: rankingUrl('top', { category: c.slug }), label: c.name }))} />
          <PlaceLinks id="by-town" title="Most appreciated by town"
            links={towns.map((t) => ({ href: rankingUrl('top', { town: t.slug }), label: t.name }))} />
          <PlaceLinks id="by-pair" title="Most appreciated by category and town"
            links={pairs.map((p) => ({ href: rankingUrl('top', p), label: `${name(categories, p.category)} in ${name(towns, p.town)}` }))} />
          <p className="mt-10 text-sm text-muted-foreground">A category or town shows here once at least {minimum} public suppliers can be compared in it. Featured placement, plans, badges and levels do not change rankings, and rankings do not change search order.</p>
        </>
      )}
    </div>
  )
}

export default RankingsPage
