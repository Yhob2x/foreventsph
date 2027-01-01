import { BannedIcon, CheckCircleIcon, ClockIcon, HelpIcon } from 'dafyn'
import type { AvailabilityStatus } from '@/lib/availability'
import { cn } from '@/lib/utils'

/** One look per status everywhere: a color, an icon and words, so color is never the only sign. */
export const AVAILABILITY = {
  available: { label: 'Available', icon: CheckCircleIcon, tone: 'bg-success/10 text-success' },
  limited: { label: 'Limited availability', icon: ClockIcon, tone: 'bg-warning/10 text-warning' },
  unavailable: { label: 'Unavailable', icon: BannedIcon, tone: 'bg-destructive/10 text-destructive' },
  not_set: { label: 'Availability not confirmed', icon: HelpIcon, tone: 'bg-muted text-muted-foreground' },
} satisfies Record<AvailabilityStatus | 'not_set', unknown>

export function AvailabilityBadge({ status, className }: { status: keyof typeof AVAILABILITY; className?: string }) {
  const { label, icon: Icon, tone } = AVAILABILITY[status]
  return <span className={cn('inline-flex h-7 w-fit items-center gap-1.5 rounded-full px-3 text-sm font-semibold', tone, className)}><Icon aria-hidden="true" className="size-4 shrink-0" />{label}</span>
}
