import { Link, router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon } from 'dafyn'
import { useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { ContentEditor } from '@/components/admin/content/content-editor'
import { ContentFinished } from '@/components/admin/content/content-finished'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonForm } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { CONTENT_STATUS_LABEL, contentKey, contentPostUrl, contentStep, duplicateContent, getContent, getContentOptions, type ContentDetail, type ContentStep } from '@/lib/admin/content-api'
import { formatDateTime } from '@/lib/admin/format'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { toast } from '@/lib/toast'

const DONE: Partial<Record<ContentStep, string>> = {
  approve: 'Approved. The pictures are ready to download.', return: 'Sent back to draft.', reopen: 'The post is a draft again.', archive: 'The post is archived.', restore: 'The post is back in the library.',
}
const HISTORY: Record<string, string> = { submitted: 'sent it for review', returned: 'sent it back', approved: 'approved it', reopened: 'opened it again' }

/** One social media post: edited until it is approved, then downloaded and recorded as published. */
export function AdminContentPostPage({ id }: { id: string }) {
  const client = useQueryClient()
  const key = [...contentKey, 'post', id]
  const post = useQuery({ queryKey: key, queryFn: () => getContent(id), refetchOnWindowFocus: false })
  const options = useQuery({ queryKey: [...contentKey, 'options'], queryFn: getContentOptions })
  const [asking, setAsking] = useState<'approve' | 'archive' | 'return' | 'reopen' | null>(null)
  usePageTitle(post.data?.title ?? 'Post')
  const saved = (next: ContentDetail) => {
    client.setQueryData(key, next)
    for (const part of ['posts', 'overview']) void client.invalidateQueries({ queryKey: [...contentKey, part] })
  }
  const step = useMutation({
    mutationFn: ({ name, note }: { name: ContentStep; note?: string }) => contentStep(id, name, { version: post.data!.version, note }),
    onSuccess: (next, { name }) => { setAsking(null); saved(next); toast(DONE[name] ?? 'Saved.') },
    onError: (_, { name }) => { if (name === 'approve' || name === 'archive') setAsking(null) },
  })
  const copy = useMutation({
    mutationFn: () => duplicateContent(id),
    onSuccess: (next) => { client.setQueryData([...contentKey, 'post', next.id], next); toast('A copy is saved as a draft.'); router.visit(contentPostUrl(next.id)) },
  })

  const data = post.data
  const failed = post.isError ? post : options.isError ? options : null
  const inReview = data?.status === 'in_review'
  const reasonFor = asking === 'return' || asking === 'reopen' ? asking : null
  return (
    <AdminPage
      title={data?.title ?? 'Post'}
      intro={data && `${data.type_label}. Made ${formatDateTime(data.created_at)} by ${data.author ?? 'an admin'}.`}
      actions={data && (
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={data.status} label={CONTENT_STATUS_LABEL[data.status]} />
          {inReview && <Button size="lg" variant="outline" disabled={step.isPending} onClick={() => setAsking('return')}>Send back</Button>}
          {inReview && <Button size="lg" disabled={step.isPending || data.problems.length > 0} onClick={() => setAsking('approve')}>{step.isPending ? 'Working…' : 'Approve'}</Button>}
          {(data.status === 'approved' || data.status === 'scheduled') && <Button size="lg" variant="outline" disabled={step.isPending} onClick={() => setAsking('reopen')}>Open for changes</Button>}
          <Button size="lg" variant="outline" disabled={copy.isPending} onClick={() => copy.mutate()}>Duplicate</Button>
          {data.status === 'archived'
            ? <Button size="lg" disabled={step.isPending} onClick={() => step.mutate({ name: 'restore' })}>Restore</Button>
            : <Button size="lg" variant="outline" disabled={step.isPending} onClick={() => setAsking('archive')}>Archive</Button>}
        </div>
      )}
    >
      <Link href="/admin/content/library" className="inline-flex min-h-11 items-center gap-2 justify-self-start text-sm text-brand-strong underline"><ArrowLeftIcon aria-hidden="true" className="size-4" /> Library</Link>
      {failed && <FormAlert error={toApiError(failed.error)} onRetry={() => void failed.refetch()} />}
      {copy.isError && <FormAlert error={toApiError(copy.error)} />}
      {step.isError && !reasonFor && <FormAlert error={withFieldMessage(step.error)} />}
      {!failed && (post.isPending || options.isPending) && <SkeletonForm label="Loading the post…" />}
      {data && data.problems.length > 0 && (
        <div role="alert" className="rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm">
          <p className="font-medium">{data.status === 'published' ? 'Think about taking this post off Facebook.' : 'This post cannot be used as it is.'}</p>
          <ul className="mt-1 list-disc pl-5">{data.problems.map((text) => <li key={text}>{text}</li>)}</ul>
        </div>
      )}
      {data && options.data && (data.editable
        ? <ContentEditor key={data.id} post={data} options={options.data} onSaved={saved} />
        : data.status === 'archived'
          ? <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">This post is archived. Restore it to edit or download it.</p>
          : <ContentFinished key={`${data.id}-${data.approved_at}`} post={data} options={options.data} onSaved={saved} />)}
      {data && data.history.length > 0 && (
        <section aria-labelledby="history-heading" className="text-sm">
          <h2 id="history-heading" className="mb-2 text-base font-semibold">Review history</h2>
          <ul className="grid gap-2">
            {data.history.map((item) => <li key={item.id}>{item.by ?? 'An admin'} {HISTORY[item.action] ?? item.action}, {formatDateTime(item.at)}{item.note && <span className="block break-words text-muted-foreground">“{item.note}”</span>}</li>)}
          </ul>
        </section>
      )}

      <ConfirmDialog open={asking === 'approve'} isSafe title="Approve this post?" description="The pictures, caption and data are fixed as they are now, and every size can be downloaded. Check names and figures first." confirmLabel="Approve"
        onConfirm={() => { setAsking(null); step.mutate({ name: 'approve' }) }} onClose={() => setAsking(null)} />
      <ConfirmDialog open={asking === 'archive'} title="Archive this post?" description="It leaves the library but is kept, with its data and history. You can restore it. A post on Facebook is not removed." confirmLabel="Archive"
        onConfirm={() => { setAsking(null); step.mutate({ name: 'archive' }) }} onClose={() => setAsking(null)} />
      <ReasonDialog
        open={reasonFor !== null} title={reasonFor === 'return' ? 'Send this post back?' : 'Open this post for changes?'}
        description={reasonFor === 'return' ? 'It becomes a draft again. The note stays in its history.' : 'It becomes a draft and needs a new approval. The approved pictures stay on record.'}
        label="Note" maxLength={500} confirmLabel={reasonFor === 'return' ? 'Send back' : 'Open for changes'} pending={step.isPending} error={step.isError ? withFieldMessage(step.error) : null}
        onConfirm={(note) => step.mutate({ name: reasonFor!, note })} onClose={() => { step.reset(); setAsking(null) }}
      />
    </AdminPage>
  )
}

export default AdminContentPostPage
