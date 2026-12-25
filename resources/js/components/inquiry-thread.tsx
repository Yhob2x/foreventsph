import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { ReportDialog } from '@/components/public/report-dialog'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { formatDateTime } from '@/lib/admin/format'
import { toApiError } from '@/lib/api'
import { listInquiryMessages, MESSAGE_MAX_LENGTH, sendInquiryMessage, threadKey, threadListKeys, type InquiryMessage, type ThreadRef } from '@/lib/inquiry-messages'
import type { ThreadSummary } from '@/lib/inquiry-thread-summary'
import { cn } from '@/lib/utils'

const formatWhen = (value: string | null) => value ? formatDateTime(value) : ''

type Props = { thread: ThreadRef; summary: NonNullable<ThreadSummary>; /** Who is on the other side. */ otherName: string; defaultOpen?: boolean; /** The button while nobody wrote yet. */ startLabel?: string; /** Shown above the box to write in. */ note?: string; /** What the reader wrote in the inquiry itself, before any message. */ opening?: { body: string; created_at: string | null }; /** Shown above the box to write in. `insert` adds text to the message; false when it does not fit, and then nothing changes. */ tools?: (insert: (text: string) => boolean) => ReactNode }

/** Messages inside one inquiry (WP-2.6) or about one offer (WP-8.3), the same for the customer and the supplier. Loads only when opened. */
export function InquiryThread({ thread, summary, otherName, defaultOpen = false, startLabel = 'Messages', note, opening, tools }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  // Once opened it stays in the page while hidden, so a message being written is kept.
  const [opened, setOpened] = useState(defaultOpen)
  const id = useId()
  const client = useQueryClient()
  const toggle = () => {
    // It stayed in the page while hidden, so new messages are asked for when it is shown again.
    if (!open && opened) void client.invalidateQueries({ queryKey: threadKey(thread) })
    setOpen(!open)
    setOpened(true)
  }

  return (
    <div className="mt-4">
      <Button type="button" variant="outline" className="h-11 px-4" aria-expanded={open} aria-controls={id} onClick={toggle}>
        {open ? 'Hide messages' : summary.total > 0 ? `Messages (${summary.total})` : startLabel}
        {!open && summary.unread > 0 && <span className="ml-2 rounded-full bg-brand-subtle px-2 text-xs font-semibold text-brand-strong">{summary.unread} new</span>}
      </Button>
      <div id={id} hidden={!open}>{opened && <OpenThread thread={thread} shown={open} unread={summary.unread} otherName={otherName} note={note} opening={opening} tools={tools} />}</div>
    </div>
  )
}

/** Says aloud that an answer came in while the thread is open; `latest` is the newest message from the other side. */
function NewMessageNotice({ latest, otherName }: { latest?: InquiryMessage; otherName: string }) {
  const [first] = useState(latest?.id)
  return <p role="status" className="sr-only">{latest && latest.id !== first ? `New message from ${otherName}, ${formatWhen(latest.created_at)}` : ''}</p>
}

function OpenThread({ thread, shown, unread, otherName, note, opening, tools }: { tools?: Props['tools']; note?: string; opening?: Props['opening']; thread: ThreadRef; /** False while hidden. */ shown: boolean; unread: number; otherName: string }) {
  const client = useQueryClient()
  const hintId = useId()
  const [body, setBody] = useState('')
  const boxId = useId()
  useLeaveWarning(body.trim() !== '')
  const [reporting, setReporting] = useState<InquiryMessage | null>(null)
  const refreshLists = () => Promise.all(threadListKeys(thread).map((queryKey) => client.invalidateQueries({ queryKey })))
  const query = useInfiniteQuery({
    queryKey: threadKey(thread),
    queryFn: async ({ pageParam }) => {
      const page = await listInquiryMessages(thread, pageParam)
      // Loading marked them read, so the list's "new" count is out of date.
      if (unread > 0) void refreshLists()
      return page
    },
    initialPageParam: 1,
    // An answer shows without closing and opening the thread. A page in the background does not ask.
    refetchInterval: shown ? 30_000 : false,
    getNextPageParam: ({ meta }) => (meta.current_page < meta.last_page ? meta.current_page + 1 : undefined),
  })
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: threadKey(thread) }),
    refreshLists(),
  ])
  const send = useMutation({
    mutationFn: (sent: string) => sendInquiryMessage(thread, sent),
    onSuccess: (_, sent) => {
      // What was added while it was being sent stays.
      setBody((now) => (now.trimStart().startsWith(sent) ? now.trimStart().slice(sent.length).trimStart() : now))
      return refresh()
    },
    // The inquiry may be closed by now, or a send that timed out here may still have arrived: show the thread as it is.
    onError: () => void refresh(),
  })
  const insert = (text: string) => {
    const next = body.trim() ? `${body.trimEnd()}\n${text}` : text
    if (next.length > MESSAGE_MAX_LENGTH) return false
    setBody(next)
    // Later: the dialog it was chosen in still holds the focus.
    setTimeout(() => document.getElementById(boxId)?.focus(), 0)
    return true
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (body.trim() && !send.isPending) send.mutate(body.trim())
  }

  if (query.isPending) return <div className="mt-4"><SkeletonPanel label="Loading messages…" lines={3} /></div>
  if (!query.data) return <div className="mt-4"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>

  // The API is newest first; a conversation reads oldest first. A message sent meanwhile can repeat across pages.
  const messages = [...new Map(query.data.pages.flatMap((page) => page.data).map((message) => [message.id, message])).values()].reverse()

  return (
    <section aria-label={`Messages with ${otherName}`} className="mt-4 rounded-lg border border-border p-4">
      <NewMessageNotice latest={messages.filter((message) => message.from !== thread.side).at(-1)} otherName={otherName} />
      {query.hasNextPage && (
        <Button type="button" variant="ghost" className="mb-3 h-11 px-4" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? 'Loading…' : 'Show earlier messages'}
        </Button>
      )}
      {query.isFetchNextPageError && <div className="mb-3"><FormAlert error={toApiError(query.error)} onRetry={() => void query.fetchNextPage()} /></div>}
      {messages.length === 0 && !opening ? <p className="text-sm text-muted-foreground">No messages yet.</p> : (
        <ol className="grid gap-3">
          {opening && !query.hasNextPage && (
            <li className="max-w-[85%] min-w-0 justify-self-end rounded-lg bg-brand-subtle px-4 py-2 text-sm">
              <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">You</span> · {formatWhen(opening.created_at)} · Your inquiry</p>
              <p className="mt-1 leading-6 break-words whitespace-pre-wrap">{opening.body}</p>
            </li>
          )}
          {messages.map((message) => {
            const mine = message.from === thread.side
            return (
              <li key={message.id} className={cn('max-w-[85%] min-w-0 rounded-lg px-4 py-2 text-sm', mine ? 'justify-self-end bg-brand-subtle' : 'justify-self-start bg-muted')}>
                <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">{mine ? 'You' : otherName}</span> · {formatWhen(message.created_at)}</p>
                {message.removed
                  ? <p className="mt-1 text-muted-foreground italic">Message removed by foreventsPh</p>
                  : <p className="mt-1 leading-6 break-words whitespace-pre-wrap">{message.body}</p>}
                {!mine && !message.removed && (
                  <button type="button" onClick={() => setReporting(message)} className="inline-flex min-h-11 items-center text-xs text-muted-foreground underline hover:text-foreground">Report message</button>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {/* Outside the form: a form in one of these dialogs must not send the message. Only hidden when the inquiry
          closes, so a reply being written in the open dialog is kept. */}
      {tools && <div hidden={!query.data.pages[0].meta.can_send} className="mt-4 flex flex-wrap gap-2">{tools(insert)}</div>}
      {query.data.pages[0].meta.can_send ? (
        <form onSubmit={submit} className="mt-4 grid gap-2">
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
          <label className="block text-sm font-medium">
            Write a message
            <textarea id={boxId} value={body} onChange={(event) => setBody(event.target.value)} maxLength={MESSAGE_MAX_LENGTH} rows={3} aria-describedby={hintId}
              className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm" />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id={hintId} className="text-xs text-muted-foreground">Text only. {body.length} of {MESSAGE_MAX_LENGTH} characters.</p>
            <Button type="submit" className="h-11 px-6" disabled={!body.trim() || send.isPending}>{send.isPending ? 'Sending…' : 'Send message'}</Button>
          </div>
        </form>
      ) : <p className="mt-4 text-sm text-muted-foreground">This {'inquiry' in thread ? 'inquiry' : 'offer'} no longer takes messages.</p>}
      {send.isError && <div className="mt-3"><FormAlert error={toApiError(send.error)} /></div>}
      {reporting && <ReportDialog target={{ type: 'inquiry_message', id: reporting.id }} subject="this message" onClose={() => setReporting(null)} />}
    </section>
  )
}
