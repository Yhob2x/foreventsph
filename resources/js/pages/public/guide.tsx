import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { GuideBody } from '@/components/public/guide-body'
import { GuideTopics } from '@/components/public/guide-topics'
import { SupplierCard } from '@/components/public/supplier-card'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { formatDate } from '@/lib/admin/format'
import { discoveryKeys, listSuppliers } from '@/lib/public/discovery'
import { guideSuppliersHref, type Guide } from '@/lib/public/guides'

const SHOWN = 3

/** One guide (WP-5.2), ending with real suppliers for its service, town and event type. */
export function GuidePage({ guide }: { guide: Guide & { body: string } }) {
  usePublicSeo(guide.title, guide.summary)
  const filters = { category: guide.category?.slug, location: guide.location?.slug, event: guide.event_type?.slug }
  const suppliers = useQuery({ queryKey: discoveryKeys.list(filters), queryFn: () => listSuppliers(filters) })
  const found = suppliers.data?.data ?? []

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-16 sm:px-6 lg:px-8">
      <article className="mx-auto max-w-[68ch]">
        <Link href="/guides" className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">All guides</Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance wrap-anywhere sm:text-4xl">{guide.title}</h1>
        <p className="mt-4 text-lg text-pretty text-muted-foreground wrap-anywhere">{guide.summary}</p>
        <GuideTopics guide={guide} className="mt-4" />
        <p className="mt-4 border-b border-border pb-6 text-sm text-muted-foreground">Updated {formatDate(guide.updated_at)}</p>
        <div className="pt-8 text-lg"><GuideBody text={guide.body} /></div>
      </article>

      {/* Below the text, so nothing moves while the suppliers load; without any, the section stays away. */}
      {found.length > 0 && (
        <section aria-labelledby="guide-suppliers" className="mt-14 border-t border-border pt-10">
          <h2 id="guide-suppliers" className="text-2xl font-semibold tracking-tight text-balance">
            {guide.category?.name ?? 'Event'} suppliers{guide.location ? ` in ${guide.location.name}` : ''}
          </h2>
          <ul className="mt-6 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {found.slice(0, SHOWN).map((supplier) => <li key={supplier.slug}><SupplierCard supplier={supplier} level={3} /></li>)}
          </ul>
          {suppliers.data!.meta.total > SHOWN && (
            <Button asChild variant="outline" className="mt-8 h-11 px-6"><Link href={guideSuppliersHref(guide)}>See all {suppliers.data!.meta.total.toLocaleString('en-PH')} suppliers</Link></Button>
          )}
        </section>
      )}

      <section aria-labelledby="guide-plan" className="mt-14 rounded-xl bg-muted px-6 py-10 text-center">
        <h2 id="guide-plan" className="text-2xl font-semibold tracking-tight">Plan it step by step</h2>
        <p className="mx-auto mt-2 max-w-prose text-muted-foreground">Keep your checklist, budget and suppliers in one private plan.</p>
        <Button asChild className="mt-5 h-11 px-6"><Link href="/event-planner">See the event planner</Link></Button>
      </section>
    </div>
  )
}

export default GuidePage
