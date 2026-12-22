import type { ReactNode } from 'react'

export function SectionCard({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-lg border border-border p-5 sm:p-6">
      <h2 id={`${id}-heading`} className="text-lg font-medium">
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  )
}

/** Inline "Saved" confirmation next to a section's save button. */
export function SavedNote({ show }: { show: boolean }) {
  return (
    <span role="status" aria-live="polite" className="text-sm text-muted-foreground">
      {show ? 'Saved.' : ''}
    </span>
  )
}
