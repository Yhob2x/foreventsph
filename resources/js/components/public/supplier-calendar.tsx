import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { MonthCalendar } from '@/components/month-calendar'
import { toApiError } from '@/lib/api'
import { manilaToday } from '@/lib/availability'
import { discoveryKeys, getSupplierCalendar } from '@/lib/public/discovery'

/** What customers see of a supplier's calendar (WP-9.51): the status of each date, never notes or how many bookings. */
export function SupplierCalendar({ slug, name, preview, onAsk }: { slug: string; name: string; /** ULID: its own team looks, maybe before it is online. */ preview?: string; /** Without it the dates can only be read. */ onAsk?: (date: string) => void }) {
  const [today] = useState(manilaToday)
  const [month, setMonth] = useState(today.slice(0, 7))
  const query = useQuery({ queryKey: discoveryKeys.calendar(preview ?? slug, month), queryFn: () => getSupplierCalendar(slug, month, preview), ...(preview && { staleTime: 0 }) })
  return (
    <section className="max-w-4xl pt-6">
      <h2 className="text-lg font-semibold">Calendar</h2>
      <p className="mt-1 mb-4 max-w-prose text-sm text-muted-foreground">{onAsk && 'Press a date to send a message about it. '}“Not confirmed” means {name} has not said yet, so ask.</p>
      {query.isError && <div className="mb-4"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>}
      <MonthCalendar today={today} month={month} onMonth={setMonth} days={query.data && new Map(query.data.map((day) => [day.date, day]))} emptyLabel="Not confirmed" disabled={!onAsk} onPress={(date) => onAsk?.(date)} />
    </section>
  )
}
