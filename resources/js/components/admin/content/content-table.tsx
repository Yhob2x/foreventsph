import { Link } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CONTENT_STATUS_LABEL, contentKey, contentPostUrl, contentStep, downloadContent, duplicateContent, type ContentPost } from '@/lib/admin/content-api'
import { formatDate, formatDateTime } from '@/lib/admin/format'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { downloadBlob } from '@/lib/supplier/share-card'
import { toast } from '@/lib/toast'

export const CONTENT_COLUMNS = [{ label: 'Post' }, { label: 'Kind' }, { label: 'Status' }, { label: 'Made' }, { label: 'By' }, { label: 'Actions', srOnly: true }]
const FROZEN = ['approved', 'scheduled', 'published']

/** File name of a downloaded picture. */
export const pictureName = (title: string, ratio: string, slide: number | null, format: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'post'}-${ratio}${slide ? `-${slide}` : ''}.${format}`

export function ContentTable({ posts }: { posts: ContentPost[] }) {
  const client = useQueryClient()
  const [archiving, setArchiving] = useState<ContentPost | null>(null)
  const [viewing, setViewing] = useState<ContentPost | null>(null)
  const act = useMutation({
    mutationFn: async ({ post, action }: { post: ContentPost; action: 'copy' | 'archive' | 'restore' | 'download' }) => {
      if (action === 'copy') await duplicateContent(post.id)
      else if (action === 'download') downloadBlob(await downloadContent(post.id, post.ratio, 1, 'png'), pictureName(post.title, post.ratio, null, 'png'))
      else await contentStep(post.id, action, { version: post.version })
    },
    onSuccess: (_, { post, action }) => {
      if (action !== 'download') void client.invalidateQueries({ queryKey: contentKey })
      toast({ copy: `A copy of ${post.title} is saved as a draft.`, archive: `${post.title} is archived.`, restore: `${post.title} is back in the library.`, download: 'Picture downloaded.' }[action])
    },
  })
  return (
    <>
      {act.isError && <FormAlert error={withFieldMessage(act.error)} />}
      <DataTable caption="Posts" columns={CONTENT_COLUMNS}>
        {posts.map((post) => (
          <Row key={post.id}>
            <RowHeader>
              <div className="flex items-center gap-3">
                <button type="button" aria-label={`Preview ${post.title}`} onClick={() => setViewing(post)} className="shrink-0 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <FadeImage key={post.thumbnail_url} src={post.thumbnail_url} alt="" loading="lazy" decoding="async" className="size-20 rounded border border-border bg-muted object-contain" failedClassName="aspect-auto" />
                </button>
                <Link href={contentPostUrl(post.id)} className="min-w-0 break-words underline-offset-4 hover:underline">{post.title}</Link>
              </div>
            </RowHeader>
            <Cell label="Kind"><span className="max-md:text-right">{post.type_label}<span className="block text-muted-foreground">{post.category_label}</span></span></Cell>
            <Cell label="Status">
              <div className="grid gap-1 max-md:justify-items-end">
                <StatusPill status={post.status} label={CONTENT_STATUS_LABEL[post.status]} />
                {post.status === 'scheduled' && <span className="text-muted-foreground">{formatDateTime(post.scheduled_for)}</span>}
                {post.status === 'published' && <span className="text-muted-foreground">{formatDate(post.published_at)}</span>}
              </div>
            </Cell>
            <Cell label="Made"><span className="whitespace-nowrap">{formatDate(post.created_at)}</span></Cell>
            <Cell label="By">{post.author ?? 'Unknown'}</Cell>
            <ActionsCell>
              <Button asChild size="sm" variant="outline" className={rowButtonClass}><Link href={contentPostUrl(post.id)} aria-label={`Open ${post.title}`}>{['generated', 'draft', 'in_review'].includes(post.status) ? 'Edit' : 'Open'}</Link></Button>
              {FROZEN.includes(post.status) && <Button size="sm" variant="outline" className={rowButtonClass} disabled={act.isPending} aria-label={`Download ${post.title}`} onClick={() => act.mutate({ post, action: 'download' })}>Download</Button>}
              <Button size="sm" variant="outline" className={rowButtonClass} disabled={act.isPending} aria-label={`Duplicate ${post.title}`} onClick={() => act.mutate({ post, action: 'copy' })}>Duplicate</Button>
              {post.status === 'archived'
                ? <Button size="sm" variant="outline" className={rowButtonClass} disabled={act.isPending} aria-label={`Restore ${post.title}`} onClick={() => act.mutate({ post, action: 'restore' })}>Restore</Button>
                : <Button size="sm" variant="outline" className={rowButtonClass} disabled={act.isPending} aria-label={`Archive ${post.title}`} onClick={() => setArchiving(post)}>Archive</Button>}
            </ActionsCell>
          </Row>
        ))}
      </DataTable>
      <Dialog open={!!viewing} onOpenChange={(open) => { if (!open) setViewing(null) }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{viewing?.title}</DialogTitle><DialogDescription>Small preview. Open the post to see every size.</DialogDescription></DialogHeader>
          {viewing && <FadeImage src={viewing.thumbnail_url} alt={`Preview of ${viewing.title}`} className="max-h-[65dvh] w-full rounded border border-border bg-muted object-contain" />}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!archiving} title={`Archive ${archiving?.title ?? ''}?`} description="It leaves the library but is kept, with its data and history. You can restore it. A post on Facebook is not removed." confirmLabel="Archive"
        onConfirm={() => { act.mutate({ post: archiving!, action: 'archive' }); setArchiving(null) }} onClose={() => setArchiving(null)}
      />
    </>
  )
}
