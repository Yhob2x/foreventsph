import { useLayoutEffect, useRef, useState } from 'react'
import { DownloadIcon, LockIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/admin/format'
import type { ApiError } from '@/lib/api'
import { fileSize } from '@/lib/format/file-size'
import type { SupportMessage } from '@/lib/help'
import { cn } from '@/lib/utils'

/** Admins also get who wrote it, and internal notes. */
type Message = SupportMessage & { is_internal_note?: boolean; sender?: string | null }
type Props = {
  messages: Message[]
  side: SupportMessage['from']
  /** The customer, supplier or visitor: "You" on their own screen. */
  person: { name: string; role?: string }
  /** Where a file is downloaded; without it files are not shown. */
  fileUrl?: (file: string) => string
  /** When there are older messages than the first one here. */
  earlier?: { load: () => void; pending: boolean; error: ApiError | null }
}

/** A conversation (WP-9.15, WP-9.18), the same for the person and the admin: own messages right, the other side left, internal notes marked. */
export function MessageList({ messages, side, person, fileUrl, earlier }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const before = useRef<{ first?: string; last?: string; height: number }>({ height: 0 })
  const first = messages[0]?.id
  const last = messages.at(-1)?.id
  // The newest message is in view; loading older ones keeps the place where the person was reading.
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    if (last !== before.current.last) element.scrollTop = element.scrollHeight
    else if (first !== before.current.first) element.scrollTop += element.scrollHeight - before.current.height
    before.current = { first, last, height: element.scrollHeight }
  }, [first, last])
  const describe = (message: Message): { name: string; role?: string } => message.from === 'person' ? person
    : { name: side === 'admin' ? message.sender ?? 'foreventsPh' : 'foreventsPh', role: side === 'admin' ? 'Admin' : 'Support team' }
  const other = side === 'admin' ? person.name : 'foreventsPh'
  const latest = messages.filter((message) => message.from !== side).at(-1)
  const [opened] = useState(latest?.id)

  return (
    <>
      <p role="status" className="sr-only">{latest && latest.id !== opened ? `New message from ${other}` : ''}</p>
      {messages.length > 0 && (
        <div ref={box} role="region" aria-label={`Conversation with ${other}`} tabIndex={0} className="grid max-h-[60dvh] gap-3 overflow-y-auto overscroll-contain rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {earlier && (
            <div className="grid justify-items-center gap-2 pt-1">
              <Button type="button" variant="outline" className="h-11" disabled={earlier.pending} onClick={earlier.load}>{earlier.pending ? 'Loading…' : 'Show earlier messages'}</Button>
              <FormAlert error={earlier.error} />
            </div>
          )}
          <ol aria-label={`Messages with ${other}`} className="grid gap-3">
            {messages.map((message) => {
              const { name, role } = describe(message)
              return (
                <li key={message.id} className={cn('max-w-[85%] min-w-0 rounded-lg px-4 py-2 text-sm', message.from === side ? 'justify-self-end bg-brand-subtle' : 'justify-self-start bg-muted', message.is_internal_note && 'border border-dashed border-warning bg-warning/5')}>
                  {message.is_internal_note && <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-warning"><LockIcon aria-hidden="true" className="size-3.5" />Internal note, only admins see this</p>}
                  <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">{name}</span>{role && ` · ${role}`}{message.created_at && ` · ${formatDateTime(message.created_at)}`}</p>
                  <p className="mt-1 leading-6 break-words whitespace-pre-wrap">{message.body}</p>
                  {fileUrl && message.attachments.length > 0 && (
                    <ul className="mt-2 grid gap-1">
                      {message.attachments.map((file) => (
                        <li key={file.id}>
                          <a href={fileUrl(file.id)} download={file.file_name} aria-label={`Download ${file.file_name}`} className="flex min-h-11 items-center gap-2 rounded-md border border-border bg-background px-3 font-medium hover:border-foreground/40">
                            <DownloadIcon aria-hidden="true" className="size-4 shrink-0" /><span className="min-w-0 break-all">{file.file_name}</span><span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">{fileSize(file.size_bytes)}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </>
  )
}
