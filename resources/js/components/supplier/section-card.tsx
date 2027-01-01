import type { ReactNode } from 'react'

/** `plain` drops the box, for a section that already stands in a card. */
export function SectionCard({ id, title, description, plain, children }: { id: string; title: string; description?: string; plain?: boolean; children: ReactNode }) {
  const Heading = plain ? 'h3' : 'h2'
  return (
    <section aria-labelledby={`${id}-heading`} className={plain ? undefined : 'rounded-lg border border-border p-5 sm:p-6'}>
      <Heading id={`${id}-heading`} className="text-lg font-medium">
        {title}
      </Heading>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  )
}

/** The save button of a section in the Edit profile info window: in view while a long form scrolls. */
export function SaveBar({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-(--tab-bar) z-10 -mx-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border bg-popover px-5 py-3 sm:-mx-6 sm:px-6">{children}</div>
}

/** Inline "Saved" confirmation next to a section's save button. */
export function SavedNote({ show }: { show: boolean }) {
  return (
    <span role="status" aria-live="polite" className="text-sm text-muted-foreground">
      {show ? 'Saved.' : ''}
    </span>
  )
}
