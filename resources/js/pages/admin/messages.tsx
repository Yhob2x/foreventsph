import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { Notice } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError, type ApiError } from '@/lib/api'
import { countRecipients, searchSuppliers, sendSupplierMessage, type MessageAudience } from '@/lib/admin/messages-api'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

const AUDIENCES: { value: MessageAudience; label: string }[] = [
  { value: 'all', label: 'All suppliers' },
  { value: 'verification_pending', label: 'Verification pending' },
  { value: 'verified', label: 'Verified' },
  { value: 'draft', label: 'Profile not submitted' },
  { value: 'supplier', label: 'One supplier' },
]

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Email a notice to one supplier or a group (WP-2.7a). Service notices only, never promotions. */
export function AdminMessagesPage() {
  usePageTitle('Message suppliers')
  const [audience, setAudience] = useState<MessageAudience>('all')
  const [query, setQuery] = useState('')
  const [supplier, setSupplier] = useState<{ id: string; name: string } | null>(null)
  const [category, setCategory] = useState('')
  const [location, setLocation] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [confirmCount, setConfirmCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [sent, setSent] = useState<number | null>(null)
  useLeaveWarning(!busy && (subject.trim() !== '' || body.trim() !== ''))
  const confirmRef = useRef<HTMLButtonElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)

  // The Send button and the result list disappear on click, so move focus to what replaced them.
  useEffect(() => { if (confirmCount !== null) confirmRef.current?.focus() }, [confirmCount])
  useEffect(() => { if (supplier !== null) changeRef.current?.focus() }, [supplier])

  const matches = useQuery({
    queryKey: ['admin', 'supplier-messages', 'search', query],
    queryFn: () => searchSuppliers(query),
    enabled: audience === 'supplier' && supplier === null && query.trim().length >= 2,
  })

  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })

  const supplierId = audience === 'supplier' ? supplier?.id : undefined
  const target = audience === 'supplier'
    ? { audience, supplier: supplierId, category: undefined, location: undefined }
    : { audience, supplier: undefined, category: category || undefined, location: location || undefined }
  // What still blocks Send, named next to the disabled button.
  const missing = [
    audience === 'supplier' && supplier === null && 'a supplier',
    subject.trim() === '' && 'a subject',
    body.trim() === '' && 'a message',
  ].filter((item): item is string => !!item)
  const ready = missing.length === 0
  const details = (error?.status === 422 && error.details && typeof error.details === 'object' ? error.details : {}) as Record<string, string[] | undefined>
  const fieldError = (name: string) => details[name]?.[0]
  const formError = error && !['audience', 'supplier', 'category', 'location', 'subject', 'body'].some((f) => fieldError(f)) ? error : null

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try { await task() } catch (e) { setError(toApiError(e)); setConfirmCount(null) } finally { setBusy(false) }
  }

  function preview(event: FormEvent) {
    event.preventDefault()
    setSent(null)
    void run(async () => setConfirmCount(await countRecipients(target)))
  }

  function send() {
    void run(async () => {
      const count = await sendSupplierMessage({ ...target, subject, body })
      setSent(count)
      setConfirmCount(null)
      setSubject('')
      setBody('')
    })
  }

  return (
    <AdminPage title="Message suppliers" intro="Email a service notice to supplier accounts. Everyone with access to a matching business gets their own email. Do not use this for promotions.">
      {sent !== null && <Notice>{`Queued ${plural(sent, 'email')}.`}</Notice>}
      <FormAlert error={formError} />
      <form className="grid max-w-2xl gap-6" onSubmit={preview}>
        <fieldset className="grid gap-x-4 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-medium">Send to</legend>
          {AUDIENCES.map((a) => (
            <label key={a.value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="radio" name="audience" className="size-5 accent-primary" value={a.value} checked={audience === a.value}
                onChange={() => { setAudience(a.value); setConfirmCount(null) }} />
              {a.label}
            </label>
          ))}
          {fieldError('audience') && <p className="text-sm text-destructive">{fieldError('audience')}</p>}
        </fieldset>

        {audience !== 'supplier' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              ['category', 'Category', 'All categories', category, setCategory, (categories.data ?? []).map((c) => [c.slug, c.name])],
              ['location', 'Area', 'All areas', location, setLocation, (locations.data ?? []).map((l) => [l.slug, l.parent ? `${l.name}, ${l.parent.name}` : l.name])],
            ] as const).map(([name, label, all, value, set, options]) => (
              <div key={name} className="grid gap-2">
                <Label htmlFor={`message-${name}`}>{label}</Label>
                <select id={`message-${name}`} value={value} className={controlClass}
                  aria-invalid={fieldError(name) ? true : undefined}
                  onChange={(e) => { set(e.target.value); setConfirmCount(null) }}>
                  <option value="">{all}</option>
                  {options.map(([slug, text]) => <option key={slug} value={slug}>{text}</option>)}
                </select>
                {fieldError(name) && <p className="text-sm text-destructive">{fieldError(name)}</p>}
              </div>
            ))}
            <p className="text-sm text-muted-foreground sm:col-span-2">Area means where the supplier serves. A province includes its towns.</p>
          </div>
        )}

        {audience === 'supplier' && (
          <div className="grid gap-2">
            {supplier ? (
              <p className="flex items-center gap-3 text-sm">
                <span className="font-medium">{supplier.name}</span>
                <Button ref={changeRef} type="button" size="sm" className="h-11 md:h-9" variant="outline" onClick={() => { setSupplier(null); setConfirmCount(null) }}>Change</Button>
              </p>
            ) : (
              <>
                <FormField id="supplier-search" label="Find supplier" hint="Type at least 2 letters of the business name." value={query}
                  onChange={(e) => setQuery(e.target.value)} error={fieldError('supplier')} />
                {matches.isError && <FormAlert error={toApiError(matches.error)} onRetry={() => void matches.refetch()} />}
                {matches.data && matches.data.length === 0 && <p role="status" className="text-sm text-muted-foreground">No supplier matches.</p>}
                {matches.data && matches.data.length > 0 && (
                  <ul className="grid gap-1">
                    {matches.data.map((s) => (
                      <li key={s.id}><Button type="button" variant="outline" className="h-11 max-w-full" onClick={() => setSupplier(s)}>{s.name}</Button></li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}

        <FormField id="message-subject" label="Subject" maxLength={150} value={subject}
          onChange={(e) => { setSubject(e.target.value); setConfirmCount(null) }} error={fieldError('subject')} />
        <div className="grid gap-2">
          <Label htmlFor="message-body">Message</Label>
          <textarea id="message-body" rows={8} maxLength={5000} value={body}
            aria-invalid={fieldError('body') ? true : undefined}
            aria-describedby={['message-body-hint', fieldError('body') ? 'message-body-error' : ''].filter(Boolean).join(' ')}
            onChange={(e) => { setBody(e.target.value); setConfirmCount(null) }}
            className={textareaClass} />
          <p id="message-body-hint" className="text-sm text-muted-foreground">Plain text. Leave a blank line between paragraphs.</p>
          {fieldError('body') && <p id="message-body-error" className="text-sm text-destructive">{fieldError('body')}</p>}
        </div>

        {confirmCount === null ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={!ready || busy} aria-describedby={ready ? undefined : 'message-send-hint'}>Send</Button>
            {!ready && <p id="message-send-hint" className="text-sm text-muted-foreground">Add {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} to send.</p>}
          </div>
        ) : (
          <div className="grid gap-3 rounded-lg border border-primary/40 bg-accent p-4">
            <p role="status" className="text-sm font-medium">{confirmCount === 0 ? 'Nobody matches, so there is no one to email.' : `This will email ${confirmCount} ${confirmCount === 1 ? 'person' : 'people'}.`}</p>
            <div className="flex gap-3">
              <Button ref={confirmCount === 0 ? undefined : confirmRef} type="button" size="lg" disabled={busy || confirmCount === 0} onClick={send}>Confirm send</Button>
              <Button ref={confirmCount === 0 ? confirmRef : undefined} type="button" size="lg" variant="outline" disabled={busy} onClick={() => setConfirmCount(null)}>Cancel</Button>
            </div>
          </div>
        )}
      </form>
    </AdminPage>
  )
}

export default AdminMessagesPage
