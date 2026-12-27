import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SectionCard } from '@/components/supplier/section-card'
import { SkeletonRows } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { dateRanges } from '@/lib/supplier/date-ranges'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { getUnavailableDates, setUnavailableDates, unavailableDatesKey, type Business } from '@/lib/supplier/api'
import { toast } from '@/lib/toast'

const day = (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-PH', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

const rangeLabel = ({ from, to }: { from: string; to: string }) => (from === to ? day(from) : `${day(from)} to ${day(to)}`)

/** Dates the business cannot take (BR-097, WP-9.20). Customers never see the list, only an answer about their own date. */
export function UnavailableDates({ business }: { business: Business }) {
  const client = useQueryClient()
  const key = unavailableDatesKey(business.id)
  const query = useQuery({ queryKey: key, queryFn: () => getUnavailableDates(business.id) })
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [today] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))
  const save = useMutation({
    mutationFn: (input: { from: string; to: string; unavailable: boolean }) => setUnavailableDates(business.id, input),
    onSuccess: (dates, input) => {
      client.setQueryData(key, dates)
      toast(input.unavailable ? `Marked as not available: ${rangeLabel(input)}.` : `Open again: ${rangeLabel(input)}.`)
      if (input.unavailable) { setFrom(''); setTo('') }
    },
  })
  return (
    <SectionCard id="unavailable-dates" title="Dates you cannot take" description="Customers who search for one of these dates do not see you, and you get no leads for them. A customer who asks about such a date is told before sending. All other dates stay open.">
      {business.status === 'suspended' ? <p className="text-sm text-muted-foreground">You can change this when your business is no longer suspended.</p> : (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (from && !save.isPending) save.mutate({ from, to: to || from, unavailable: true }) }}>
          <FormField id="unavailable-from" label="From" type="date" required min={today} className="h-11 w-44" value={from} onChange={(event) => setFrom(event.target.value)} />
          <FormField id="unavailable-to" label="To (optional)" type="date" min={from || today} className="h-11 w-44" value={to} onChange={(event) => setTo(event.target.value)} />
          <Button type="submit" className="h-11" disabled={!from || save.isPending}>{save.isPending ? 'Saving…' : 'Mark as not available'}</Button>
        </form>
      )}
      {save.isError && <div className="mt-4"><FormAlert error={withFieldMessage(save.error)} /></div>}
      <div className="mt-5">
        {query.isPending ? <SkeletonRows label="Loading your dates…" rows={2} boxed={false} /> : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : query.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No dates marked. Customers can ask you about any date.</p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {dateRanges(query.data).map((range) => (
              <li key={range.from} className="flex flex-wrap items-center justify-between gap-x-4 py-1 text-sm">
                <span className="min-w-0">{rangeLabel(range)}</span>
                {business.status !== 'suspended' && <Button type="button" variant="ghost" className="h-11" aria-label={`Open ${rangeLabel(range)} again`} disabled={save.isPending} onClick={() => save.mutate({ ...range, unavailable: false })}>Open again</Button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  )
}
