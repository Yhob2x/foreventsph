import { Link } from '@inertiajs/react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { BellIcon, ChevronRightIcon, ClipboardListIcon, MailOpenIcon, MessagesIcon, SearchIcon, type DafynIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { CalendarPage } from '@/components/event-plans/plan-cover'
import { manilaToday } from '@/components/planner/event-form'
import { countdown, planDate } from '@/components/planner/plan-text'
import { IconTile } from '@/components/planner/visuals'
import { SkeletonRows } from '@/components/skeletons'
import { useUnreadCount } from '@/hooks/use-notifications'
import { toApiError } from '@/lib/api'
import type { Me } from '@/lib/auth/api'
import { eventPlanKeys, listMyPlans } from '@/lib/event-plans'
import { listMyEventRequests, myEventRequestsKey } from '@/lib/public/event-requests'
import { listMyInquiries, myInquiriesKey, type MyInquiry } from '@/lib/public/my-inquiries'
import { listMyProposals, myProposalsKey } from '@/lib/public/proposals'

type Item = { key: string; icon: DafynIcon; title: string; text: string; href: string }
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-PH')} ${n === 1 ? one : many}`

const STARTS: { icon: DafynIcon; title: string; text: string; href: string; customerOnly?: boolean }[] = [
  { icon: SearchIcon, title: 'Find suppliers', text: 'See their work and message them yourself.', href: '/?view=suppliers' },
  { icon: ClipboardListIcon, title: 'Plan your event', text: 'Checklist, budget, guests and program in one place.', href: '/account/plans/new', customerOnly: true },
  { icon: MailOpenIcon, title: 'Ask for offers', text: 'Describe your event once. Suppliers that fit answer with a price.', href: '/account/event-requests/new', customerOnly: true },
]

/** New messages per supplier, so three threads with one supplier are one line. */
function messageItems(inquiries: MyInquiry[]): Item[] {
  const bySupplier = new Map<string, { unread: number; ids: string[] }>()
  for (const { id, supplier, thread } of inquiries) {
    if (!thread?.unread) continue
    const name = supplier.name ?? 'a supplier'
    const seen = bySupplier.get(name) ?? { unread: 0, ids: [] }
    bySupplier.set(name, { unread: seen.unread + thread.unread, ids: [...seen.ids, id] })
  }
  return [...bySupplier].map(([name, { unread, ids }]) => ({
    key: `message-${name}`, icon: MessagesIcon, title: `${count(unread, 'new message')} from ${name}`, text: 'Read and answer in Inquiries.',
    href: ids.length === 1 ? `/account/inquiries?inquiry=${ids[0]}` : '/account/inquiries',
  }))
}

/** What waits for the person now, their next event, and where to start. Only what the account really holds. */
export function AccountOverview({ me }: { me: Me }) {
  const isCustomer = me.roles.includes('customer')
  const unread = useUnreadCount(true)
  const plans = useQuery({ queryKey: eventPlanKeys.list(1, false), queryFn: () => listMyPlans(1, false) })
  const inquiries = useQuery({ queryKey: [...myInquiriesKey, 1], queryFn: () => listMyInquiries(1) })
  const requests = useQuery({ queryKey: [...myEventRequestsKey, 1], queryFn: () => listMyEventRequests(1), enabled: isCustomer })
  // shortcut: offers of the five newest open requests only, one call each; use a server count if people keep more open.
  const open = (requests.data?.data ?? []).filter((request) => request.status === 'open' && request.suppliers_found + request.applications > 0).slice(0, 5)
  const offers = useQueries({ queries: open.map((request) => ({ queryKey: myProposalsKey(request.id), queryFn: () => listMyProposals(request.id) })) })

  const all = [unread, plans, inquiries, requests, ...offers]
  const failed = all.filter((query) => query.isError && query.data === undefined)
  const event = (plans.data?.data ?? []).filter((plan) => plan.days_left !== null && plan.days_left >= 0).sort((a, b) => a.days_left! - b.days_left!)[0]

  const items: Item[] = [
    ...open.flatMap((request, i): (Item & { until: string })[] => {
      const waiting = (offers[i].data ?? []).filter((offer) => offer.can_accept)
      if (waiting.length === 0) return []
      const event = [request.event_type?.name, request.event_date && planDate(request.event_date)].filter(Boolean).join(', ')
      const until = waiting.map((offer) => offer.valid_until).sort()[0]
      return [{ until, key: request.id, icon: MailOpenIcon, title: `${count(waiting.length, 'offer')} to compare`, text: `${event}. ${waiting.length === 1 ? 'Valid' : 'The first one is valid'} until ${planDate(until)}.`, href: '/account/event-requests' }]
    }).sort((a, b) => a.until.localeCompare(b.until)),
    ...messageItems(inquiries.data?.data ?? []),
    ...(unread.data ? [{ key: 'unread', icon: BellIcon, title: count(unread.data, 'unread notification'), text: 'Updates about your inquiries, requests and plans.', href: '/account/notifications' }] : []),
  ]

  return (
    <div className="mt-8 grid grid-cols-1 gap-10">
      <section aria-labelledby="attention">
        <h2 id="attention" className="text-xl font-semibold">Needs your attention</h2>
        <div className="mt-3">
          {all.some((query) => query.isLoading) ? <SkeletonRows label="Checking for updates…" rows={2} avatar boxed={false} /> : <>
            {failed.length > 0 && <div className="mb-3"><FormAlert error={toApiError(failed[0].error)} onRetry={() => failed.forEach((query) => void query.refetch())} /></div>}
            {items.length > 0 ? (
              <ul className="divide-y divide-border border-y border-border">
                {items.map(({ key, icon: Icon, title, text, href }) => (
                  <li key={key} className="group relative flex items-center gap-4 py-4">
                    <IconTile><Icon /></IconTile>
                    <div className="min-w-0 flex-1">
                      <Link href={href} className="font-semibold break-words after:absolute after:inset-0 after:rounded-md group-hover:underline">{title}</Link>
                      <p className="text-sm text-muted-foreground">{text}</p>
                    </div>
                    <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                  </li>
                ))}
              </ul>
            ) : failed.length === 0 && <p className="rounded-lg bg-muted p-5 text-muted-foreground">Nothing is waiting for you right now.</p>}
          </>}
        </div>
      </section>

      {event && (
        <section aria-labelledby="next-event">
          <h2 id="next-event" className="text-xl font-semibold">Next event</h2>
          <div className="relative mt-3 flex items-center gap-4 rounded-lg border border-border p-4 transition-colors duration-150 hover:border-foreground/30">
            <CalendarPage date={event.event_date} eventType={event.event_type.slug} small />
            <div className="min-w-0 flex-1">
              <Link href={`/account/plans/${event.id}`} className="text-lg font-semibold break-words after:absolute after:inset-0 after:rounded-lg hover:underline">{event.title}</Link>
              <p className="text-sm text-muted-foreground">{countdown(event.days_left)} · {event.progress.done} of {event.progress.total} tasks done</p>
              {event.next_task && <p className="mt-1 text-sm break-words"><span className={event.next_task.due_date < manilaToday() ? 'font-semibold text-destructive' : 'text-muted-foreground'}>{event.next_task.due_date < manilaToday() ? 'Overdue:' : 'Next task:'}</span> {event.next_task.title}, {planDate(event.next_task.due_date)}</p>}
            </div>
            <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          </div>
        </section>
      )}

      <section aria-labelledby="start">
        <h2 id="start" className="text-xl font-semibold">Start something new</h2>
        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {STARTS.filter((start) => isCustomer || !start.customerOnly).map(({ icon: Icon, title, text, href }) => (
            <li key={href} className="relative flex min-w-0 gap-3 rounded-lg border border-border p-4 transition-colors duration-150 hover:border-foreground/30 sm:flex-col">
              <Icon aria-hidden="true" className="size-6 shrink-0 text-brand-strong" />
              <div className="min-w-0"><Link href={href} className="font-semibold after:absolute after:inset-0 after:rounded-lg hover:underline">{title}</Link><p className="mt-0.5 text-sm text-muted-foreground">{text}</p></div>
            </li>
          ))}
        </ul>
        {!me.roles.includes('supplier') && (
          <p className="mt-4 text-sm text-muted-foreground">Do you offer event services? <Link href="/supplier/register" className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline">List your business for free</Link></p>
        )}
      </section>
    </div>
  )
}
