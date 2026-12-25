import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Logo } from '@/components/supplier/album-credits-dialog'
import { SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { collaborationsKey, getCollaborations, respondCollaboration, type Collaboration } from '@/lib/supplier/collaborators-api'

/**
 * Collaborations (WP-2.17): albums of other suppliers that credit this business. Accept to show the credit on
 * the album and on your profile; leave at any time. Hidden when there is nothing to show.
 */
export function CollaborationsSection({ businessId }: { businessId: string }) {
  const queryClient = useQueryClient()
  const key = collaborationsKey(businessId)
  const query = useQuery({ queryKey: key, queryFn: () => getCollaborations(businessId) })
  const respond = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accept' | 'decline' | 'leave' }) => respondCollaboration(businessId, id, action),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })
  const rows = query.data ?? []
  if (query.isError && !query.data) return <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  if (rows.length === 0) return null
  const pending = rows.filter((row) => row.status === 'pending')
  const accepted = rows.filter((row) => row.status === 'accepted')

  const item = (row: Collaboration, actions: ReactNode) => (
    <li key={row.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
      <span className="size-14 shrink-0 overflow-hidden rounded bg-muted">
        {row.album.cover_url && <img src={row.album.cover_url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
      </span>
      <span className="min-w-0 flex-1">
        {row.album.url
          ? <a href={row.album.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-medium text-brand-strong underline md:min-h-6"><span className="truncate">{row.album.title}</span></a>
          : <span className="block truncate font-medium">{row.album.title}</span>}
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Logo name={row.owner.name} url={row.owner.logo_url} size="size-4" />
          <span className="truncate">by {row.owner.name}{row.role ? ` · you: ${row.role}` : ''}</span>
        </span>
      </span>
      {actions}
    </li>
  )

  return (
    <SectionCard id="portfolio-collaborations" title="Collaborations" description="Albums of other suppliers that credit your business. Accepted credits show on their album and on your profile.">
      {respond.isError && <div className="mb-3"><FormAlert error={withFieldMessage(respond.error)} /></div>}
      {pending.length > 0 && (
        <>
          <h3 className="mb-2 text-sm font-semibold">Invitations</h3>
          <ul aria-label="Invitations" className="mb-4 grid gap-2">
            {pending.map((row) => item(row, (
              <span className="flex gap-2">
                <Button type="button" className="h-11" disabled={respond.isPending} onClick={() => respond.mutate({ id: row.id, action: 'accept' })}>Accept</Button>
                <Button type="button" variant="outline" className="h-11" disabled={respond.isPending} onClick={() => respond.mutate({ id: row.id, action: 'decline' })}>Decline</Button>
              </span>
            )))}
          </ul>
        </>
      )}
      {accepted.length > 0 && (
        <>
          <h3 className="mb-2 text-sm font-semibold">Credited on</h3>
          <ul aria-label="Accepted credits" className="grid gap-2">
            {accepted.map((row) => item(row, (
              <Button type="button" variant="outline" className="h-11" disabled={respond.isPending} onClick={() => respond.mutate({ id: row.id, action: 'leave' })} aria-label={`Leave credit on ${row.album.title}`}>Leave</Button>
            )))}
          </ul>
        </>
      )}
    </SectionCard>
  )
}
