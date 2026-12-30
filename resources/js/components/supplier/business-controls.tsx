import { router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { ConfirmButton } from '@/components/supplier/confirm-button'
import { SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { meQueryKey } from '@/lib/auth/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, createBusiness, setBusinessPaused, type Business } from '@/lib/supplier/api'
import { toast } from '@/lib/toast'

/** Takes the profile offline or puts it back (WP-9.20). Only the owner, and only a profile foreventsPh did not take offline. */
function usePause(business: Business) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (paused: boolean) => setBusinessPaused(business.id, paused),
    onSuccess: (_, paused) => toast(paused ? 'Your profile is paused.' : 'Your profile is back online.'),
    // Also after a refusal: an admin may have decided something in the meantime.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: businessKey(business.id), exact: true })
      void client.invalidateQueries({ queryKey: meQueryKey })
    },
  })
}

export function ResumeButton({ business }: { business: Business }) {
  const pause = usePause(business)
  return (
    <div className="mt-2 grid justify-items-start gap-2">
      {pause.isError && <FormAlert error={withFieldMessage(pause.error)} />}
      <Button type="button" className="h-11" disabled={pause.isPending} onClick={() => pause.mutate(false)}>{pause.isPending ? 'Putting it back…' : 'Put my profile back online'}</Button>
    </div>
  )
}

export function PauseSection({ business }: { business: Business }) {
  const pause = usePause(business)
  if (business.role !== 'owner' || (business.status !== 'published' && !business.paused)) return null
  return (
    <SectionCard id="pause" title="Pause your profile" description="For a break or a full calendar. Customers cannot find you while it is paused. A direct link to one of your photos still opens it. Nothing is deleted, and you put it back yourself at any time.">
      {business.paused ? <ResumeButton business={business} /> : (
        <div className="grid justify-items-start gap-3">
          {pause.isError && <FormAlert error={withFieldMessage(pause.error)} />}
          <ConfirmButton label="Pause my profile" question="Customers will not find you, and you get no new inquiries or leads. Your open conversations stay." confirmLabel="Pause it" dismissLabel="Keep it online" pending={pause.isPending} onConfirm={() => pause.mutate(true)} />
        </div>
      )}
    </SectionCard>
  )
}

/** One account can run several businesses (BR-048); the server sets the limit. */
export function AddAnotherSection() {
  const client = useQueryClient()
  const [name, setName] = useState('')
  const create = useMutation({
    mutationFn: () => createBusiness(name.trim()),
    onSuccess: async (business) => {
      await client.invalidateQueries({ queryKey: meQueryKey })
      router.visit(`/supplier/${business.slug}`)
    },
  })
  return (
    <SectionCard id="another-business" title="Add another business" description="For a second brand or service with its own profile. Each business has its own photos, plan and inquiries.">
      <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (!create.isPending) create.mutate() }}>
        <FormField id="another-business-name" label="Name of the new business" autoComplete="off" required minLength={2} maxLength={150} value={name} onChange={(event) => setName(event.target.value)} />
        {create.isError && <FormAlert error={withFieldMessage(create.error)} />}
        <div><Button type="submit" variant="outline" className="h-11" disabled={create.isPending || create.isSuccess || name.trim().length < 2}>{create.isPending || create.isSuccess ? 'Adding…' : 'Add business'}</Button></div>
      </form>
    </SectionCard>
  )
}
