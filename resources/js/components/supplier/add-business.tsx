import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { MeStatus } from '@/components/auth/me-status'
import { SubmitButton } from '@/components/auth/submit-button'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { meQueryKey } from '@/lib/auth/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { createBusiness } from '@/lib/supplier/api'

/** Shown by supplier pages without an active business: the account is still loading, failed to load, or really has none. */
export function AddBusiness() {
  const { data: me, isFetching, refetch } = useMe({ retryOnMount: false }) // also shown when the request failed: see MeStatus
  const client = useQueryClient()
  const [name, setName] = useState('')
  const create = useMutation({
    mutationFn: () => createBusiness(name.trim()),
    // Once "me" lists the business, the profile page opens it by its own address.
    // After an error too: a request that timed out here may still have added it.
    onSettled: () => client.invalidateQueries({ queryKey: meQueryKey }),
  })

  if (!me) return <MeStatus />
  // Added, but the account did not reload: never offer the form again, a second click would add a second business.
  if (create.isSuccess) {
    return (
      <AuthPage title="Business added" intro={<p>We could not open it yet.</p>}>
        <Button type="button" size="lg" className="w-full" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? 'Opening…' : 'Open my business'}</Button>
      </AuthPage>
    )
  }

  return (
    <AuthPage title="Add your business" intro={<p>This account has no business yet.</p>}>
      <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); if (!create.isPending) create.mutate() }}>
        <FormAlert error={create.isError ? withFieldMessage(create.error) : null} />
        <FormField
          id="business_name" label="Business name" autoComplete="organization" required minLength={2} maxLength={150}
          hint="The name customers will see. You can change it later." value={name} onChange={(event) => setName(event.target.value)}
        />
        <SubmitButton pending={create.isPending} label="Add business" pendingLabel="Adding your business…" />
      </form>
    </AuthPage>
  )
}
