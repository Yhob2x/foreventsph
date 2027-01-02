import { Optional } from '@/components/ui/label-text'
import { Link, router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon } from 'dafyn'
import { useRef, useState, type FormEvent } from 'react'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { MeStatus } from '@/components/auth/me-status'
import { FilePicker } from '@/components/help/file-picker'
import { fieldErrors, useFocusError } from '@/components/planner/event-form'
import { AccountLayout } from '@/components/public/account-layout'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { leaveFreely, useLeaveWarning } from '@/hooks/use-leave-warning'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError, toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { MESSAGE_MAX_LENGTH } from '@/lib/inquiry-messages'
import { myTicketsKey, openTicket, SUPPORT_CATEGORIES, type SupportCategory } from '@/lib/support'
import { toast } from '@/lib/toast'

const FIELDS = ['category', 'subject', 'body']

/** What is missing, in the words of the server, so nothing is sent for it. */
function check(input: { category: string; subject: string; body: string }) {
  const details: Record<string, string[]> = {}
  if (!input.category) details.category = ['Choose what this is about.']
  if (input.subject.length < 3) details.subject = ['Write a short subject of at least 3 characters.']
  if (!input.body) details.body = ['Tell us what happened or what you need.']
  return Object.keys(details).length > 0 ? new ApiError({ message: 'Please check the form.', status: 422, code: 'VALIDATION_ERROR', details }) : null
}

/** The other topics are about running a business page. */
const CUSTOMER_TOPICS = ['account', 'technical', 'problem', 'other']

/** A new support ticket (WP-9.18). */
export function AccountSupportNewPage() {
  usePageTitle('New support ticket')
  const { data: me, isPending } = useMe()
  const client = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const [input, setInput] = useState({ category: '', subject: '', body: '' })
  const [files, setFiles] = useState<File[]>([])
  const set = (change: Partial<typeof input>) => setInput((now) => ({ ...now, ...change }))
  const send = useMutation({
    mutationFn: async () => {
      const ready = { category: input.category, subject: input.subject.trim(), body: input.body.trim() }
      const missing = check(ready)
      if (missing) throw missing
      return openTicket(ready, files)
    },
    onSuccess: (ticket) => {
      leaveFreely()
      void client.invalidateQueries({ queryKey: myTicketsKey })
      toast(`Ticket ${ticket.number} sent.`)
      router.visit(`/account/support/${ticket.id}`, { replace: true })
    },
  })
  const busy = send.isPending || send.isSuccess
  useLeaveWarning(!busy && (input.subject.trim() !== '' || input.body.trim() !== '' || files.length > 0))
  useFocusError(form, send.error)
  if (!me && !isPending) return <MeStatus />
  const error = send.isError ? toApiError(send.error) : null
  const errors = fieldErrors(error)
  const hasBusiness = (me?.suppliers.length ?? 0) > 0
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!busy) send.mutate()
  }

  return (
    <AccountLayout current="/account/support">
      <Link href="/account/support" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline"><ArrowLeftIcon aria-hidden="true" className="size-4" />All tickets</Link>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">New support ticket</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">Tell us once, with details. A person reads it and answers in your account.</p>
      <form ref={form} onSubmit={submit} noValidate aria-busy={busy} className="mt-8 grid max-w-2xl gap-6">
        <div className="grid gap-2">
          <Label htmlFor="category">What is this about?</Label>
          <select id="category" value={input.category} disabled={busy} onChange={(event) => set({ category: event.target.value })} aria-required="true" aria-invalid={errors.category ? true : undefined}
            aria-describedby={errors.category ? 'category-error' : input.category ? 'category-hint' : undefined} className={controlClass}>
            <option value="">Choose a topic</option>
            {Object.entries(SUPPORT_CATEGORIES).filter(([value]) => hasBusiness || CUSTOMER_TOPICS.includes(value)).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {input.category && <p id="category-hint" className="text-sm text-muted-foreground">{SUPPORT_CATEGORIES[input.category as SupportCategory].hint}</p>}
          {errors.category && <p id="category-error" className="field-error">{errors.category}</p>}
        </div>
        <FormField id="subject" label="Subject" hint="A few words, for example: My photos do not upload." maxLength={150} disabled={busy} aria-required="true" value={input.subject} onChange={(event) => set({ subject: event.target.value })} error={errors.subject} />
        <div className="grid gap-2">
          <Label htmlFor="body">Description</Label>
          <textarea id="body" rows={7} maxLength={MESSAGE_MAX_LENGTH} disabled={busy} aria-required="true" value={input.body} onChange={(event) => set({ body: event.target.value })}
            aria-invalid={errors.body ? true : undefined} aria-describedby={`body-hint${errors.body ? ' body-error' : ''}`} className={textareaClass} />
          <p id="body-hint" className="text-sm text-muted-foreground">What did you do, what happened, and what did you expect? {input.body.length} of {MESSAGE_MAX_LENGTH} characters.</p>
          {errors.body && <p id="body-error" className="field-error">{errors.body}</p>}
        </div>
        <div className="grid gap-2">
          <p className="text-sm font-medium">Files <Optional /></p>
          <FilePicker files={files} onChange={setFiles} disabled={busy} />
          <p className="text-sm text-muted-foreground">A screenshot often helps. Do not send IDs, passports or passwords. We never ask for them.</p>
        </div>
        {error && !FIELDS.some((field) => errors[field]) && <FormAlert error={withFieldMessage(error)} />}
        <Button type="submit" className="h-11 w-full px-8 sm:w-fit" disabled={busy}>{busy ? 'Sending…' : 'Send ticket'}</Button>
      </form>
    </AccountLayout>
  )
}

export default AccountSupportNewPage
