import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { ComesWithPro } from '@/components/supplier/comes-with-pro'
import { fieldClass } from '@/components/supplier/field-class'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { copyToClipboard } from '@/lib/public/share'
import { createReply, deleteReply, fillName, getReplies, repliesKey, REPLY_BODY_MAX, REPLY_TITLE_MAX, updateReply, type SavedReply } from '@/lib/supplier/replies'
import { confirmDiscard } from '@/lib/unsaved'

type Props = {
  businessId: string
  /** The customer's name where this business may see it. */
  name: string | null
  /** Puts the text in the message box; false when it does not fit. Without it only Copy is offered. */
  onInsert?: (text: string) => boolean
}

/** Answers the business writes once and uses again (WP-4.8). Choosing one never sends it. */
export function SavedReplies(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" className="h-11 px-4" onClick={() => setOpen(true)}>Saved replies</Button>
      {open && <RepliesDialog {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

function RepliesDialog({ businessId, name, onInsert, onClose }: Props & { onClose: () => void }) {
  const client = useQueryClient()
  const query = useQuery({ queryKey: repliesKey(businessId), queryFn: () => getReplies(businessId) })
  const [editing, setEditing] = useState<SavedReply | 'new' | null>(null)
  const [dirty, setDirty] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const inserted = useRef(false)
  const refresh = () => client.invalidateQueries({ queryKey: repliesKey(businessId) })
  const remove = useMutation({ mutationFn: (id: string) => deleteReply(businessId, id), onSuccess: () => { setDeleting(null); setNote('Reply deleted.'); return refresh() } })
  const replies = query.data?.data ?? []
  const canUse = query.data?.meta.can_use ?? false
  const full = replies.length >= (query.data?.meta.max ?? 30)
  const stopEditing = () => { setEditing(null); setDirty(false) }
  const insert = (reply: SavedReply) => {
    if (onInsert!(fillName(reply.body, name))) {
      inserted.current = true
      onClose()
    } else setNote('This reply does not fit. Shorten your message first.')
  }
  const copy = async (reply: SavedReply) => setNote((await copyToClipboard(fillName(reply.body, name))) ? 'Copied.' : 'Copy failed. Select the text and copy it by hand.')

  return (
    <Dialog open onOpenChange={(open) => { if (!open && (!dirty || confirmDiscard())) onClose() }}>
      {/* After choosing a reply the focus goes to the message box, not back to the button. */}
      <DialogContent className="sm:max-w-xl" onCloseAutoFocus={(event) => { if (inserted.current) event.preventDefault() }}>
        <DialogHeader>
          <DialogTitle>Saved replies</DialogTitle>
          <DialogDescription>Write an answer once, then use it in every inquiry. {onInsert ? 'You can still change it before you send it.' : 'Copy one and paste it in Messenger, a text or an email.'}</DialogDescription>
        </DialogHeader>
        {query.isPending ? <SkeletonPanel label="Loading saved replies…" lines={3} />
          : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
            : editing ? <ReplyForm key={editing === 'new' ? 'new' : editing.id} businessId={businessId} reply={editing === 'new' ? null : editing} onDirty={setDirty}
              onCancel={() => { if (!dirty || confirmDiscard()) stopEditing() }} onSaved={() => { stopEditing(); setNote('Reply saved.'); return refresh() }} />
              : (
                <>
                  {!canUse && <ComesWithPro businessId={businessId} text={replies.length ? 'Your plan does not include saved replies now. You can still copy and delete the ones you have. They work again with Pro.' : 'Comes with Pro.'} />}
                  {canUse && replies.length === 0 && <p className="rounded-lg bg-muted px-6 py-8 text-center text-sm text-muted-foreground">No saved replies yet. Start with the question customers ask most, such as your price or your free dates.</p>}
                  {replies.length > 0 && (
                    <ul className="divide-y divide-border border-y border-border">
                      {replies.map((reply) => (
                        <li key={reply.id} className="py-3">
                          <h3 className="font-medium break-words">{reply.title}</h3>
                          <p className="mt-1 line-clamp-4 text-sm break-words whitespace-pre-wrap text-muted-foreground">{fillName(reply.body, name)}</p>
                          {deleting === reply.id ? (
                            <div role="group" aria-label={`Delete ${reply.title}`} className="mt-2 flex flex-wrap items-center gap-2">
                              <span className="text-sm">Delete this reply for everyone in your business?</span>
                              <Button type="button" variant="destructive" className="h-11" disabled={remove.isPending} onClick={() => remove.mutate(reply.id)}>Yes, delete</Button>
                              <Button type="button" variant="outline" className="h-11" autoFocus onClick={() => setDeleting(null)}>Keep it</Button>
                            </div>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {canUse && onInsert && <Button type="button" className="h-11 px-4" aria-label={`Use ${reply.title}`} onClick={() => insert(reply)}>Use</Button>}
                              <Button type="button" variant="outline" className="h-11 px-4" aria-label={`Copy ${reply.title}`} onClick={() => void copy(reply)}>Copy</Button>
                              {canUse && <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit ${reply.title}`} onClick={() => { setNote(''); setEditing(reply) }}>Edit</Button>}
                              <Button type="button" variant="ghost" className="h-11 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${reply.title}`} onClick={() => { setNote(''); remove.reset(); setDeleting(reply.id) }}>Delete</Button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {remove.isError && <FormAlert error={toApiError(remove.error)} />}
                  {canUse && (full
                    ? <p className="text-sm text-muted-foreground">You have {replies.length} saved replies, the most a business can keep. Delete one to add another.</p>
                    : <Button type="button" variant={replies.length ? 'outline' : 'default'} size="lg" className="justify-self-start" onClick={() => { setNote(''); setEditing('new') }}>Add a reply</Button>)}
                </>
              )}
        {/* Always in the page, so screen readers announce the text when it changes. */}
        <p role="status" className="text-sm font-medium empty:hidden">{note}</p>
      </DialogContent>
    </Dialog>
  )
}

function ReplyForm({ businessId, reply, onDirty, onCancel, onSaved }: { businessId: string; reply: SavedReply | null; onDirty: (dirty: boolean) => void; onCancel: () => void; onSaved: () => Promise<unknown> }) {
  const [title, setTitle] = useState(reply?.title ?? '')
  const [body, setBody] = useState(reply?.body ?? '')
  const changed = (nextTitle: string, nextBody: string) => nextTitle !== (reply?.title ?? '') || nextBody !== (reply?.body ?? '')
  useLeaveWarning(changed(title, body))
  const save = useMutation({
    mutationFn: () => (reply ? updateReply(businessId, reply.id, { title: title.trim(), body: body.trim() }) : createReply(businessId, { title: title.trim(), body: body.trim() })),
    onSuccess: onSaved,
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!save.isPending) save.mutate()
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="reply-title">Title</Label>
        <Input id="reply-title" required autoFocus maxLength={REPLY_TITLE_MAX} value={title} aria-describedby="reply-title-hint" onChange={(event) => { setTitle(event.target.value); onDirty(changed(event.target.value, body)) }} />
        <p id="reply-title-hint" className="text-xs text-muted-foreground">Only your business sees it, for example “Price of full coverage”.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="reply-body">Reply</Label>
        <textarea id="reply-body" required rows={7} maxLength={REPLY_BODY_MAX} value={body} aria-describedby="reply-body-hint" className={`py-2 ${fieldClass}`} onChange={(event) => { setBody(event.target.value); onDirty(changed(title, event.target.value)) }} />
        <p id="reply-body-hint" className="text-xs text-muted-foreground">Write {'{name}'} where the customer’s name goes. {body.length} of {REPLY_BODY_MAX} characters.</p>
      </div>
      {save.isError && <FormAlert error={withFieldMessage(save.error)} />}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" size="lg" disabled={save.isPending} onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="lg" disabled={save.isPending || !title.trim() || !body.trim()}>{save.isPending ? 'Saving…' : 'Save reply'}</Button>
      </div>
    </form>
  )
}
