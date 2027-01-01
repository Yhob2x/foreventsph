import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { AddBusiness } from '@/components/supplier/add-business'
import { AvailabilityCalendar } from '@/components/supplier/availability-calendar'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness } from '@/hooks/use-business'
import { toApiError } from '@/lib/api'

/** Calendar tab of the supplier's profile (WP-9.50): which dates the business can take. */
export function CalendarPage() {
  const { active } = useActiveBusiness()
  const business = useBusiness(active?.id)
  if (!active) return <AddBusiness />
  if (business.isError && !business.data) return <div className="px-4 py-8 sm:px-6"><FormAlert error={toApiError(business.error)} onRetry={() => void business.refetch()} /></div>
  if (!business.data) return <div className="px-4 py-8 sm:px-6"><SkeletonPanel label="Loading your calendar…" lines={6} /></div>
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h2 className="text-2xl font-semibold tracking-tight">Calendar</h2>
      <p className="mt-1 mb-6 max-w-prose text-sm text-muted-foreground">Customers search by the date of their event. Dates you mark available come first. Dates you leave empty show as “not confirmed”, never as available. Customers see these dates on your profile, without your notes.</p>
      {business.data.status === 'suspended' && <p className="mb-4 text-sm text-muted-foreground">You can change this when your business is no longer suspended.</p>}
      <AvailabilityCalendar key={business.data.id} business={business.data} locked={business.data.status === 'suspended' || !!active.read_only} />
    </div>
  )
}

export default CalendarPage
