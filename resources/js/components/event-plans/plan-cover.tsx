import { BabyIcon, BriefcaseIcon, CakeBirthdayIcon, CalendarHeartIcon, CrownPartyIcon, GraduationCapIcon, HeartIcon, PartyPopperIcon, RingWeddingIcon, type DafynIcon } from 'dafyn'
import { useId } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import type { PlanPhoto } from '@/lib/event-plans'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { cn } from '@/lib/utils'

const EVENT_ICONS: Record<string, DafynIcon> = {
  wedding: RingWeddingIcon, birthday: CakeBirthdayIcon, debut: CrownPartyIcon, christening: BabyIcon, anniversary: HeartIcon, graduation: GraduationCapIcon, corporate: BriefcaseIcon, other: PartyPopperIcon,
}

export function EventIcon({ type, className }: { type: string | undefined; className?: string }) {
  const Icon = (type && EVENT_ICONS[type]) || CalendarHeartIcon
  return <Icon aria-hidden="true" className={className} />
}

const SWAG = 240
const HOUSE_COLORS = ['var(--brand)', 'var(--background)', 'var(--chart-3)']

/** Fiesta paper flags on a line, in the colors of the event: what a plan shows until it has a photo. */
function Banderitas({ colors }: { colors: string[] }) {
  const id = useId()
  const palette = colors.length > 0 ? colors : HOUSE_COLORS
  // Whole rounds of the palette on one line, so the colors keep their order where the pattern repeats.
  const count = Math.max(1, Math.round(9 / palette.length)) * palette.length
  return (
    <svg aria-hidden="true" className="absolute inset-x-0 top-0 h-16 w-full">
      <defs>
        <pattern id={id} width={SWAG} height="64" patternUnits="userSpaceOnUse">
          <path d={`M0 3Q${SWAG / 2} 43 ${SWAG} 3`} fill="none" stroke="var(--foreground)" strokeOpacity="0.45" />
          {Array.from({ length: count }, (_, i) => {
            const at = (i + 0.5) / count
            return <path key={i} d="M-8 0H8V25L0 18L-8 25Z" fill={palette[i % palette.length]} stroke="var(--foreground)" strokeOpacity="0.14" transform={`translate(${at * SWAG} ${3 + 80 * at * (1 - at)}) rotate(${(1 - 2 * at) * 16})`} />
          })}
        </pattern>
      </defs>
      <rect width="100%" height="64" fill={`url(#${id})`} />
    </svg>
  )
}

/** The picture of a plan: a supplier's photo from it, or banderitas with the icon of the event. The caller credits the photo. */
export function PlanCover({ photo, colors = [], eventType, alt, sizes = IMAGE_SIZES.viewer, eager, className }: {
  photo?: PlanPhoto | null
  colors?: string[]
  eventType?: string
  /** Leave it out where a title beside the picture already says it. */
  alt?: string
  sizes?: string
  eager?: boolean
  className?: string
}) {
  return (
    <div className={cn('relative overflow-hidden bg-brand-subtle', className)}>
      {photo?.url
        ? <FadeImage key={photo.url} src={photo.url} srcSet={photo.srcset ?? undefined} sizes={sizes} alt={alt ?? ''} loading={eager ? 'eager' : 'lazy'} decoding="async" className="size-full object-cover" />
        : <><Banderitas colors={colors} /><span className="flex size-full items-center justify-center pt-10"><EventIcon type={eventType} className="size-14 text-brand-strong" /></span></>}
    </div>
  )
}

const part = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-PH', options).format(new Date(`${date}T00:00:00`))

/** The event date as a page of a wall calendar. It only pictures the date: the words stand beside it. */
export function CalendarPage({ date, eventType, small, className }: { date: string | null; eventType?: string; small?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-background text-center', small ? 'w-16' : 'w-24 sm:w-28', className)}>
      <span className={cn('bg-brand font-semibold text-white', small ? 'py-0.5 text-xs' : 'py-1.5 text-sm')}>{date ? part(date, { month: 'short', year: small ? undefined : 'numeric' }) : 'Date'}</span>
      {date ? <>
        <span className={cn('font-bold tabular-nums', small ? 'pt-1 text-2xl leading-none' : 'pt-2 text-5xl leading-none')}>{part(date, { day: 'numeric' })}</span>
        <span className={cn('text-muted-foreground', small ? 'pt-0.5 pb-1 text-xs' : 'pt-1 pb-2 text-sm')}>{part(date, { weekday: small ? 'short' : 'long' })}</span>
      </> : <span className={cn('flex items-center justify-center', small ? 'h-12.5' : 'h-22')}><EventIcon type={eventType} className={cn('text-brand-strong', small ? 'size-7' : 'size-10')} /></span>}
    </span>
  )
}
