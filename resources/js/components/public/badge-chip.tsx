import { AwardIcon, BadgeCheckIcon, CalendarCheckIcon, CheckCircleIcon, SproutIcon } from 'dafyn'
import { useId, useState, type ReactNode } from 'react'

// One quiet icon per badge, so the row reads at a glance; unknown keys fall back to the award icon.
const ICONS: Record<string, ReactNode> = {
  verified: <BadgeCheckIcon aria-hidden="true" className="size-3.5 text-success" />,
  active: <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />,
  newcomer: <SproutIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />,
  complete_profile: <CheckCircleIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />,
  one_year: <CalendarCheckIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />,
}

/** The icon for a badge key, shared by cards and the dashboard so a badge looks the same everywhere. */
export function BadgeIcon({ badgeKey }: { badgeKey?: string }) {
  return (badgeKey && ICONS[badgeKey]) ?? <AwardIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
}

/** A factual badge (recognition audit R-2). Hover shows its rule; a tap or click opens it too, so phones get it. */
export function BadgeChip({ badgeKey, label, description }: { badgeKey?: string; label: string; description: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <span className="relative inline-block">
      {/* The pill stays small; the ::after area keeps the 44px tap target. */}
      <button type="button" title={description} aria-expanded={open} aria-controls={id}
        onClick={() => setOpen((v) => !v)} onBlur={() => setOpen(false)} onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }}
        className="relative inline-flex h-7 items-center gap-1.5 rounded-full bg-muted px-2.5 text-xs font-medium text-foreground outline-none transition-colors after:absolute after:-inset-x-1 after:-inset-y-2 hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-foreground aria-expanded:text-background">
        <BadgeIcon badgeKey={badgeKey} />
        {label}
      </button>
      {open && (
        <span id={id} role="note" className="absolute top-full left-0 z-20 mt-2 block w-64 rounded-md border border-border bg-white p-3 text-xs leading-relaxed text-muted-foreground shadow-md">
          {description}
        </span>
      )}
    </span>
  )
}
