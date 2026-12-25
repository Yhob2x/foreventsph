import { useMutation } from '@tanstack/react-query'
import { DownloadIcon, FileIcon, FileImageIcon, FilePdfIcon, FilesIcon, FileSpreadsheetIcon, FileTextIcon, UploadIcon, type DafynIcon } from 'dafyn'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Field } from '@/components/planner/event-fields'
import { ItemDialog, type ItemField, type ItemValues } from '@/components/planner/item-dialog'
import { DOCUMENT_LABEL, planTime } from '@/components/planner/plan-text'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { IconTile } from '@/components/planner/visuals'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { addPlanDocument, downloadPlanDocument, removePlanDocument, updatePlanDocument, type PlanDocument } from '@/lib/event-plans'

const kinds = Object.entries(DOCUMENT_LABEL).map(([value, label]) => ({ value, label }))
const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
const FILE_ICONS: Record<string, DafynIcon> = { pdf: FilePdfIcon, jpg: FileImageIcon, jpeg: FileImageIcon, png: FileImageIcon, webp: FileImageIcon, docx: FileTextIcon, xlsx: FileSpreadsheetIcon }
function FileTypeIcon({ name }: { name: string }) {
  const Icon = FILE_ICONS[name.split('.').pop()!.toLowerCase()] ?? FileIcon
  return <IconTile><Icon /></IconTile>
}
const MAX_BYTES = 10 * 1024 * 1024

/** Private files (WP-6.5): only for people who can edit the plan. */
export function DocumentsTab({ plan, change }: PlanTabProps) {
  const [open, setOpen] = useState<PlanDocument | 'new' | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const download = useMutation({ mutationFn: (entry: PlanDocument) => downloadPlanDocument(plan.id, entry) })
  const documents = plan.documents ?? []
  const document = open === 'new' ? null : open
  const close = () => { setOpen(null); setFile(null) }
  const about = (entry: PlanDocument) => [
    size(entry.size_bytes), `${entry.uploaded_by ?? 'Someone who left'}, ${planTime(entry.uploaded_at)}`,
    entry.task && `Task: ${plan.tasks.find((task) => task.id === entry.task)?.title}`,
    entry.budget_item && `Budget: ${plan.budget.items.find((item) => item.id === entry.budget_item)?.name}`,
  ].filter(Boolean).join(' · ')
  const linkFields: ItemField[] = [
    { name: 'task', label: 'Goes with this task (optional)', type: 'select', value: document?.task ?? '', options: [{ value: '', label: 'No task' }, ...plan.tasks.map((task) => ({ value: task.id, label: task.title }))] },
    { name: 'budget_item', label: 'Goes with this budget item (optional)', type: 'select', value: document?.budget_item ?? '', options: [{ value: '', label: 'No budget item' }, ...plan.budget.items.map((item) => ({ value: item.id, label: item.name }))] },
  ]

  return (
    <div>
      <TabHeader title="Documents" text="Quotations, contracts and receipts, private to the people who can edit this plan. They are never part of a plan you share.">
        <Button type="button" size="lg" onClick={() => setOpen('new')}><UploadIcon aria-hidden="true" /> Upload</Button>
      </TabHeader>
      {download.isError && <div className="mt-4"><FormAlert error={toApiError(download.error)} /></div>}
      {documents.length === 0 ? (
        <Empty icon={FilesIcon}><p>No documents yet.</p><p className="mt-1 text-sm text-muted-foreground">Upload a quotation or contract so everyone who plans with you can find it.</p></Empty>
      ) : (
        <div className="mt-6 grid gap-8">
          {kinds.filter((kind) => documents.some((entry) => entry.category === kind.value)).map((kind) => (
            <section key={kind.value} aria-label={kind.label}>
              <h3 className="text-lg font-semibold">{kind.label}</h3>
              <ul className="mt-2 divide-y divide-border border-y border-border">
                {documents.filter((entry) => entry.category === kind.value).map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                    <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
                      <FileTypeIcon name={entry.file_name} />
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{entry.file_name}</p>
                      <p className="text-sm break-words text-muted-foreground">{about(entry)}</p>
                    </div>
                    </div>
                    <Button type="button" variant="outline" className="h-11" disabled={download.isPending} aria-label={`Download ${entry.file_name}`} onClick={() => download.mutate(entry)}><DownloadIcon aria-hidden="true" /> Download</Button>
                    <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit ${entry.file_name}`} onClick={() => setOpen(entry)}>Edit</Button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="mt-6 max-w-prose text-sm text-muted-foreground">Do not upload IDs or passports: a supplier you book does not need them here. We do not scan files for viruses, so open only files from people you know.</p>
      {open && (
        <ItemDialog
          title={document ? 'Edit document' : 'Upload a document'}
          isNew={!document}
          submitLabel={document ? 'Save' : 'Upload'}
          fields={[
            { name: 'category', label: 'Kind', type: 'select', value: document?.category ?? 'quotation', options: kinds },
            { name: 'name', label: document ? 'Name' : 'Name (optional)', value: document?.name, required: !!document, maxLength: 150, hint: document ? undefined : 'Leave it empty to use the name of the file.' },
            ...linkFields,
          ]}
          onSubmit={(values: ItemValues) => document
            ? change.save(() => updatePlanDocument(plan.id, document.id, values), 'Document saved.')
            : change.save(() => addPlanDocument(plan.id, file!, values), 'Document uploaded.')}
          onDelete={document?.can_delete ? () => change.save(() => removePlanDocument(plan.id, document.id), 'Document deleted.') : undefined}
          deleteLabel="Delete document"
          onClose={close}
        >
          {!document && (
            <Field id="document-file" label="File" hint="PDF, JPG, PNG, WebP, Word (.docx) or Excel (.xlsx), up to 10 MB.">
              {(props) => <input {...props} type="file" required accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx" onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null
                event.target.setCustomValidity(chosen && chosen.size > MAX_BYTES ? 'This file is larger than 10 MB. Choose a smaller one.' : '')
                setFile(chosen)
              }} />}
            </Field>
          )}
          {document && !document.can_delete && <p className="text-sm text-muted-foreground">Only {document.uploaded_by ?? 'the person who uploaded it'} or someone who manages this plan can delete this document.</p>}
        </ItemDialog>
      )}
    </div>
  )
}
