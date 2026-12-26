import { Link } from '@inertiajs/react'
import { MapPinIcon, StoreFrontIcon, UsersIcon, type DafynIcon } from 'dafyn'
import { EventIcon, PlanCover } from '@/components/event-plans/plan-cover'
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
  const facts = ([
    [MapPinIcon, plan.location?.name],
    [UsersIcon, plan.guest_count !== null && `${plan.guest_count.toLocaleString('en-PH')} ${plan.guest_count === 1 ? 'guest' : 'guests'}`],
    [StoreFrontIcon, plan.supplier_category_count > 0 && `${plan.supplier_category_count} ${plan.supplier_category_count === 1 ? 'service' : 'services'}`],
  ] as [DafynIcon, string | false | undefined][]).filter((fact): fact is [DafynIcon, string] => !!fact[1])

  return (
    <article className="group relative flex min-w-0 flex-col rounded-xl has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-ring">
      <PlanCover photo={plan.cover} eventType={plan.event_type.slug} sizes={IMAGE_SIZES.grid} className="aspect-[4/3] rounded-xl" />
      <Heading className="mt-3 line-clamp-2 text-lg font-semibold break-words">
        <Link href={`/event-plans/${plan.slug}`} className="outline-none group-hover:underline after:absolute after:inset-0">{plan.title}</Link>
      </Heading>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><EventIcon type={plan.event_type.slug} className="size-4 shrink-0" /><span className="min-w-0 truncate">{plan.event_type.name}{plan.theme && `, ${plan.theme}`}</span></p>
      {facts.length > 0 && <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">{facts.map(([Icon, text]) => <li key={text} className="inline-flex min-w-0 items-center gap-1.5"><Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 break-words">{text}</span></li>)}</ul>}
      {budget && <p className="mt-1 text-sm">Planned budget <span className="font-semibold">{budget}</span></p>}
      <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        <span className="min-w-0 truncate">By {plan.creator_name}</span>
        {plan.copies > 0 && <span>Used by {compactCount(plan.copies)} {plan.copies === 1 ? 'person' : 'people'}</span>}
      </p>
      {plan.cover && <p className="mt-1 truncate text-xs text-muted-foreground">Photo by {plan.cover.supplier.name}</p>}
    </article>
  )
}

export function SkeletonPlans({ count = 8, label = 'Loading event plans…', className = planGridClass }: { count?: number; label?: string; className?: string }) {
  return (
    <Loading label={label} className={className}>
      {Array.from({ length: count }, (_, i) => <div key={i}><SkeletonImage className="rounded-xl" /><SkeletonText lines={3} className="mt-3 gap-1" /></div>)}
    </Loading>
  )
}
