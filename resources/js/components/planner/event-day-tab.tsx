import { ArrowDownIcon, ArrowUpIcon, PlusIcon } from 'dafyn'
import { useState } from 'react'
import { fieldClass } from '@/components/planner/event-form'
import { ItemDialog } from '@/components/planner/item-dialog'
import { clock, moveInGroup, planDate, RUN_STATUS_LABEL } from '@/components/planner/plan-text'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useShown } from '@/components/planner/use-shown'
import { Button } from '@/components/ui/button'
import { addPlanItem, removePlanItem, reorderPlanItems, updatePlanItem, type PlanRunSheetItem } from '@/lib/event-plans'

type Status = PlanRunSheetItem['status']
const statusOptions = Object.entries(RUN_STATUS_LABEL).map(([value, label]) => ({ value, label }))
const TONE: Record<Status, string> = { pending: 'border-border', in_progress: 'border-brand bg-brand-subtle', done: 'border-border bg-muted/50' }

/** The program of the event day (WP-6.3), readable on a phone while it happens. The time decides the order. */
export function EventDayTab({ plan, canEdit, change }: PlanTabProps) {
  const [open, setOpen] = useState<PlanRunSheetItem | 'new' | null>(null)
  const statuses = useShown<Status>(change)
  const item = open === 'new' ? null : open
  const entries = plan.run_sheet
  const people = [...new Set([...plan.people.flatMap((person) => person.name ?? []), ...plan.suppliers.flatMap((row) => row.supplier?.name ?? [])])]
  const places = [...new Set([plan.venue_name, ...entries.map((entry) => entry.location)].filter((place) => place !== null))]
  const sameTime = (entry: PlanRunSheetItem) => entries.filter((other) => other.starts_at === entry.starts_at && other.is_next_day === entry.is_next_day).map((other) => other.id)
  const move = (entry: PlanRunSheetItem, delta: -1 | 1, atEnd: boolean) => {
    if (atEnd || change.busy) return // aria-disabled instead of disabled, so the button keeps the keyboard focus
    const ids = moveInGroup(entries.map((other) => other.id), sameTime(entry), entry.id, delta)
    change.apply(() => reorderPlanItems(plan.id, 'run-sheet', ids), `"${entry.title}" moved ${delta < 0 ? 'up' : 'down'}.`)
  }

  return (
    <div>
      <TabHeader title="Event day" text={`What happens when, and who takes care of it. ${plan.event_date ? `${planDate(plan.event_date, 'long')}.` : 'The event has no date yet.'}`}>
        {canEdit && <Button type="button" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Add entry</Button>}
      </TabHeader>
      {entries.length === 0 ? (
        <Empty><p>The program is empty.</p>{canEdit && <p className="mt-1 text-sm text-muted-foreground">Start with the first thing that happens, for example hair and makeup at 6:00 in the morning.</p>}</Empty>
      ) : (
        <ol className="mt-6 grid gap-3">
          {entries.map((entry, i) => {
            const group = sameTime(entry)
            const at = group.indexOf(entry.id)
            const status = statuses.of(entry.id, entry.status)
            return (
              <li key={entry.id}>
                {entry.is_next_day && !entries[i - 1]?.is_next_day && <h3 className="mt-3 mb-3 text-lg font-semibold">After midnight</h3>}
                <div className={`grid gap-x-4 gap-y-2 rounded-lg border p-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] ${TONE[status]}`}>
                  <p className="font-semibold tabular-nums">{clock(entry.starts_at)}{entry.ends_at && <span className="font-normal text-muted-foreground sm:block"> to {clock(entry.ends_at)}</span>}</p>
                  <div className="min-w-0">
                    <p className={`font-semibold break-words ${status === 'done' ? 'text-muted-foreground line-through' : ''}`}>{entry.title}</p>
                    {(entry.responsible || entry.location) && <p className="text-sm break-words text-muted-foreground">{[entry.responsible, entry.location].filter(Boolean).join(' · ')}</p>}
                    {entry.notes && <p className="mt-1 text-sm break-words whitespace-pre-line text-muted-foreground">{entry.notes}</p>}
                    {!canEdit && <p className="mt-1 text-sm">{RUN_STATUS_LABEL[status]}</p>}
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-1">
                      <select aria-label={`Status of ${entry.title}`} value={status} onChange={(event) => { const next = event.target.value as Status; statuses.set(entry.id, next, () => updatePlanItem(plan.id, 'run-sheet', entry.id, { status: next }), `${entry.title}: ${RUN_STATUS_LABEL[next].toLowerCase()}.`) }} className={`${fieldClass} mt-0 w-auto`}>
                        {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                      {group.length > 1 && <>
                        <Button type="button" variant="ghost" className="size-11 px-0 aria-disabled:opacity-50" aria-disabled={at === 0 || change.busy} aria-label={`Move "${entry.title}" up`} onClick={() => move(entry, -1, at === 0)}><ArrowUpIcon aria-hidden="true" /></Button>
                        <Button type="button" variant="ghost" className="size-11 px-0 aria-disabled:opacity-50" aria-disabled={at === group.length - 1 || change.busy} aria-label={`Move "${entry.title}" down`} onClick={() => move(entry, 1, at === group.length - 1)}><ArrowDownIcon aria-hidden="true" /></Button>
                      </>}
                      <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit "${entry.title}"`} onClick={() => setOpen(entry)}>Edit</Button>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {open && (
        <ItemDialog
          title={item ? 'Edit entry' : 'Add an entry'}
          description="The time decides the order. Entries at the same time can be moved up and down."
          isNew={!item}
          submitLabel={item ? 'Save' : 'Add entry'}
          fields={[
            { name: 'title', label: 'What happens?', value: item?.title, required: true, maxLength: 150 },
            { name: 'starts_at', label: 'Starts', type: 'time', value: item?.starts_at, required: true },
            { name: 'ends_at', label: 'Ends (optional)', type: 'time', value: item?.ends_at },
            { name: 'is_next_day', label: 'After midnight', type: 'checkbox', value: item?.is_next_day ?? false, hint: 'For a party that goes on into the next day.' },
            { name: 'responsible', label: 'Who takes care of it (optional)', value: item?.responsible, maxLength: 100, suggestions: people },
            { name: 'location', label: 'Place (optional)', value: item?.location, maxLength: 150, suggestions: places },
            { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: item?.notes, maxLength: 2000 },
          ]}
          onSubmit={(values) => item
            ? change.save(() => updatePlanItem(plan.id, 'run-sheet', item.id, values), 'Entry saved.')
            : change.save(() => addPlanItem(plan.id, 'run-sheet', values), 'Entry added.')}
          onDelete={item ? () => change.save(() => removePlanItem(plan.id, 'run-sheet', item.id), 'Entry deleted.') : undefined}
          deleteLabel="Delete entry"
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
