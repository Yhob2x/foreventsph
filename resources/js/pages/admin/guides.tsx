import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { GuideDialog } from '@/components/admin/guide-dialog'
import { EmptyState } from '@/components/admin/list-states'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonTable } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDate } from '@/lib/admin/format'
import { adminGuidesKey, deleteGuide, listGuides, saveGuide, type AdminGuide } from '@/lib/admin/guides-api'
import { toApiError } from '@/lib/api'
import { toast } from '@/lib/toast'

const COLUMNS = [{ label: 'Guide' }, { label: 'About' }, { label: 'Changed' }, { label: 'Status' }, { label: 'Actions', srOnly: true }]

/** Planning guides (WP-5.2): drafts first, then what is public. */
export function AdminGuidesPage() {
  usePageTitle('Guides')
  const client = useQueryClient()
  const [form, setForm] = useState<AdminGuide | 'new' | null>(null)
  const [publishing, setPublishing] = useState<AdminGuide | null>(null)
  const [deleting, setDeleting] = useState<AdminGuide | null>(null)
  const query = useQuery({ queryKey: adminGuidesKey, queryFn: listGuides })
  const onSettled = () => void client.invalidateQueries({ queryKey: adminGuidesKey })
  const publish = useMutation({
    mutationFn: (guide: AdminGuide) => saveGuide(guide.slug, { published: !guide.published_at }),
    onSuccess: (_, guide) => toast(`“${guide.title}” is ${guide.published_at ? 'a draft again' : 'public now'}.`),
    onSettled,
  })
  const remove = useMutation({ mutationFn: (guide: AdminGuide) => deleteGuide(guide.slug), onSuccess: (_, guide) => toast(`“${guide.title}” deleted.`), onSettled })
  const failed = publish.error ?? remove.error

  return (
    <AdminPage title="Guides" intro="Help people plan an event in Negros. Visitors see a guide only after you publish it."
      actions={<Button size="lg" className="h-11" onClick={() => setForm('new')}>Add guide</Button>}>
      {failed && <FormAlert error={toApiError(failed)} />}
      {query.isPending && <SkeletonTable label="Loading guides…" columns={COLUMNS} rows={4} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && <EmptyState>No guides yet. The public Guides link appears when you publish the first one.</EmptyState>}
      {query.data && query.data.length > 0 && (
        <DataTable caption="Guides" columns={COLUMNS}>
          {query.data.map((guide) => (
            <Row key={guide.slug}>
              <RowHeader>{guide.published_at ? <a href={`/guides/${guide.slug}`} target="_blank" rel="noreferrer" className="underline underline-offset-4">{guide.title}<span className="sr-only"> (opens in a new tab)</span></a> : guide.title}</RowHeader>
              <Cell label="About" className="text-muted-foreground">{[guide.event_type, guide.category, guide.location].flatMap((item) => item ? [item.name] : []).join(', ') || 'Any event in Negros'}</Cell>
              <Cell label="Changed">{formatDate(guide.updated_at)}</Cell>
              <Cell label="Status"><StatusPill status={guide.published_at ? 'published' : 'draft'} label={guide.published_at ? 'Public' : 'Draft'} /></Cell>
              <ActionsCell>
                <Button variant="outline" size="sm" className={rowButtonClass} aria-label={`Edit ${guide.title}`} onClick={() => setForm(guide)}>Edit</Button>
                <Button variant="outline" size="sm" className={`${rowButtonClass} md:w-28`} aria-label={`${guide.published_at ? 'Take offline' : 'Publish'}: ${guide.title}`} disabled={publish.isPending && publish.variables?.slug === guide.slug}
                  onClick={() => guide.published_at ? publish.mutate(guide) : setPublishing(guide)}>{guide.published_at ? 'Take offline' : 'Publish'}</Button>
                <Button variant="outline" size="sm" className={`${rowButtonClass} text-destructive hover:text-destructive`} aria-label={`Delete ${guide.title}`} onClick={() => setDeleting(guide)}>Delete</Button>
              </ActionsCell>
            </Row>
          ))}
        </DataTable>
      )}
      {form && <GuideDialog key={form === 'new' ? 'new' : form.slug} guide={form === 'new' ? null : form} onClose={() => setForm(null)} />}
      <ConfirmDialog open={publishing !== null} isSafe title={`Publish “${publishing?.title}”?`} description="Everyone can read it at once. You can take it offline again."
        confirmLabel="Publish guide" onConfirm={() => { if (publishing) publish.mutate(publishing); setPublishing(null) }} onClose={() => setPublishing(null)} />
      <ConfirmDialog open={deleting !== null} title={`Delete “${deleting?.title}”?`} description="The text is gone for good. To hide it but keep it, take it offline instead."
        confirmLabel="Delete guide" onConfirm={() => { if (deleting) remove.mutate(deleting); setDeleting(null) }} onClose={() => setDeleting(null)} />
    </AdminPage>
  )
}

export default AdminGuidesPage
