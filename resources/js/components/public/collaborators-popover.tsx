import { ChevronDownIcon } from 'dafyn'
import { later } from '@/components/later'
import { cn } from '@/lib/utils'

export type PublicCollaborator = { id: string; name: string; slug: string; logo_url: string | null; role: string | null }
type Owner = { name: string; slug: string; logo_url: string | null }
export type CollaboratorsProps = { owner: Owner; collaborators: PublicCollaborator[]; className?: string }

/** "Owner + N" with the event team in a pop-up (EventTeamPopover), whose code no page needs to show its first photos. */
const Team = later(
  () => import('@/components/public/event-team-popover').then((module) => module.EventTeamPopover),
  ({ owner, collaborators, className }: CollaboratorsProps) => (
    <span className={cn('inline-flex min-h-11 items-center gap-1 text-sm font-bold', className)}>
      <span className="truncate">{owner.name} + {collaborators.length}</span>
      <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
    </span>
  ),
)

export function CollaboratorsPopover(props: CollaboratorsProps) {
  return props.collaborators.length === 0 ? null : <Team {...props} />
}
