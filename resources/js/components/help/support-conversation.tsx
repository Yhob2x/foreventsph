import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { formatDateTime } from '@/lib/admin/format'
import type { ApiError } from '@/lib/api'
import type { SupportMessage } from '@/lib/help'
import { MESSAGE_MAX_LENGTH } from '@/lib/inquiry-messages'
import { cn } from '@/lib/utils'

type Props = {
  messages: SupportMessage[]
  side: SupportMessage['from']
  otherName: string
  label: string
  /** Fields between the messages and the box, inside the form. */
  children?: ReactNode
  /** Beside the send button. */
  actions?: ReactNode
  pending: boolean
  error: ApiError | null
  /** Rejects when it was not sent; the text then stays in the box. */
  onSend: (body: string) => Promise<unknown>
}

/** The messages of a help chat and the box to write in (WP-9.15), the same for the person and the admin. */
export function SupportConversation({ messages, side, otherName, label, children, actions, pending, error, onSend }: Props) {
  const [body, setBody] = useState('')
  const hintId = useId()
  useLeaveWarning(body.trim() !== '')
  const latest = messages.filter((message) => message.from !== side).at(-1)
  const [first] = useState(latest?.id)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const sent = body.trim()
    // What was added while it was being sent stays.
    if (sent && !pending) void onSend(sent).then(() => setBody((now) => (now.trimStart().startsWith(sent) ? now.trimStart().slice(sent.length).trimStart() : now)), () => {})
  }

  return (
    <div className="grid gap-4">
      <p role="status" className="sr-only">{latest && latest.id !== first ? `New message from ${otherName}` : ''}</p>
      {messages.length > 0 && (
        <ol aria-label={`Messages with ${otherName}`} className="grid gap-3">
          {messages.map((message) => {
            const mine = message.from === side
            return (
              <li key={message.id} className={cn('max-w-[85%] min-w-0 rounded-lg px-4 py-2 text-sm', mine ? 'justify-self-end bg-brand-subtle' : 'justify-self-start bg-muted')}>
                <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">{mine ? (side === 'admin' ? 'foreventsPh' : 'You') : otherName}</span>{message.created_at && ` · ${formatDateTime(message.created_at)}`}</p>
                <p className="mt-1 leading-6 break-words whitespace-pre-wrap">{message.body}</p>
              </li>
            )
          })}
        </ol>
      )}
      <form onSubmit={submit} className="grid gap-3">
        {children}
        <label className="block text-sm font-medium">
          {label}
          <textarea value={body} onChange={(event) => setBody(event.target.value)} required maxLength={MESSAGE_MAX_LENGTH} rows={3} aria-describedby={hintId}
            className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p id={hintId} className="text-xs text-muted-foreground">Text only. {body.length} of {MESSAGE_MAX_LENGTH} characters.</p>
          <div className="flex flex-wrap gap-2">
            {actions}
            <Button type="submit" className="h-11 px-6" disabled={!body.trim() || pending}>{pending ? 'Sending…' : 'Send message'}</Button>
          </div>
        </div>
        {error && <FormAlert error={error} />}
      </form>
    </div>
  )
}
