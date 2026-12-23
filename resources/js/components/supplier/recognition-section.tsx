import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { AwardIcon, BadgeCheckIcon, CheckIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { toApiError } from '@/lib/api'
import { getRecognition, recognitionKey } from '@/lib/supplier/recognition-api'

/** Where each requirement is met (SupplierRecognition::requirements `action`); none when only time or customers can meet it. */
const ACTION_TAB: Record<string, string> = {
  publish: '/verification', profile: '', verification: '/verification', photos: '/photos', inquiries: '/inquiries',
}

/**
 * Level and badges on the dashboard (recognition audit R-1). Only the supplier sees the level (D-3); badges come from
 * recorded data and never change search order (D-5). Calm by design: no confetti, streaks or countdowns.
 */
export function RecognitionSection({ businessId, slug }: { businessId: string; slug: string }) {
  const query = useQuery({ queryKey: recognitionKey(businessId), queryFn: () => getRecognition(businessId) })

  let body
  if (query.isError) body = <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  else if (!query.data) body = <p role="status" className="text-sm text-muted-foreground">Loading your level…</p>
  else {
    const { level, next, badges } = query.data
    body = (
      <div className="grid gap-6 rounded-lg border border-border p-5">
        <div>
          <p className="text-sm text-muted-foreground">Level {level.number} of 5</p>
          <p className="text-xl font-semibold">{level.name}</p>
          {next ? (
            <>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`Progress to ${next.name}`}
                aria-valuemin={0} aria-valuemax={next.total} aria-valuenow={next.met} aria-valuetext={`${next.met} of ${next.total} done`}>
                <div className="h-full rounded-full bg-brand transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(next.met / next.total) * 100}%` }} />
              </div>
              <p className="mt-2 text-sm">Next: <strong>{next.name}</strong> · {next.met} of {next.total} done</p>
              <ul className="mt-3 grid gap-1">
                {next.requirements.map((item) => {
                  const tab = item.action === null ? undefined : ACTION_TAB[item.action]
                  const text = <span className={item.met ? 'text-muted-foreground' : ''}>{item.label}</span>
                  return (
                    <li key={item.key} className="flex min-h-11 items-center gap-2 text-sm">
                      {item.met
                        ? <CheckIcon aria-label="Done" className="size-4 shrink-0 text-success" />
                        : <span aria-label="Not yet" role="img" className="size-4 shrink-0 rounded-full border-2 border-border" />}
                      {!item.met && tab !== undefined ? <Link href={`/supplier/${slug}${tab}`} className="text-brand-strong underline">{item.label}</Link> : text}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : <p className="mt-2 text-sm text-muted-foreground">You have reached the top level.</p>}
          <p className="mt-3 text-xs text-muted-foreground">Only you see your level. It never changes where you appear in search, and no plan can buy it.</p>
        </div>

        <div className="border-t border-border pt-5">
          <h4 className="font-medium">Badges</h4>
          {badges.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">No badges yet. Badges come from what you do on foreventsPh, such as completing your profile or getting verified.</p> : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {badges.map((badge) => (
                <li key={badge.key} className="flex gap-3">
                  {badge.key === 'verified' ? <BadgeCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" /> : <AwardIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />}
                  <span><span className="block text-sm font-medium">{badge.label}</span><span className="block text-xs text-muted-foreground">{badge.description}</span></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    )
  }
  return (
    <section aria-labelledby="level-heading" className="mt-10">
      <h3 id="level-heading" className="mb-3 text-lg font-medium">Your level and badges</h3>
      {body}
    </section>
  )
}
