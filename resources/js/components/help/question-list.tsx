import { Link } from '@inertiajs/react'
import { ChevronDownIcon } from 'dafyn'
import { cn } from '@/lib/utils'

/** Questions that open to their answer. `open` is the one shown at first (the #part of a help link), on a light ground. */
export function QuestionList({ items, open }: { items: readonly { id: string; q: string; a: string; link?: { href: string; label: string } }[]; open?: string }) {
  return (
    <div className="divide-y divide-border border-y border-border">
      {items.map(({ id, q, a, link }) => (
        <details key={id} id={id} open={id === open || undefined} className={cn('group scroll-mt-28 scroll-mb-24', id === open && '-mx-3 rounded-lg bg-brand-subtle px-3')}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-medium hover:text-brand-strong [&::-webkit-details-marker]:hidden">
            {q}
            <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="max-w-prose pb-5 text-base text-pretty">
            <p>{a}</p>
            {link && <Link href={link.href} className="mt-1 inline-flex min-h-11 items-center font-medium text-brand-strong underline underline-offset-4">{link.label}</Link>}
          </div>
        </details>
      ))}
    </div>
  )
}
