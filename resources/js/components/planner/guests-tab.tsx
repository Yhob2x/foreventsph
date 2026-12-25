import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChairIcon, PlusIcon, SearchIcon, UploadIcon, UsersIcon, UtensilsIcon } from 'dafyn'
import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { Pagination } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { Field } from '@/components/planner/event-fields'
import { fieldClass } from '@/components/planner/event-form'
import { ItemDialog } from '@/components/planner/item-dialog'
import { guestParts, REPLY_LABEL } from '@/components/planner/plan-text'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useShown } from '@/components/planner/use-shown'
import { Initials, PartsBar } from '@/components/planner/visuals'
import { SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError, type ApiError } from '@/lib/api'
import { addPlanGuest, clearPlanGuests, eventPlanKeys, importPlanGuests, listPlanGuests, removePlanGuest, updatePlanGuest, type Plan, type PlanGuest, type PlanGuestInput, type PlanGuestReply } from '@/lib/event-plans'
import { cn } from '@/lib/utils'

const replies = Object.entries(REPLY_LABEL).map(([value, label]) => ({ value, label }))
const EXAMPLE = `data:text/csv;charset=utf-8,${encodeURIComponent('Name,Group,Seats,Reply,Food needs,Table,Notes\nSample family,Bride,4,attending,No pork,1,\nSample guest,Groom,1,not invited,,,\n')}`
const count = (n: number, one: string, more: string) => `${n.toLocaleString('en-PH')} ${n === 1 ? one : more}`

function Totals({ guests }: { guests: PlanTabProps['plan']['guests'] }) {
  const rows: [string, number][] = [['On the list', guests.seats], ['Arrived', guests.attended]]
  return (
    <div className="mt-6 rounded-lg border border-border p-4 sm:p-6">
      <dl className="mb-4 flex gap-10">
        {rows.map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-3xl font-semibold tabular-nums">{value.toLocaleString('en-PH')}</dd></div>)}
      </dl>
      <PartsBar parts={guestParts(guests)} />
    </div>
  )
}

function ImportDialog({ onImport, onClose }: { onImport: (file: File) => Promise<unknown>; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const problems = (error?.details as { file?: string[] } | undefined)?.file
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !file) return
    setBusy(true)
    setError(null)
    try {
      await onImport(file)
      onClose()
    } catch (cause) {
      const failed = toApiError(cause)
      setError(failed)
      setBusy(false)
      if (failed.status === 422) {
        // The browser will not read a file that was changed after it was chosen, so it has to be chosen again.
        setFile(null)
        setAttempt(attempt + 1)
      }
    }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg">Import a guest list</DialogTitle>
          <DialogDescription>In Excel or Google Sheets, save or download your list as CSV. The first line names the columns: Name, Group, Seats, Reply, Food needs, Table, Notes. Only Name is needed. Other columns, such as phone numbers, are left out.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          <a href={EXAMPLE} download="guest-list-example.csv" className="inline-flex min-h-11 w-fit items-center text-sm font-semibold underline">Download an example file</a>
          <Field id="guest-file" label="CSV file" hint="Up to 1 MB. Guests already on your list are skipped.">{(props) => <input key={attempt} autoFocus={attempt > 0} {...props} type="file" accept=".csv,text/csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />}</Field>
          {problems ? (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
              <p className="font-semibold text-destructive">Nothing was imported. Correct the file, save it, and choose it again.</p>
              <ul className="mt-1 list-disc pl-5">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
            </div>
          ) : <FormAlert error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button type="submit" size="lg" disabled={busy || !file}>{busy ? 'Importing…' : 'Import'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The guest list (WP-6.4). It loads by itself, page by page; only its totals come with the plan. */
export function GuestsTab(props: PlanTabProps) {
  if (props.canEdit) return <GuestList {...props} />
  return (
    <div>
      <TabHeader title="Guests" text="You see the totals. The names are only for people who can edit this plan." />
      <Totals guests={props.plan.guests} />
    </div>
  )
}

function GuestList({ plan, change }: PlanTabProps) {
  const client = useQueryClient()
  const [filters, setFilters] = useState({ q: '', reply: '', group: '', page: 1 })
  const [open, setOpen] = useState<PlanGuest | 'new' | 'import' | 'clear' | null>(null)
  const query = useQuery({ queryKey: eventPlanKeys.guests(plan.id, filters), queryFn: () => listPlanGuests(plan.id, filters), placeholderData: keepPreviousData })
  const shownReply = useShown<PlanGuestReply>(change)
  const shownArrived = useShown<boolean>(change)
  const guest = typeof open === 'object' ? open : null
  const list = query.data
  const filter = (next: Partial<typeof filters>) => setFilters({ ...filters, page: 1, ...next })
  // The last entry of a later page is gone.
  if (list && !query.isPlaceholderData && list.data.length === 0 && filters.page > 1) setFilters({ ...filters, page: Math.min(filters.page - 1, list.meta.last_page) })
  /** The answer has the new totals; the list is read again before the screen says it is saved. */
  const then = (run: () => Promise<Plan['guests']>, reload = true) => async (): Promise<Plan> => {
    const guests = await run()
    if (reload) await client.invalidateQueries({ queryKey: eventPlanKeys.guests(plan.id) })
    return { ...(client.getQueryData<Plan>(eventPlanKeys.plan(plan.id)) ?? plan), guests }
  }
  const patch = (entry: PlanGuest, input: PlanGuestInput) => then(async () => {
    const { data, totals } = await updatePlanGuest(plan.id, entry.id, input)
    client.setQueriesData<typeof list>({ queryKey: eventPlanKeys.guests(plan.id) }, (old) => old && { ...old, data: old.data.map((row) => (row.id === data.id ? data : row)) })
    return totals
  }, input.attended === undefined) // no filter looks at arrivals, and at the door every second counts

  return (
    <div>
      <TabHeader title="Guests" text="Private to the people who can edit this plan. We never message your guests: you invite them yourself and note their reply here.">
        <Button type="button" variant="outline" size="lg" onClick={() => setOpen('import')}><UploadIcon aria-hidden="true" /> Import</Button>
        <Button type="button" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Add guest</Button>
      </TabHeader>
      {plan.guests.rows === 0 ? (
        <Empty icon={UsersIcon}><p>Your guest list is empty.</p><p className="mt-1 text-sm text-muted-foreground">Add a person or a whole family, or import a list you already have.</p></Empty>
      ) : <>
        <Totals guests={plan.guests} />
        {plan.guest_count !== null && plan.guests.attending > plan.guest_count && <p className="mt-3 text-sm font-semibold text-destructive">More people are coming than the {count(plan.guest_count, 'guest', 'guests')} you planned for.</p>}
        <form role="search" aria-label="Guests" onSubmit={(event) => { event.preventDefault(); filter({ q: String(new FormData(event.currentTarget).get('q')).trim() }) }} className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_auto_auto]">
            <div className="col-span-2 flex gap-2 sm:col-span-1">
          <input name="q" type="search" aria-label="Name, group or table" placeholder="Name, group or table" maxLength={100} className={cn(fieldClass, 'mt-0')} />
          <Button type="submit" variant="outline" className="h-11">Search</Button>
            </div>
          <select aria-label="Reply" value={filters.reply} onChange={(event) => filter({ reply: event.target.value })} className={cn(fieldClass, 'mt-0')}><option value="">All replies</option>{replies.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
          <select aria-label="Group" value={filters.group} onChange={(event) => filter({ group: event.target.value })} className={cn(fieldClass, 'mt-0')}><option value="">All groups</option>{list?.groups.map((name) => <option key={name} value={name}>{name}</option>)}</select>
        </form>
        {query.isPending ? <div role="status" className="mt-6"><span className="sr-only">Loading guests…</span><SkeletonText lines={6} className="gap-4" /></div>
          : !list ? <div className="mt-6"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>
            : list.data.length === 0 ? <Empty icon={SearchIcon}><p>No guest matches this search.</p></Empty> : (
              <ul aria-label="Guest list" className="mt-6 divide-y divide-border border-y border-border">
                {list.data.map((entry) => (
                  <li key={entry.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
                    <Initials name={entry.name} />
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{entry.name}{entry.seats > 1 && <span className="font-normal text-muted-foreground"> {entry.seats} seats</span>}</p>
                      <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                        {entry.group_name && <span className="min-w-0 break-words">{entry.group_name}</span>}
                        {entry.table_name && <span className="inline-flex min-w-0 items-center gap-1.5"><ChairIcon aria-hidden="true" className="size-4 shrink-0" /><span className="min-w-0 break-words">Table: {entry.table_name}</span></span>}
                        {entry.dietary && <span className="inline-flex min-w-0 items-center gap-1.5"><UtensilsIcon aria-hidden="true" className="size-4 shrink-0" /><span className="min-w-0 break-words">{entry.dietary}</span></span>}
                      </p>
                      {entry.notes && <p className="text-sm break-words whitespace-pre-line text-muted-foreground">{entry.notes}</p>}
                    </div>
                    <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-auto">
                      <select aria-label={`Reply of ${entry.name}`} value={shownReply.of(entry.id, entry.reply)} onChange={(event) => { const reply = event.target.value as PlanGuestReply; shownReply.set(entry.id, reply, patch(entry, { reply }), `${entry.name}: ${REPLY_LABEL[reply].toLowerCase()}.`) }} className={cn(fieldClass, 'mt-0 w-auto')}>{replies.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={shownArrived.of(entry.id, entry.attended_at !== null)} onChange={(event) => { const attended = event.target.checked; shownArrived.set(entry.id, attended, patch(entry, { attended }), attended ? `${entry.name} arrived.` : `${entry.name}: not here yet.`) }} className="size-5 accent-primary" /> Arrived{' '}<span className="sr-only">{entry.name}</span></label>
                      <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit ${entry.name}`} onClick={() => setOpen(entry)}>Edit</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
        {list && <div className="mt-4"><Pagination meta={list.meta} page={filters.page} noun={['entry', 'entries']} onPage={(page) => filter({ page })} /></div>}
        <div className="mt-8 border-t border-border pt-4"><Button type="button" variant="ghost" className="h-11 text-destructive" onClick={() => setOpen('clear')}>Delete the whole guest list</Button></div>
      </>}
      {(open === 'new' || guest) && (
        <ItemDialog
          title={guest ? 'Edit guest' : 'Add a guest'}
          description="Names and food needs only. Keep phone numbers in your own contacts."
          isNew={!guest}
          submitLabel={guest ? 'Save' : 'Add guest'}
          fields={[
            { name: 'name', label: 'Name of the guest or family', value: guest?.name, required: true, maxLength: 120 },
            { name: 'seats', label: 'Seats', type: 'number', value: String(guest?.seats ?? 1), required: true, min: 1, max: 50 },
            { name: 'group_name', label: 'Group (optional)', value: guest?.group_name, maxLength: 60, suggestions: list?.groups },
            { name: 'reply', label: 'Reply', type: 'select', value: guest?.reply ?? 'not_invited', options: replies },
            { name: 'dietary', label: 'Food needs (optional)', value: guest?.dietary, maxLength: 150 },
            { name: 'table_name', label: 'Table (optional)', value: guest?.table_name, maxLength: 60 },
            { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: guest?.notes, maxLength: 1000 },
          ]}
          onSubmit={(values) => guest ? change.save(patch(guest, values), 'Guest saved.') : change.save(then(() => addPlanGuest(plan.id, values)), 'Guest added.')}
          onDelete={guest ? () => change.save(then(() => removePlanGuest(plan.id, guest.id)), 'Guest deleted.') : undefined}
          deleteLabel="Delete guest"
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'import' && <ImportDialog onClose={() => setOpen(null)} onImport={async (file) => {
        let text = ''
        // The words are known only after the import, so they are set after `save` has said that it is done.
        await change.save(then(async () => {
          const { data: { added, skipped }, totals } = await importPlanGuests(plan.id, file)
          text = `${count(added, 'guest', 'guests')} added${skipped > 0 ? `, ${skipped} already on your list` : ''}.`
          return totals
        }), () => text)
      }} />}
      <ConfirmDialog open={open === 'clear'} title="Delete the whole guest list?" description={`${count(plan.guests.rows, 'entry is', 'entries are')} deleted. You cannot undo this.`} confirmLabel="Delete all" onClose={() => setOpen(null)} onConfirm={() => { setOpen(null); void change.apply(then(() => clearPlanGuests(plan.id)), 'Guest list deleted.') }} />
    </div>
  )
}
