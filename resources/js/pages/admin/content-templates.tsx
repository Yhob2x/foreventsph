import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { ContentTabs } from '@/components/admin/content/content-tabs'
import { LookFields } from '@/components/admin/content/look-fields'
import { textareaClass } from '@/components/admin/control-class'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonPhotos } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { contentKey, deleteContentTemplate, duplicateContentTemplate, getContentOptions, listContentTemplates, updateContentTemplate, type ContentOptions, type ContentTemplate } from '@/lib/admin/content-api'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { toast } from '@/lib/toast'

function TemplateDialog({ template, options, onSaved, onClose }: { template: ContentTemplate; options: ContentOptions; onSaved: () => void; onClose: () => void }) {
  const [form, setForm] = useState({ name: template.name, description: template.description ?? '', palette: template.palette, typography: template.typography, hidden: template.hidden_sections })
  const save = useMutation({
    mutationFn: () => updateContentTemplate(template.id, { name: form.name, description: form.description, palette: form.palette, typography: form.typography, hidden_sections: form.hidden }),
    onSuccess: (saved) => { toast(`${saved.name} is saved.`); onSaved() },
  })
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
          <DialogHeader><DialogTitle>Edit {template.name}</DialogTitle><DialogDescription>New posts start with this look. Posts already made do not change.</DialogDescription></DialogHeader>
          <label className="grid gap-1.5 text-sm"><span className="font-medium">Name</span><Input required minLength={2} maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="grid gap-1.5 text-sm"><span className="font-medium">Description</span><textarea rows={2} maxLength={255} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={textareaClass} /></label>
          <LookFields options={options} layout={template.layout} look={form} onChange={(changes) => setForm({ ...form, ...changes })} />
          {save.isError && <FormAlert error={withFieldMessage(save.error)} />}
          <DialogFooter>
            <Button type="button" size="lg" variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" size="lg" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The layouts posts are drawn with. Built-in ones stay as they are; admins change their own copies. */
export function AdminContentTemplatesPage() {
  usePageTitle('Content templates')
  const client = useQueryClient()
  const templates = useQuery({ queryKey: [...contentKey, 'templates'], queryFn: listContentTemplates })
  const options = useQuery({ queryKey: [...contentKey, 'options'], queryFn: getContentOptions })
  const [editing, setEditing] = useState<ContentTemplate | null>(null)
  const [deleting, setDeleting] = useState<ContentTemplate | null>(null)
  const refresh = () => void client.invalidateQueries({ queryKey: [...contentKey, 'templates'] })
  const copy = useMutation({ mutationFn: duplicateContentTemplate, onSuccess: (made) => { refresh(); setEditing(made) } })
  const remove = useMutation({ mutationFn: (item: ContentTemplate) => deleteContentTemplate(item.id), onSuccess: (_, item) => { refresh(); toast(`${item.name} is deleted.`) } })
  const failed = templates.isError ? templates : options.isError ? options : null
  const problem = copy.error ?? remove.error
  return (
    <AdminPage title="Content templates" intro="The samples show the layout with stand-in words. A post fills them with real data.">
      <ContentTabs />
      {failed && <FormAlert error={toApiError(failed.error)} onRetry={() => void failed.refetch()} />}
      {problem && <FormAlert error={withFieldMessage(problem)} />}
      {templates.isPending && <SkeletonPhotos label="Loading templates…" />}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {templates.data?.map((item) => (
          <li key={item.id} className="grid content-start gap-3 rounded-lg border border-border p-4 text-sm">
            <FadeImage key={item.sample_url} src={item.sample_url} alt={`Sample of ${item.name}`} loading="lazy" className="aspect-square w-full rounded border border-border bg-muted object-contain" />
            <div className="flex items-start justify-between gap-3"><h2 className="min-w-0 text-base font-semibold break-words">{item.name}</h2>{!item.built_in && <StatusPill status="open" label="Yours" />}</div>
            {item.description && <p className="break-words text-muted-foreground">{item.description}</p>}
            <p className="text-muted-foreground">{item.posts_count ? `${item.posts_count} ${item.posts_count === 1 ? 'post' : 'posts'}` : 'Not used yet'}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-11" disabled={copy.isPending || !options.data} aria-label={`Duplicate ${item.name}`} onClick={() => copy.mutate(item.id)}>Duplicate</Button>
              {!item.built_in && <Button variant="outline" className="h-11" disabled={!options.data} aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}>Edit</Button>}
              {!item.built_in && <Button variant="outline" className="h-11" disabled={remove.isPending} aria-label={`Delete ${item.name}`} onClick={() => setDeleting(item)}>Delete</Button>}
            </div>
          </li>
        ))}
      </ul>
      {editing && options.data && <TemplateDialog key={editing.id} template={editing} options={options.data} onClose={() => setEditing(null)} onSaved={() => { refresh(); setEditing(null) }} />}
      <ConfirmDialog open={!!deleting} title={`Delete ${deleting?.name ?? ''}?`} description="New posts cannot use it any more. Posts already made with it keep working." confirmLabel="Delete" onConfirm={() => { remove.mutate(deleting!); setDeleting(null) }} onClose={() => setDeleting(null)} />
    </AdminPage>
  )
}

export default AdminContentTemplatesPage
