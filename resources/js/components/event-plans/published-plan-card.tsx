import { Link } from '@inertiajs/react'
import { CalendarHeartIcon } from 'dafyn'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonImage, SkeletonText, Loading } from '@/components/skeletons'
import type { PublishedPlanCard as Card } from '@/lib/event-plans'
import { compactCount } from '@/lib/format/count'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { peso } from '@/lib/format/price'

export const planGridClass = 'grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'

/** One plan in Discover Event Plans. The title's link covers the whole card. */
export function PublishedPlanCard({ plan, level = 3 }: { plan: Card; level?: 2 | 3 }) {
  const Heading = `h${level}` as const
  const budget = peso(plan.budget_total)
  const facts = [
    plan.location?.name,
    plan.guest_count !== null && `${plan.guest_count.toLocaleString('en-PH')} ${plan.guest_count === 1 ? 'guest' : 'guests'}`,
    plan.supplier_category_count > 0 && `${plan.supplier_category_count} ${plan.supplier_category_count === 1 ? 'service' : 'services'}`,
  ].filter(Boolean)

  return (
    <article className="group relative flex min-w-0 flex-col rounded-xl has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-ring">
      <div className="aspect-[4/3] overflow-hidden rounded-xl bg-brand-subtle">
        {plan.cover
          ? <FadeImage src={plan.cover.url ?? undefined} srcSet={plan.cover.srcset ?? undefined} sizes={IMAGE_SIZES.grid} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          : (
            <div aria-hidden="true" className="flex size-full flex-col items-center justify-center gap-3 p-6 text-brand-strong">
              <CalendarHeartIcon className="size-10" />
              <span className="line-clamp-2 text-center font-semibold break-words">{plan.theme ?? plan.event_type.name}</span>
            </div>
          )}
      </div>
      <Heading className="mt-3 line-clamp-2 text-lg font-semibold break-words">
        <Link href={`/event-plans/${plan.slug}`} className="outline-none group-hover:underline after:absolute after:inset-0">{plan.title}</Link>
      </Heading>
      <p className="truncate text-sm text-muted-foreground">{[plan.event_type.name, plan.theme].filter(Boolean).join(' · ')}</p>
      {facts.length > 0 && <p className="mt-1 text-sm break-words">{facts.join(' · ')}</p>}
      {budget && <p className="mt-1 text-sm">Planned budget <span className="font-semibold">{budget}</span></p>}
      <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        <span className="min-w-0 truncate">By {plan.creator_name}</span>
        {plan.copies > 0 && <span>Used by {compactCount(plan.copies)} {plan.copies === 1 ? 'person' : 'people'}</span>}
      </p>
      {plan.cover && <p className="mt-1 truncate text-xs text-muted-foreground">Photo by {plan.cover.supplier.name}</p>}
    </article>
  )
}

export function SkeletonPlans({ count = 8 }: { count?: number }) {
  return (
    <Loading label="Loading event plans…" className={planGridClass}>
      {Array.from({ length: count }, (_, i) => <div key={i}><SkeletonImage className="rounded-xl" /><SkeletonText lines={3} className="mt-3 gap-1" /></div>)}
    </Loading>
  )
}
