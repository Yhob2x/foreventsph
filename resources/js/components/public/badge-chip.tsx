import { AwardIcon } from 'dafyn'
import { useState } from 'react'

/** A factual badge (recognition audit R-2). Hover shows its rule; a tap or click opens it too, so phones get it. */
export function BadgeChip({ label, description }: { label: string; description: string }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="inline-block">
      <button type="button" title={description} aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground outline-none transition-colors hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring">
        <AwardIcon aria-hidden="true" className="size-3.5 text-brand" />{label}
      </button>
      {open && <span className="mt-1 block max-w-64 text-xs text-muted-foreground">{description}</span>}
    </span>
  )
}
