import { BellIcon, ClipboardListIcon, FlagIcon, PlusIcon, StoreFrontIcon, WalletIcon, type DafynIcon } from 'dafyn'
import { Link } from '@inertiajs/react'
import { useState } from 'react'
import { EventIcon } from '@/components/event-plans/plan-cover'
import { TaskMeta } from '@/components/planner/checklist-tab'
import { ItemDialog } from '@/components/planner/item-dialog'
import { manilaToday } from '@/components/planner/event-form'
import { certainty, countdown, KIND_LABEL, planDate } from '@/components/planner/plan-text'
import { TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useShown } from '@/components/planner/use-shown'
import { Button } from '@/components/ui/button'
import { addPlanItem, removePlanItem, updatePlanItem, type PlanMilestone, type PlanTask } from '@/lib/event-plans'

type Entry = { date: string | null; key: string } & ({ task: PlanTask } | { milestone: PlanMilestone } | { event: true })

const KIND_ICON: Record<PlanMilestone['kind'], DafynIcon> = { milestone: FlagIcon, supplier_deadline: StoreFrontIcon, payment: WalletIcon, follow_up: BellIcon }
/** The day in front of everything that happens on it. */
const Day = ({ date, past }: { date: string; past: boolean }) => (
  <h4 className="shrink-0">
    <span className="sr-only">{planDate(date, 'long')}</span>
    <span aria-hidden="true" className={`sticky top-4 flex size-12 flex-col items-center justify-center rounded-lg ${past ? 'bg-muted text-muted-foreground' : 'bg-brand-subtle text-brand-strong'}`}>
      <span className="text-xl leading-none font-semibold tabular-nums">{Number(date.slice(8))}</span>
      <span className="text-xs">{new Intl.DateTimeFormat('en-PH', { weekday: 'short' }).format(new Date(`${date}T00:00:00`))}</span>
    </span>
  </h4>
)

const monthName = (date: string) => new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric' }).format(new Date(`${date}T00:00:00`))

export function TimelineTab({ plan, canEdit, change }: PlanTabProps) {
  const [open, setOpen] = useState<PlanMilestone | 'new' | null>(null)
  const today = manilaToday()
  const entries: Entry[] = [
    ...plan.milestones.map((milestone) => ({ date: milestone.due_date, key: milestone.id, milestone })),
    ...plan.tasks.filter((task) => task.due_date).map((task) => ({ date: task.due_date, key: task.id, task })),
    ...(plan.event_date ? [{ date: plan.event_date, key: 'event', event: true as const }] : []),
  ]
  // Dates decide the order; entries of one day keep the order of their lists, with the event last.
  const dated = entries.filter((entry) => entry.date !== null).sort((a, b) => a.date!.localeCompare(b.date!))
  const months = new Map<string, Map<string, Entry[]>>()
  for (const entry of dated) {
    const month = monthName(entry.date!)
    const days = months.get(month) ?? months.set(month, new Map()).get(month)!
    days.set(entry.date!, [...(days.get(entry.date!) ?? []), entry])
  }
  const undated = entries.filter((entry) => entry.date === null)
  const milestone = open === 'new' ? null : open

  const ticks = useShown<boolean>(change)
  const complete = (list: 'tasks' | 'milestones', id: string, completed: boolean) =>
    ticks.set(id, completed, () => updatePlanItem(plan.id, list, id, { completed }), completed ? 'Marked as done.' : 'Reopened.')

  const row = (entry: Entry) => {
    if ('event' in entry) {
      return (
        <li key={entry.key} className="flex items-center gap-4 rounded-lg bg-brand-subtle px-4 py-4">
          <EventIcon type={plan.event_type.slug} className="size-10 shrink-0 text-brand-strong" />
          <div className="min-w-0">
            <p className="text-lg font-semibold break-words">{plan.title}</p>
            <p className="text-sm">{planDate(entry.date!, 'long')}. Event day, {plan.is_date_confirmed ? 'date confirmed' : 'date estimated'}</p>
          </div>
        </li>
      )
    }
    const item = 'task' in entry ? entry.task : entry.milestone
    const Icon = 'milestone' in entry && KIND_ICON[entry.milestone.kind]
    const late = 'milestone' in entry && !item.completed_at && !!item.due_date && item.due_date < today
    return (
      <li key={entry.key} className="flex items-start gap-3 border-b border-border py-0.5 last:border-b-0">
        <label className="flex min-h-11 min-w-0 flex-1 items-start gap-3 py-2.5">
          <input type="checkbox" checked={ticks.of(item.id, item.completed_at !== null)} disabled={!canEdit} onChange={(event) => complete('task' in entry ? 'tasks' : 'milestones', item.id, event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
          <span className="min-w-0">
            <span className={`block break-words ${item.completed_at ? 'text-muted-foreground line-through' : ''} ${'milestone' in entry ? 'font-semibold' : ''}`}>{item.title}</span>
            {'milestone' in entry && Icon ? (
              <span className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1"><Icon aria-hidden="true" className="size-4 shrink-0" />{KIND_LABEL[entry.milestone.kind]}</span>
                {late && <span className="font-semibold text-destructive">Overdue: {planDate(item.due_date!)}</span>}
                <span>{item.due_date ? certainty(entry.milestone) : 'No date yet'}</span>
              </span>
            ) : 'task' in entry && <TaskMeta task={entry.task} hideDue />}
            {item.notes && <span className="mt-1 block text-sm break-words whitespace-pre-line text-muted-foreground">{item.notes}</span>}
          </span>
        </label>
        {canEdit && ('milestone' in entry
          ? <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit "${item.title}"`} onClick={() => setOpen(entry.milestone)}>Edit</Button>
          : <Button asChild variant="ghost" className="size-11 px-0 text-muted-foreground"><Link href={`/account/plans/${plan.id}/checklist`} aria-label={`Open "${item.title}" in the checklist`} title="Open in the checklist"><ClipboardListIcon aria-hidden="true" /></Link></Button>)}
      </li>
    )
  }

  return (
    <div>
      <TabHeader title="Timeline" text={plan.event_date ? 'Estimated dates move when you change the event date. Confirmed dates, and dates you set yourself, stay.' : 'Set the event date and we estimate the dates of your milestones and tasks.'}>
        {canEdit && <Button type="button" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Add date</Button>}
      </TabHeader>
      <p className="mt-4 text-lg font-semibold">{countdown(plan.days_left)}</p>
      {!plan.event_date && canEdit && <Link href={`/account/plans/${plan.id}/settings`} className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline">Set the event date</Link>}
      <div className="mt-6 grid gap-8">
        {[...months].map(([month, days]) => (
          <section key={month} aria-label={month}>
            <h3 className="text-lg font-semibold">{month}</h3>
            <ol className="mt-3 grid gap-5">
              {[...days].map(([date, items]) => <li key={date} className="flex gap-4"><Day date={date} past={date < today} /><ul className="min-w-0 flex-1">{items.map(row)}</ul></li>)}
            </ol>
          </section>
        ))}
        {undated.length > 0 && (
          <section aria-label="No date yet">
            <h3 className="text-lg font-semibold">No date yet</h3>
            <ul className="mt-2">{undated.map(row)}</ul>
          </section>
        )}
      </div>
      {open && (
        <ItemDialog
          title={milestone ? 'Edit date' : 'Add a date'}
          isNew={!milestone}
          submitLabel={milestone ? 'Save' : 'Add date'}
          fields={[
            { name: 'title', label: 'What happens?', value: milestone?.title, required: true, maxLength: 150 },
            { name: 'kind', label: 'Kind', type: 'select', value: milestone?.kind ?? 'milestone', options: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })) },
            { name: 'due_date', label: 'Date (optional)', type: 'date', value: milestone?.due_date, hint: milestone?.follows_event_date ? 'Moves with the event date until you pick a date yourself.' : undefined },
            { name: 'is_confirmed', label: 'This date is confirmed', type: 'checkbox', value: milestone?.is_confirmed ?? false, hint: 'Leave it off while the date is only an estimate.' },
            { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: milestone?.notes, maxLength: 2000 },
          ]}
          onSubmit={(values) => milestone
            ? change.save(() => updatePlanItem(plan.id, 'milestones', milestone.id, values), 'Date saved.')
            : change.save(() => addPlanItem(plan.id, 'milestones', values), 'Date added.')}
          onDelete={milestone ? () => change.save(() => removePlanItem(plan.id, 'milestones', milestone.id), 'Date deleted.') : undefined}
          deleteLabel="Delete date"
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
