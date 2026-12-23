import { Link } from '@inertiajs/react'
import { ChevronDownIcon } from 'dafyn'
import { Popover } from 'radix-ui'
import { cn } from '@/lib/utils'

export type PublicCollaborator = { id: string; name: string; slug: string; logo_url: string | null; role: string | null }
type Owner = { name: string; slug: string; logo_url: string | null }

/**
 * Event collaborators (WP-2.17, Behance's "Multiple Owners" pattern): "Owner + N ▾" opens a compact list of the
 * album's owner and its accepted, publicly visible credits, each with View profile and Contact. The list fits
 * the viewport on phones. Credits are attribution only; the owner stays first and marked.
 */
export function CollaboratorsPopover({ owner, collaborators, className }: { owner: Owner; collaborators: PublicCollaborator[]; className?: string }) {
  if (collaborators.length === 0) return null
  const rows = [{ ...owner, id: 'owner', role: 'Owner' }, ...collaborators]
  return (
    <Popover.Root>
      <Popover.Trigger
        className={cn('inline-flex min-h-11 items-center gap-1 rounded text-sm font-bold hover:underline focus-visible:outline-2 focus-visible:outline-primary', className)}
        aria-label={`${owner.name} and ${collaborators.length} ${collaborators.length === 1 ? 'collaborator' : 'collaborators'}`}
      >
        <span className="truncate">{owner.name} + {collaborators.length}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-border bg-background p-2 shadow-lg data-open:animate-in data-open:fade-in-0 data-open:duration-150"
        >
          <p className="px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Event team</p>
          <ul className="grid">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-muted">
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-sm font-bold text-white">
                  {row.logo_url ? <img src={row.logo_url} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : row.name.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={`/suppliers/${row.slug}`} className="block truncate text-sm font-semibold hover:underline">{row.name}</Link>
                  {row.role && <span className="block truncate text-xs text-muted-foreground">{row.role}</span>}
                </span>
                {row.id !== 'owner' && (
                  <Link
                    href={`/suppliers/${row.slug}?inquire=1`}
                    className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/15"
                    aria-label={`Contact ${row.name}`}
                  >
                    Contact
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
