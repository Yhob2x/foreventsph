import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ChevronDownIcon, ClockIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { BadgeIcon } from '@/components/public/badge-chip'
import { toApiError } from '@/lib/api'
import { getRecognition, recognitionKey, type Recognition } from '@/lib/supplier/recognition-api'

/** Where each requirement is met (SupplierRecognition::requirements `action`), and the button that goes there. */
const ACTIONS: Record<string, { tab: string; button: string }> = {
  publish: { tab: '/verification', button: 'Publish profile' },
  profile: { tab: '', button: 'Finish profile' },
  verification: { tab: '/verification', button: 'Get verified' },
  photos: { tab: '/photos', button: 'Add work' },
  inquiries: { tab: '/inquiries', button: 'Open inquiries' },
}

/** Why each requirement matters, in one factual line. Keys from SupplierRecognition::requirements. */
const WHY: Record<string, string> = {
  published: 'Customers can find you once your profile is live.',
  completeness: 'A full profile answers questions before customers message you.',
  verified: 'Tells customers an admin checked that your business is real.',
  days_published: 'Comes with time on foreventsPh. Nothing to do.',
  works: 'Your work is the first thing customers look at.',
  response_rate: 'Counts replies in Messages and proposals you sent. Inquiries from guests are left out.',
  active: 'A recent edit or new photo shows customers you are open for events.',
}

const actionClass = 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-border px-4 text-sm font-semibold hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

/** Five steps: earned filled, current marked, future muted. Names show from `sm`; on phones the heading names the level. */
function LevelTrack({ levels, current }: { levels: string[]; current: number }) {
  return (
    <ol aria-label="Levels" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))` }}>
      {levels.map((name, index) => {
        const number = index + 1
        const state = number < current ? 'reached' : number === current ? 'current level' : 'not yet'
        return (
          <li key={name} aria-current={number === current ? 'step' : undefined} className="grid gap-2">
            <span aria-hidden="true" className={`h-1.5 rounded-full ${number <= current ? 'bg-brand' : 'bg-muted'}`} />
            <span className={`truncate text-xs ${number === current ? 'font-semibold text-foreground' : number < current ? 'text-foreground' : 'text-muted-foreground'}`}>
              <span className="sr-only sm:not-sr-only">{name}</span><span className="sr-only">, {state}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function NextLevel({ next, slug }: { next: NonNullable<Recognition['next']>; slug: string }) {
  const todo = next.requirements.filter((item) => !item.met)
  const done = next.requirements.filter((item) => item.met)
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-medium">Next: {next.name}</p>
        <p className="text-sm text-muted-foreground tabular-nums">{next.met} of {next.total} done</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`Progress to ${next.name}`}
        aria-valuemin={0} aria-valuemax={next.total} aria-valuenow={next.met} aria-valuetext={`${next.met} of ${next.total} done`}>
        <div className="h-full rounded-full bg-brand transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(next.met / next.total) * 100}%` }} />
      </div>

      <ul aria-label={`To reach ${next.name}`} className="mt-4 divide-y divide-border rounded-lg border border-border">
        {todo.map((item) => {
          const action = item.action === null ? undefined : ACTIONS[item.action]
          return (
            <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:flex-nowrap">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{item.label}</span>
                {WHY[item.key] && <span className="block text-sm text-muted-foreground">{WHY[item.key]}</span>}
              </span>
              {action
                ? <Link href={`/supplier/${slug}${action.tab}`} className={actionClass}>{action.button}<span className="sr-only">: {item.label}</span></Link>
                : <ClockIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
            </li>
          )
        })}
      </ul>

      {done.length > 0 && (
        <details className="group mt-3">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            Done ({done.length})<ChevronDownIcon aria-hidden="true" className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ul className="grid gap-1 pb-1">
            {done.map((item) => (
              <li key={item.key} className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-success" />{item.label}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function useRecognition(businessId: string) {
  return useQuery({ queryKey: recognitionKey(businessId), queryFn: () => getRecognition(businessId) })
}

/**
 * Level and progress on the Recognition tab (recognition audit R-1). Only the supplier sees the level (D-3).
 * Calm by design: no countdowns or pressure; private points and streaks live in the Activity card.
 */
export function LevelSection({ businessId, slug }: { businessId: string; slug: string }) {
  const query = useRecognition(businessId)

  let body
  if (query.isError) body = <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  else if (!query.data) body = <p role="status" className="text-sm text-muted-foreground">Loading your level…</p>
  else {
    const { level, levels, next } = query.data
    body = (
      <div className="grid gap-6 rounded-xl border border-border p-4 sm:p-6">
        <div className="grid gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Level {level.number} of {levels.length}</p>
            <p className="text-2xl font-semibold tracking-tight">{level.name}</p>
          </div>
          <LevelTrack levels={levels} current={level.number} />
        </div>

        {next ? <NextLevel next={next} slug={slug} /> : <p className="text-sm text-muted-foreground">You have reached the top level.</p>}

        <p className="text-xs text-muted-foreground">Only you see your level. It never changes where you appear in search, and no plan can buy it.</p>
      </div>
    )
  }
  return (
    <section aria-labelledby="level-heading">
      <h3 id="level-heading" className="mb-3 text-lg font-medium">Your level</h3>
      {body}
    </section>
  )
}

/** Badges earned and to earn (recognition audit R-1). From recorded data; they never change search order (D-5). */
export function BadgesSection({ businessId, slug }: { businessId: string; slug: string }) {
  const query = useRecognition(businessId)

  let body
  if (query.isError) body = <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  else if (!query.data) body = <p role="status" className="text-sm text-muted-foreground">Loading your badges…</p>
  else {
    const { badges, to_earn: toEarn } = query.data
    body = (
      <div className="grid gap-6 rounded-xl border border-border p-4 sm:p-6">
        <div>
          {badges.length === 0 && <p className="text-sm text-muted-foreground">No badges yet. Each one comes from something you do on foreventsPh.</p>}
          {(badges.length > 0 || toEarn.length > 0) && (
            <ul aria-label="Badges" className="mt-1 grid gap-4 sm:grid-cols-2">
              {badges.map((badge) => (
                <li key={badge.key} className="grid gap-1">
                  <span className="inline-flex h-7 w-fit items-center gap-1.5 rounded-full bg-muted px-2.5 text-xs font-medium"><BadgeIcon badgeKey={badge.key} />{badge.label}</span>
                  <span className="text-xs text-muted-foreground">{badge.description}</span>
                </li>
              ))}
              {toEarn.map((badge) => (
                <li key={badge.key} className="grid gap-1">
                  <span className="inline-flex h-7 w-fit items-center gap-1.5 rounded-full border border-dashed border-border px-2.5 text-xs font-medium text-muted-foreground">
                    {badge.label}<span className="sr-only">, not earned yet</span>
                  </span>
                  <span className="text-xs text-muted-foreground">To earn: {badge.description}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Not tracked, so never shown as done: plain links only. */}
        <div className="border-t border-border pt-5">
          <h4 className="font-medium">More ways to get noticed</h4>
          <ul className="mt-1 text-sm">
            <li><Link href={`/supplier/${slug}/promo`} className="inline-flex min-h-11 items-center text-brand-strong underline">Share your profile with a promo image</Link></li>
            <li><Link href={`/supplier/${slug}/services`} className="inline-flex min-h-11 items-center text-brand-strong underline">Update your services and prices</Link></li>
          </ul>
        </div>
      </div>
    )
  }
  return (
    <section aria-labelledby="badges-heading" className="mt-8">
      <h3 id="badges-heading" className="mb-3 text-lg font-medium">Badges</h3>
      {body}
    </section>
  )
}
