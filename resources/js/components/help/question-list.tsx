import { Link } from '@inertiajs/react'
import { ChevronDownIcon } from 'dafyn'

/** Questions that open to their answer. `open` is the one shown at first (the #part of a help link). */
export function QuestionList({ items, open }: { items: readonly { id: string; q: string; a: string; link?: { href: string; label: string } }[]; open?: string }) {
  return (
    <div className="divide-y divide-border border-y border-border">
      {items.map(({ id, q, a, link }) => (
        <details key={id} id={id} open={id === open || undefined} className="group scroll-mt-28">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
            {q}
            <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="pb-4 text-sm text-pretty text-muted-foreground">
            <p>{a}</p>
            {link && <Link href={link.href} className="mt-1 inline-flex min-h-11 items-center font-medium text-brand-strong underline underline-offset-4">{link.label}</Link>}
          </div>
        </details>
      ))}
    </div>
  )
}
