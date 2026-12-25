import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, router } from '@inertiajs/react'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { MeStatus } from '@/components/auth/me-status'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError, toApiError } from '@/lib/api'
import { deleteAccount, exportAccount, meQueryKey, updateAccount, type Me } from '@/lib/auth/api'
import { switchUser } from '@/lib/auth/session'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { accountSchema, type AccountValues } from '@/lib/auth/schemas'

/** Account settings for any signed-in user (REQ-M15-02): profile, export my data, delete account. */
export function AccountPage() {
  usePageTitle('Account settings')
  const { data: me } = useMe()

  if (!me) return <MeStatus title="Account settings" />

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-10 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Account settings</h1>
      <p className="mt-2 text-muted-foreground">Signed in with Google as {me.email}. Signing out also signs you out on your other devices.</p>
      {/* The key: another tab can sign in someone else, and this form must not keep the first person's details. */}
      <ProfileForm key={me.id} me={me} />
      <div className="mt-10 grid gap-3 border-t border-border pt-8">
        <h2 className="text-xl font-semibold">Your topics</h2>
        <p className="text-muted-foreground">
          {me.interests.length > 0 ? `You follow ${me.interests.length} topic${me.interests.length === 1 ? '' : 's'}. They shape your For you feed.` : 'Pick topics to get a For you feed on Home.'}
        </p>
        <div>
          <Button asChild variant="outline" className="h-11 px-6"><Link href="/topics">Edit topics</Link></Button>
        </div>
      </div>
      <div className="mt-10 grid gap-3 border-t border-border pt-8">
        <h2 className="text-xl font-semibold">Saved suppliers</h2>
        <p className="text-muted-foreground">Suppliers you saved while browsing. Only you can see them.</p>
        <div>
          <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/saved">View saved</Link></Button>
        </div>
      </div>
      <div className="mt-10 grid gap-3 border-t border-border pt-8">
        <h2 className="text-xl font-semibold">Your inquiries</h2>
        <p className="text-muted-foreground">Inquiries you sent to suppliers while signed in. Only you can see them.</p>
        <div>
          <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/inquiries">View inquiries</Link></Button>
        </div>
      </div>
      <div className="mt-10 grid gap-3 border-t border-border pt-8">
        <h2 className="text-xl font-semibold">My plans</h2>
        <p className="text-muted-foreground">Your event plans, and plans other people invited you to.</p>
        <div>
          <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/plans">View plans</Link></Button>
        </div>
      </div>
      {me.roles.includes('customer') && (
        <div className="mt-10 grid gap-3 border-t border-border pt-8">
          <h2 className="text-xl font-semibold">Event requests</h2>
          <p className="text-muted-foreground">Ask for several services for one event. Matching suppliers see your event details, never your contact details.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/event-requests">View requests</Link></Button>
            <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/event-requests/new">Plan an event</Link></Button>
          </div>
        </div>
      )}
      <ExportData />
      <DeleteAccount me={me} />
    </section>
  )
}

function ProfileForm({ me }: { me: Me }) {
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm<AccountValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: { name: me.name, mobile_number: me.mobile_number ?? '' },
  })

  const save = useMutation({
    mutationFn: (values: AccountValues) => updateAccount({ name: values.name, mobile_number: values.mobile_number || null }),
    onSuccess: (updated) => {
      queryClient.setQueryData<Me | null>(meQueryKey, (old) => old && updated) // signed out meanwhile: stays signed out
      reset({ name: updated.name, mobile_number: updated.mobile_number ?? '' })
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, ['name', 'mobile_number'])),
  })

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => {
        setFormError(null)
        save.mutate(values)
      })}
      className="mt-10 grid gap-5 border-t border-border pt-8"
    >
      <h2 className="text-xl font-semibold">Profile</h2>
      <FormAlert error={formError} />
      <FormField id="name" label="Name" autoComplete="name" error={errors.name?.message} {...register('name')} />
      <FormField
        id="mobile_number"
        label="Mobile number (optional)"
        type="tel"
        autoComplete="tel"
        hint="Kept private in your account. Suppliers see it only if you send it with an inquiry or share your contact."
        error={errors.mobile_number?.message}
        {...register('mobile_number')}
      />
      <div className="flex items-center gap-4">
        <Button type="submit" className="h-11 px-6" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save changes'}
        </Button>
        {save.isSuccess && !isDirty && (
          <p role="status" className="text-sm text-muted-foreground">
            Saved.
          </p>
        )}
      </div>
    </form>
  )
}

function ExportData() {
  const download = useMutation({
    mutationFn: exportAccount,
    onSuccess: (data) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'foreventsph-my-data.json'
      link.click()
      URL.revokeObjectURL(url)
    },
  })

  return (
    <div className="mt-10 grid gap-3 border-t border-border pt-8">
      <h2 className="text-xl font-semibold">Your data</h2>
      <p className="text-muted-foreground">Download a copy of the information your foreventsPh account holds.</p>
      <FormAlert error={download.error ? toApiError(download.error) : null} />
      <div>
        <Button type="button" variant="outline" className="h-11 px-6" disabled={download.isPending} onClick={() => download.mutate()}>
          {download.isPending ? 'Preparing…' : 'Download my data'}
        </Button>
      </div>
    </div>
  )
}

function DeleteAccount({ me }: { me: Me }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: deleteAccount,
    onSuccess: async () => {
      await switchUser(queryClient, null)
      router.visit('/', { replace: true })
    },
  })
  const managesBusiness = me.suppliers.length > 0

  return (
    <div className="mt-10 grid gap-3 border-t border-border pt-8">
      <h2 className="text-xl font-semibold">Delete account</h2>
      {managesBusiness ? (
        <p className="text-muted-foreground">
          This account manages a supplier business. Delete the business first: on your business profile, open Edit profile info and use Delete business at the end. Only the owner can delete a business.
        </p>
      ) : (
        <>
          <p className="text-muted-foreground">
            You are signed out and cannot sign in again. Your account details and your event plans are erased after 30 days, also for the people you share a plan with. Suppliers keep inquiries and messages you already sent them until 12 months after the event.
          </p>
          <div>
            <Button type="button" variant="destructive" className="h-11 px-6" onClick={() => setOpen(true)}>
              Delete my account
            </Button>
          </div>
        </>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This cannot be undone. Inquiries you already sent stay with the suppliers who received them until 12 months after the event.
            </DialogDescription>
          </DialogHeader>
          <FormAlert error={remove.error ? toApiError(remove.error) : null} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? 'Deleting…' : 'Delete account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default AccountPage
