import { router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { meQueryKey } from '@/lib/auth/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { deleteBusiness, type Business } from '@/lib/supplier/api'

/** Danger zone under Manage business in "Edit profile info": owner only, confirmed by typing the business name (BusinessController::destroy). */
export function DeleteBusinessSection({ business }: { business: Business }) {
  const client = useQueryClient()
  const [name, setName] = useState('')
  const remove = useMutation({
    mutationFn: () => deleteBusiness(business.id, name),
    onSuccess: async () => {
      // The account's business list comes from "me"; reload it so the deleted business is gone everywhere.
      await client.invalidateQueries({ queryKey: meQueryKey })
      router.visit('/supplier/profile', { replace: true })
    },
  })
  if (business.role !== 'owner') return null

  return (
    <SectionCard
      id="delete-business"
      title="Delete business"
      description="Your profile, services, packages and photos leave foreventsPh at once, and saved links to your photos stop working. Contact details, texts, services, packages and photo files are erased after 30 days, and verification documents after 90 days. Payment records and the business name stay. You cannot undo this."
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          remove.mutate()
        }}
      >
        <FormField
          id="delete-business-name"
          label={`Type ${business.name} to confirm`}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <FormAlert error={remove.error ? withFieldMessage(remove.error) : null} />
        <div>
          <Button type="submit" variant="destructive" className="h-11 px-6" disabled={name.trim() !== business.name || remove.isPending}>
            {remove.isPending ? 'Deleting…' : 'Delete business'}
          </Button>
        </div>
      </form>
    </SectionCard>
  )
}
