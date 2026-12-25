import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { KIND_LABEL, planTime } from '@/components/planner/plan-text'
import { SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { usePageTitle } from '@/hooks/use-page-title'
import { getStarter, resetStarter, saveStarter, starterKey, type Starter, type StarterLists } from '@/lib/admin/event-plan-starter'
import { toApiError } from '@/lib/api'
import { adminTaxonomyKey, listTaxonomy, type AdminCategory } from '@/lib/taxonomy/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

type Rows<K extends keyof StarterLists> = { key: number; row: StarterLists[K][number] }[]
type Draft = { [K in keyof StarterLists]: Rows<K> }

let nextKey = 0
const keyed = <T,>(rows: T[]) => rows.map((row) => ({ key: nextKey++, row }))
const toDraft = (starter: Starter): Draft => ({ tasks: keyed(starter.tasks), milestones: keyed(starter.milestones), budget: keyed(starter.budget) })
const plain = <T,>(rows: { row: T }[]) => rows.map(({ row }) => row)

const EMPTY: { [K in keyof StarterLists]: StarterLists[K][number] } = {
  tasks: { group: '', title: '', days_before: 30, supplier_category: null },
  milestones: { kind: 'milestone', title: '', days_before: 30 },
  budget: { name: '', supplier_category: null },
}
const LIMIT = { tasks: 60, milestones: 30, budget: 40 }

const Control = ({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) => (
  <label className={`grid min-w-0 gap-1 text-sm ${className}`}><span className="text-muted-foreground">{label}</span>{children}</label>
)

function ServiceSelect({ value, categories, onChange }: { value: string | null; categories: AdminCategory[]; onChange: (value: string | null) => void }) {
  return (
    <Control label="Service" className="sm:w-52">
      <select className={controlClass} value={value ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">None</option>
        {value && !categories.some((entry) => entry.slug === value) && <option value={value}>{value}</option>}
        {categories.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}
      </select>
    </Control>
  )
}

const DaysInput = ({ value, onChange }: { value: number; onChange: (value: number) => void }) => (
  <Control label="Days before" className="sm:w-28">
    <input className={controlClass} type="number" inputMode="numeric" min={0} max={1000} required value={Number.isNaN(value) ? '' : value} onChange={(event) => onChange(event.target.valueAsNumber)} />
  </Control>
)

function Editor({ starter, categories }: { starter: Starter; categories: AdminCategory[] }) {
  const client = useQueryClient()
  const [draft, setDraft] = useState(() => toDraft(starter))
  const [dirty, setDirty] = useState(false)
  const [resetting, setResetting] = useState(false)
  useLeaveWarning(dirty)
  const { slug, name } = starter.event_type

  const write = useMutation({
    mutationFn: (lists: StarterLists | null) => (lists ? saveStarter(slug, lists) : resetStarter(slug)),
    onSuccess: (saved, lists) => {
      client.setQueryData(starterKey(slug), saved)
      setDraft(toDraft(saved))
      setDirty(false)
      toast(lists ? 'Saved. New plans of this type start with these lists.' : 'The standard lists are back.')
    },
  })

  function set<K extends keyof StarterLists>(list: K, rows: Rows<K>) {
    setDraft((now) => ({ ...now, [list]: rows }))
    setDirty(true)
  }
  function section<K extends keyof StarterLists>(list: K, title: string, noun: string, fields: (row: StarterLists[K][number], patch: (change: Partial<StarterLists[K][number]>) => void) => ReactNode) {
    const rows = draft[list] as Rows<K>
    return (
      <section aria-labelledby={`starter-${list}`} className="rounded-lg border border-border p-4 sm:p-5">
        <h2 id={`starter-${list}`} className="text-lg font-semibold">{title}</h2>
        {rows.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing here. New plans start without this list.</p>}
        <ol className="mt-3 grid gap-4">
          {rows.map(({ key, row }, index) => (
            <li key={key}>
              <fieldset className="grid grid-cols-2 items-end gap-3 border-b border-border pb-4 sm:flex sm:flex-wrap sm:items-end">
                <legend className="sr-only">{noun} {index + 1}</legend>
                {fields(row, (change) => set(list, rows.map((entry) => (entry.key === key ? { key, row: { ...entry.row, ...change } } : entry))))}
                <Button type="button" variant="ghost" className="h-11 text-destructive" onClick={() => set(list, rows.filter((entry) => entry.key !== key))}>Remove{' '}<span className="sr-only">{noun.toLowerCase()} {index + 1}</span></Button>
              </fieldset>
            </li>
          ))}
        </ol>
        <Button type="button" variant="outline" className="mt-4 h-11" disabled={rows.length >= LIMIT[list]} onClick={() => set(list, [...rows, { key: nextKey++, row: EMPTY[list] }])}>Add {noun.toLowerCase()}</Button>
      </section>
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    write.mutate({ tasks: plain(draft.tasks), milestones: plain(draft.milestones), budget: plain(draft.budget) })
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        {starter.is_default ? 'These are the standard lists.' : `Changed${starter.updated_by ? ` by ${starter.updated_by}` : ''}${starter.updated_at ? `, ${planTime(starter.updated_at)}` : ''}.`}
      </p>
      {section('tasks', 'Checklist', 'Task', (row, patch) => <>
        <Control label="Task" className="max-sm:col-span-2 sm:min-w-60 sm:flex-1"><input className={controlClass} required maxLength={150} value={row.title} onChange={(event) => patch({ title: event.target.value })} /></Control>
        <Control label="Group" className="sm:w-44"><input className={controlClass} required maxLength={60} value={row.group} onChange={(event) => patch({ group: event.target.value })} /></Control>
        <DaysInput value={row.days_before} onChange={(days_before) => patch({ days_before })} />
        <ServiceSelect value={row.supplier_category} categories={categories} onChange={(supplier_category) => patch({ supplier_category })} />
      </>)}
      {section('milestones', 'Dates', 'Date', (row, patch) => <>
        <Control label="Title" className="max-sm:col-span-2 sm:min-w-60 sm:flex-1"><input className={controlClass} required maxLength={150} value={row.title} onChange={(event) => patch({ title: event.target.value })} /></Control>
        <Control label="Kind" className="sm:w-44">
          <select className={controlClass} value={row.kind} onChange={(event) => patch({ kind: event.target.value as typeof row.kind })}>
            {Object.entries(KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Control>
        <DaysInput value={row.days_before} onChange={(days_before) => patch({ days_before })} />
      </>)}
      {section('budget', 'Budget lines', 'Budget line', (row, patch) => <>
        <Control label="Name" className="max-sm:col-span-2 sm:min-w-60 sm:flex-1"><input className={controlClass} required maxLength={100} value={row.name} onChange={(event) => patch({ name: event.target.value })} /></Control>
        <ServiceSelect value={row.supplier_category} categories={categories} onChange={(supplier_category) => patch({ supplier_category })} />
      </>)}
      <FormAlert error={write.isError ? toApiError(write.error) : null} />
      {/* The lists are long: once something changed, Save stays in sight. */}
      <div className={cn('flex flex-wrap items-center gap-3', dirty && 'sticky bottom-0 z-10 border-t border-border bg-background py-3')}>
        <Button type="submit" size="lg" className="h-11" disabled={!dirty || write.isPending}>{write.isPending ? 'Saving…' : 'Save lists'}</Button>
        {!starter.is_default && <Button type="button" variant="outline" size="lg" className="h-11" disabled={write.isPending} onClick={() => setResetting(true)}>Use the standard lists</Button>}
        <p className="text-sm text-muted-foreground">{dirty ? 'You have changes that are not saved.' : 'No changes to save.'}</p>
      </div>
      <ConfirmDialog
        open={resetting}
        title={`Use the standard lists for ${name}?`}
        description="The lists written here are deleted. Plans people already made do not change."
        confirmLabel="Use standard lists"
        onClose={() => setResetting(false)}
        onConfirm={() => { setResetting(false); write.mutate(null) }}
      />
    </form>
  )
}

/** What a new event plan of one type starts with (WP-6.7). */
export function AdminEventPlanStarterPage({ slug }: { slug: string }) {
  const starter = useQuery({ queryKey: starterKey(slug), queryFn: () => getStarter(slug) })
  const categories = useQuery({ queryKey: adminTaxonomyKey('categories'), queryFn: () => listTaxonomy('categories') })
  const title = starter.data ? `Starter lists: ${starter.data.event_type.name}` : 'Starter lists'
  usePageTitle(title)
  const error = starter.error ?? categories.error
  return (
    <AdminPage
      title={title}
      intro="What a new event plan of this type starts with. Plans people already made do not change. Do not write prices here."
      actions={<Button asChild variant="outline" className="h-11"><Link href="/admin/taxonomy/event-types">Back to event types</Link></Button>}
    >
      {error ? <div className="grid justify-items-start gap-3"><FormAlert error={toApiError(error)} /><Button variant="outline" className="h-11" onClick={() => { void starter.refetch(); void categories.refetch() }}>Try again</Button></div>
        : starter.data && categories.data ? <Editor starter={starter.data} categories={categories.data} />
          : <div role="status"><span className="sr-only">Loading lists…</span><SkeletonText lines={8} /></div>}
    </AdminPage>
  )
}

export default AdminEventPlanStarterPage
