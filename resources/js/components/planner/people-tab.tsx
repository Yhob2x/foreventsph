import { router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { Field } from '@/components/planner/event-fields'
import { fieldClass, fieldErrors, useFocusError } from '@/components/planner/event-form'
import { personName, planTime, ROLE_LABEL } from '@/components/planner/plan-text'
import { TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useShown } from '@/components/planner/use-shown'
import { Initials } from '@/components/planner/visuals'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { eventPlanKeys, invitePlanMember, leavePlan, memberRoles, removePlanMember, updatePlanMember, type PlanMemberRole, type PlanPerson } from '@/lib/event-plans'
import { copyToClipboard } from '@/lib/public/share'
import { cn } from '@/lib/utils'

/** Only the owner can let someone else manage the plan. */
const roleOptions = (isOwner: boolean) => (isOwner ? memberRoles : memberRoles.filter((role) => role !== 'administrator')).map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)

/** The link exists only in the answer to the invite, so it stays on screen until the person leaves the page or invites again. */
function InviteForm({ plan, change }: PlanTabProps) {
  const [link, setLink] = useState<{ url: string; email: string } | null>(null)
  const [copied, setCopied] = useState('')
  const invite = useMutation({
    mutationFn: async (input: { email: string; role: PlanMemberRole }) => {
      let url = ''
      await change.save(async () => {
        const result = await invitePlanMember(plan.id, input)
        url = result.invite_url
        return result.data
      }, 'Invite link ready.')
      return { url, email: input.email }
    },
    onSuccess: setLink,
  })
  const formRef = useRef<HTMLFormElement>(null)
  useFocusError(formRef, invite.error)
  const error = invite.isError ? toApiError(invite.error) : null
  const errors = fieldErrors(error)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget
    const form = new FormData(element)
    setCopied('')
    setLink(null)
    invite.mutate({ email: String(form.get('email')).trim(), role: form.get('role') as PlanMemberRole }, { onSuccess: () => element.reset() })
  }

  return (
    <section aria-labelledby="invite-heading" className="mt-8 rounded-lg border border-border p-4 sm:p-6">
      <h3 id="invite-heading" className="text-lg font-semibold">Invite someone</h3>
      <p className="mt-1 text-sm text-muted-foreground">We make a link for one Google account. We do not send an email: you share the link yourself.</p>
      <form ref={formRef} onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-start">
        <Field id="invite-email" label="Their Google email" error={errors.email}>{(props) => <input {...props} name="email" type="email" required maxLength={254} autoComplete="off" />}</Field>
        <Field id="invite-role" label="What they can do" error={errors.role}>{(props) => <select {...props} name="role" defaultValue="editor">{roleOptions(plan.role === 'owner')}</select>}</Field>
        <Button type="submit" size="lg" className="sm:mt-6" disabled={invite.isPending}>{invite.isPending ? 'Making the link…' : 'Make link'}</Button>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">People who can edit see everything in the plan, private notes too. People who can manage also invite and remove people. People who can view do not see quoted and actual costs, payments, the guest list, documents, quotation notes, notes on suppliers or inquiries.</p>
      {error && !errors.email && <div className="mt-4"><FormAlert error={error} /></div>}
      {link && (
        <div className="mt-4 rounded-lg bg-brand-subtle p-4">
          <label className="block text-sm font-semibold">Link for {link.email}
            <input readOnly value={link.url} onFocus={(event) => event.currentTarget.select()} className={fieldClass} />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button type="button" className="h-11" onClick={async () => setCopied((await copyToClipboard(link.url)) ? 'Link copied' : 'Copy failed. Select the link and copy it.')}>Copy link</Button>
            <p role="status" className="text-sm">{copied}</p>
          </div>
          <p className="mt-2 text-sm">Copy it now: we cannot show this link again. It works once, for 7 days. Inviting the same email again makes a new link.</p>
        </div>
      )}
    </section>
  )
}

export function PeopleTab({ plan, canEdit, change }: PlanTabProps) {
  const client = useQueryClient()
  const isOwner = plan.role === 'owner'
  const manages = isOwner || plan.role === 'administrator'
  const [removing, setRemoving] = useState<PlanPerson | null>(null)
  const roles = useShown<PlanMemberRole>(change)
  const [leaving, setLeaving] = useState(false)
  const leave = useMutation({
    mutationFn: () => leavePlan(plan.id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: [...eventPlanKeys.mine, 'list'] })
      router.visit('/account/plans', { replace: true })
    },
  })

  return (
    <div>
      <TabHeader title="People" text={manages ? 'Plan together with family, friends or your coordinator.' : 'Only the owner and people who can manage this plan can invite or remove people.'} />
      {plan.organizer_name && <p className="mt-4 rounded-lg bg-brand-subtle p-4 text-sm">{plan.organizer_name} organizes this event{isOwner ? '. They can see and change everything in the plan. Remove their person below to stop that.' : ' for its owner.'}</p>}
      <ul className="mt-6 divide-y divide-border border-y border-border">
        {plan.people.map((person) => (
          <li key={person.id ?? 'owner'} className="flex flex-wrap items-center gap-3 py-3">
            <Initials name={personName(person)} className={person.pending ? 'border border-dashed border-input bg-background text-muted-foreground' : undefined} />
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-semibold break-words">{personName(person)}</p>
              <p className="text-sm text-muted-foreground">
                {ROLE_LABEL[person.role]}{person.pending && (person.expired ? ' · Invite expired' : ` · Invited, link works until ${person.expires_at ? planTime(person.expires_at) : 'it is used'}`)}
              </p>
            </div>
            {(isOwner || (manages && person.role !== 'administrator')) && person.id && <>
              {!person.expired && (
                <select aria-label={`What ${personName(person)} may do`} value={roles.of(person.id, person.role as PlanMemberRole)} onChange={(event) => { const role = event.target.value as PlanMemberRole; roles.set(person.id!, role, () => updatePlanMember(plan.id, person.id!, role), `${personName(person)}: ${ROLE_LABEL[role].toLowerCase()}.`) }} className={cn(fieldClass, 'mt-0 w-auto')}>{roleOptions(isOwner)}</select>
              )}
              <Button type="button" variant="ghost" className="h-11 px-4 text-destructive" onClick={() => setRemoving(person)}>{person.pending ? 'Cancel invite' : 'Remove'}{' '}<span className="sr-only">{personName(person)}</span></Button>
            </>}
          </li>
        ))}
      </ul>
      {manages && <InviteForm plan={plan} canEdit={canEdit} change={change} />}
      {!isOwner && (
        <div className="mt-6">
          {leave.isError && <div className="mb-3"><FormAlert error={toApiError(leave.error)} /></div>}
          <Button type="button" variant="outline" size="lg" disabled={leave.isPending} onClick={() => setLeaving(true)}>{leave.isPending ? 'Leaving…' : 'Leave this plan'}</Button>
        </div>
      )}
      <ConfirmDialog
        open={removing !== null}
        title={removing?.pending ? 'Cancel this invite?' : `Remove ${removing ? personName(removing) : ''}?`}
        description={removing?.pending ? 'The link stops working right away.' : 'They can no longer open this plan. Tasks given to them stay, without a name.'}
        confirmLabel={removing?.pending ? 'Cancel invite' : 'Remove'}
        dismissLabel="Keep"
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing?.id) { const { id, pending } = removing; change.apply(() => removePlanMember(plan.id, id), pending ? 'Invite cancelled.' : 'Person removed.') }
          setRemoving(null)
        }}
      />
      <ConfirmDialog open={leaving} title="Leave this plan?" description="You can only come back when someone invites you again." confirmLabel="Leave plan" onClose={() => setLeaving(false)} onConfirm={() => { setLeaving(false); leave.mutate() }} />
    </div>
  )
}
