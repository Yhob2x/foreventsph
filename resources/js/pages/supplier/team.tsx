import { router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { SkeletonRows, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { keepPreviousOf } from '@/lib/keep-previous'
import { meQueryKey } from '@/lib/auth/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { billingKey, fetchBilling, manilaDate, plansOpen } from '@/lib/supplier/billing'
import {
  activityText, createInvite, fetchTeam, fetchTeamActivity, leaveTeam, removeMember, revokeInvite, teamActivityKey, teamKey, transferOwnership,
  type Team, type TeamMember,
} from '@/lib/supplier/team-api'

const ROLE_LABEL = { owner: 'Owner', editor: 'Editor' } as const

/** Ask once more before an action that changes who can manage the business. */
function Confirm({ label, question, confirmLabel, onConfirm, pending, destructive }: {
  label: string; question: string; confirmLabel: string; onConfirm: () => void; pending: boolean; destructive?: boolean
}) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <Button type="button" variant="outline" size="lg" onClick={() => setAsking(true)}>{label}</Button>
  return (
    <div role="group" aria-label={label} className="grid w-full gap-3 rounded-md border border-border p-4">
      <p className="text-sm">{question}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="lg" variant={destructive ? 'destructive' : 'default'} disabled={pending} onClick={onConfirm}>{confirmLabel}</Button>
        <Button type="button" variant="outline" size="lg" onClick={() => setAsking(false)}>Keep it</Button>
      </div>
    </div>
  )
}

function TransferForm({ businessId, businessName, member, ownerOnly, onDone }: { businessId: string; businessName: string; member: TeamMember; ownerOnly: boolean; onDone: () => void }) {
  const [name, setName] = useState('')
  const transfer = useMutation({ mutationFn: () => transferOwnership(businessId, member.id, name), onSuccess: onDone })
  const onSubmit = (event: FormEvent) => { event.preventDefault(); if (!transfer.isPending) transfer.mutate() }
  return (
    <form onSubmit={onSubmit} className="grid w-full gap-3 rounded-md border border-border p-4">
      <p className="text-sm">{member.name} becomes the owner, with billing and team access. You stay on the team as an editor.{ownerOnly && ' Your plan has room for the owner only, so you will only be able to view.'}</p>
      <div className="grid gap-2">
        <Label htmlFor={`transfer-${member.id}`}>Type {businessName} to confirm</Label>
        <Input id={`transfer-${member.id}`} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <FormAlert error={transfer.isError ? withFieldMessage(transfer.error) : null} />
      <div>
        <Button type="submit" size="lg" disabled={name.trim() !== businessName || transfer.isPending}>
          {transfer.isPending ? 'Transferring…' : 'Transfer ownership'}
        </Button>
      </div>
    </form>
  )
}

function InviteSection({ businessId, team, refresh }: { businessId: string; team: Team; refresh: () => void }) {
  const [email, setEmail] = useState('')
  const [made, setMade] = useState<{ email: string; link: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const invite = useMutation({
    mutationFn: (address: string) => createInvite(businessId, address),
    onSuccess: (result) => { setMade({ email: result.email, link: result.link }); setCopied(false); setEmail(''); refresh() },
  })
  const revoke = useMutation({ mutationFn: (id: number) => revokeInvite(businessId, id), onSuccess: refresh })
  const { used, max } = team.seats
  const full = max !== null && used >= max
  const billing = useQuery({ queryKey: billingKey(businessId), queryFn: () => fetchBilling(businessId), enabled: full })
  const canUpgrade = plansOpen(billing.data)
  const onSubmit = (event: FormEvent) => { event.preventDefault(); if (!invite.isPending) invite.mutate(email.trim()) }
  const copy = async (link: string) => {
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setCopied(false) }
  }

  return (
    <section aria-labelledby="invite-heading" className="grid gap-4">
      <div>
        <h3 id="invite-heading" className="text-lg font-medium">Invite an editor</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {max === null ? `${used} members, no limit on your plan.` : `${used} of ${max} members on your plan`} (waiting invites count too).
          {' '}Editors can update your profile, photos, services, Promo Studio, inquiries and leads. They cannot change its name and contact details, pay, delete the business or manage the team.
        </p>
      </div>
      {full ? (
        <p className="rounded-md bg-muted px-4 py-3 text-sm">
          {max === 1
            ? `Your plan has room for the owner only.${canUpgrade ? ' Upgrade your plan in the Plan tab to add people.' : ''}`
            : `Your team is full. ${canUpgrade ? 'Upgrade your plan in the Plan tab, or remove someone first.' : 'Remove someone first to invite another person.'}`}
        </p>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="grid gap-2">
            <Label htmlFor="invite-email">Their Google email</Label>
            <Input id="invite-email" type="email" required maxLength={254} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" size="lg" disabled={invite.isPending}>{invite.isPending ? 'Creating…' : 'Create invite link'}</Button>
        </form>
      )}
      <FormAlert error={invite.isError ? withFieldMessage(invite.error) : revoke.isError ? withFieldMessage(revoke.error) : null} />
      {made && (
        <div className="grid gap-2 rounded-md border border-primary p-4">
          <p className="text-sm font-medium">Invite link for {made.email}</p>
          <p className="text-sm text-muted-foreground">
            foreventsPh does not send emails. Copy this link and send it yourself, for example on Messenger.
            It works once, for 7 days, and only for the Google account with this email. You will not see this link again.
          </p>
          <Input readOnly aria-label="Invite link" value={made.link} onFocus={(e) => e.currentTarget.select()} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="lg" onClick={() => void copy(made.link)}>Copy link</Button>
            {copied && <span role="status" className="text-sm text-muted-foreground">Copied</span>}
          </div>
        </div>
      )}
      {team.invites.length > 0 && (
        <div>
          <h4 className="text-sm font-medium">Waiting to join</h4>
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {team.invites.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span>
                  <span className="font-medium break-all">{item.email}</span>
                  <span className="block text-muted-foreground">Link expires {manilaDate(item.expires_at)}</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="lg" disabled={invite.isPending} onClick={() => invite.mutate(item.email)}>New link</Button>
                  <Button type="button" variant="outline" size="lg" disabled={revoke.isPending} onClick={() => revoke.mutate(item.id)}>Cancel invite</Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function ActivitySection({ businessId }: { businessId: string }) {
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: teamActivityKey(businessId, page), queryFn: () => fetchTeamActivity(businessId, page), placeholderData: keepPreviousOf([...teamKey(businessId), 'activity']) })
  return (
    <section aria-labelledby="activity-heading">
      <h3 id="activity-heading" className="text-lg font-medium">Activity</h3>
      <p className="mt-1 text-sm text-muted-foreground">Team and plan changes for this business, newest first.</p>
      {query.isPending ? <div className="mt-3"><SkeletonRows label="Loading activity…" boxed={false} /></div>
        : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
          : query.data.data.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nothing yet.</p>
            : (
              <>
                <Updating busy={query.isPlaceholderData}>
                <ul className="mt-3 divide-y divide-border border-y border-border">
                  {query.data.data.map((entry) => (
                    <li key={entry.id} className="py-3 text-sm">
                      <p className="break-words">{activityText(entry)}</p>
                      {entry.created_at && <p className="text-muted-foreground">{manilaDate(entry.created_at)}</p>}
                    </li>
                  ))}
                </ul>
                </Updating>
                {query.data.meta.last_page > 1 && (
                  <div className="mt-3 flex items-center gap-3">
                    <Button type="button" variant="outline" size="lg" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button>
                    <span className="text-sm text-muted-foreground">Page {page} of {query.data.meta.last_page}</span>
                    <Button type="button" variant="outline" size="lg" disabled={page >= query.data.meta.last_page} onClick={() => setPage(page + 1)}>Older</Button>
                  </div>
                )}
              </>
            )}
    </section>
  )
}

function TeamBody({ businessId, businessName, team }: { businessId: string; businessName: string; team: Team }) {
  const queryClient = useQueryClient()
  const [transferTo, setTransferTo] = useState<string | null>(null)
  const refresh = () => void queryClient.invalidateQueries({ queryKey: teamKey(businessId) })
  const remove = useMutation({ mutationFn: (id: string) => removeMember(businessId, id), onSuccess: refresh })
  const leave = useMutation({
    mutationFn: () => leaveTeam(businessId),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: meQueryKey }); router.visit('/supplier/profile', { replace: true }) },
  })
  const owner = team.can_manage
  const me = team.members.find((member) => member.is_you)

  return (
    <div className="grid gap-10">
      <section aria-labelledby="members-heading">
        <h3 id="members-heading" className="text-lg font-medium">Members</h3>
        {!owner && <p className="mt-1 text-sm text-muted-foreground">Only the owner can invite or remove people.</p>}
        {owner && team.members.some((member) => member.read_only) && (
          <p className="mt-1 text-sm text-muted-foreground">Your plan has room for {team.seats.max === 1 ? 'the owner only' : `${team.seats.max} people`}. People marked “view only” can look but not change anything until you remove someone or your plan has more room.</p>
        )}
        <FormAlert error={remove.isError ? withFieldMessage(remove.error) : null} />
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {team.members.map((member) => (
            <li key={member.id} className="grid gap-3 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  <span className="font-medium">{member.name}{member.is_you ? ' (you)' : ''}</span>
                  {member.email && <span className="block break-all text-muted-foreground">{member.email}</span>}
                </span>
                <span className="text-muted-foreground">{ROLE_LABEL[member.role]}{member.read_only ? ', view only' : ''}{member.joined_at ? ` · since ${manilaDate(member.joined_at)}` : ''}</span>
              </div>
              {owner && member.role === 'editor' && (
                <div className="flex flex-wrap gap-3">
                  {transferTo !== member.id && <Button type="button" variant="outline" size="lg" onClick={() => setTransferTo(member.id)}>Make owner</Button>}
                  <Confirm label="Remove" question={`Remove ${member.name}? They lose access to this business at once.`} confirmLabel="Yes, remove" destructive
                    pending={remove.isPending} onConfirm={() => remove.mutate(member.id)} />
                  {transferTo === member.id && (
                    <TransferForm businessId={businessId} businessName={businessName} member={member} ownerOnly={team.seats.max === 1}
                      onDone={() => { setTransferTo(null); refresh(); void queryClient.invalidateQueries({ queryKey: meQueryKey }) }} />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {owner && <InviteSection businessId={businessId} team={team} refresh={refresh} />}

      {me && (me.role === 'editor' ? (
        <section aria-labelledby="leave-heading" className="grid gap-3">
          <h3 id="leave-heading" className="text-lg font-medium">Leave this business</h3>
          <FormAlert error={leave.isError ? withFieldMessage(leave.error) : null} />
          <div>
            <Confirm label="Leave business" question={`Leave ${businessName}? You will need a new invite to come back.`} confirmLabel="Yes, leave" destructive
              pending={leave.isPending} onConfirm={() => leave.mutate()} />
          </div>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">To leave this business, first make another member the owner.</p>
      ))}

      {owner && <ActivitySection businessId={businessId} />}
    </div>
  )
}

/** The Team tab (audit R13): owners manage members and invites; editors see the team and can leave. */
export function SupplierTeamPage() {
  usePageTitle('Team')
  const { active } = useActiveBusiness()
  const query = useQuery({ queryKey: teamKey(active?.id ?? ''), queryFn: () => fetchTeam(active!.id), enabled: !!active })
  if (!active) return <AddBusiness />

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">Team</h2>
      {query.isPending ? <SkeletonRows label="Loading your team…" action boxed={false} />
        : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
          : <TeamBody businessId={active.id} businessName={active.name} team={query.data} />}
    </div>
  )
}

export default SupplierTeamPage
