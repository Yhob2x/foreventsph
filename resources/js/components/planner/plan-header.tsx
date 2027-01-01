import { Link } from '@inertiajs/react'
import { CalendarDaysIcon, GlobeIcon, LinkIcon, LockIcon, MapPinIcon, UserIcon, UsersIcon, type DafynIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { CalendarPage, EventIcon, PlanCover } from '@/components/event-plans/plan-cover'
import { countdown, planDate, PUBLICATION_LABEL, ROLE_LABEL } from '@/components/planner/plan-text'
import type { Plan } from '@/lib/event-plans'
import { withTime } from '@/lib/format/time'
import { cn } from '@/lib/utils'

const Fact = ({ icon: Icon, children }: { icon?: DafynIcon; children: ReactNode }) => <li className="inline-flex min-w-0 items-center gap-1.5">{Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}<span className="min-w-0 break-words">{children}</span></li>

/** What event this is: with its cover on the overview, in one line above the other tabs. */
export function PlanHeader({ plan, canEdit, full }: { plan: Plan; canEdit: boolean; full: boolean }) {
  const cover = plan.inspirations.find((entry) => entry.photo?.url)?.photo
  const days = countdown(plan.days_left)
  const [count, ...unit] = days.split(' ')
  const SharedIcon = plan.publication.state === 'private' ? LockIcon : plan.publication.state === 'unlisted' ? LinkIcon : GlobeIcon

  return (
    <header>
      {full && (
        <div className="relative">
          <PlanCover photo={cover} colors={plan.colors} eventType={plan.event_type.slug} alt={cover ? cover.alt_text || cover.caption || `Work by ${cover.supplier.name}` : undefined} eager className="h-40 rounded-lg sm:h-56 lg:h-64" />
          {cover && <Link href={`/suppliers/${cover.supplier.slug}`} className="absolute right-2 bottom-0 inline-flex min-h-11 max-w-[60%] items-center text-xs font-medium text-white underline-offset-4 hover:underline sm:right-3 sm:bottom-1 sm:text-sm"><span className="truncate rounded-full bg-black/70 px-3 py-1">Photo by {cover.supplier.name}</span></Link>}
        </div>
      )}
      {/* On a phone the facts stand under the calendar page, over the full width; the other tabs leave them to the overview. */}
      <div className={cn('grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-6', full ? 'sm:px-6' : 'max-sm:items-center')}>
        <CalendarPage date={plan.event_date} eventType={plan.event_type.slug} small={!full} className={cn('row-span-2', full && 'relative -mt-12 ring-4 ring-background sm:-mt-14')} />
        <h1 className={cn('col-start-2 min-w-0 font-semibold tracking-tight break-words', full ? 'pt-3 text-2xl sm:pt-4 sm:text-3xl' : cn('text-xl sm:text-2xl', plan.event_date && 'max-sm:row-span-2'))}>{plan.title}</h1>
        <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:mt-1.5', full ? 'col-span-2 row-start-3 mt-4' : 'max-sm:hidden')}>
          <li className="inline-flex items-center gap-1.5"><EventIcon type={plan.event_type.slug} className="size-4 shrink-0" />{plan.event_type.name}</li>
          {plan.event_date && <Fact icon={CalendarDaysIcon}>{withTime(planDate(plan.event_date, 'long'), plan.event_time)}{!plan.is_date_confirmed && ', estimated'}</Fact>}
          {plan.location && <Fact icon={MapPinIcon}>{plan.venue_name ? `${plan.venue_name}, ${plan.location.name}` : plan.location.name}</Fact>}
          {plan.guest_count !== null && <Fact icon={UsersIcon}>{plan.guest_count.toLocaleString('en-PH')} {plan.guest_count === 1 ? 'guest' : 'guests'}</Fact>}
          <Fact icon={SharedIcon}>{PUBLICATION_LABEL[plan.publication.state]}</Fact>
          {plan.role !== 'owner' && <Fact icon={UserIcon}>{plan.owner_name ? `${plan.owner_name}’s plan. ` : ''}{ROLE_LABEL[plan.role]}</Fact>}
        </ul>
        {plan.event_date
          ? full && <p className="col-start-2 row-start-2 text-muted-foreground sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:pt-4 sm:text-right"><span className="text-3xl font-bold text-foreground tabular-nums sm:block sm:text-4xl">{count}</span> {unit.join(' ')}</p>
          : canEdit && <Link href={`/account/plans/${plan.id}/settings`} className={cn('col-start-2 row-start-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline underline-offset-4 sm:col-start-3 sm:row-start-1', full && 'sm:mt-3')}>Set the date</Link>}
      </div>
    </header>
  )
}
