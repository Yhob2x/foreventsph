import { ArrowDownIcon, ArrowUpIcon, CalendarDaysIcon, ClipboardListIcon, FlagIcon, PlusIcon, UserIcon } from 'dafyn'
import { useState } from 'react'
import { ItemDialog, type ItemField, type ItemValues } from '@/components/planner/item-dialog'
import { manilaToday } from '@/components/planner/event-form'
import { moveInGroup, personName, planDate, PRIORITY_LABEL } from '@/components/planner/plan-text'
import { Empty, Progress, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useShown } from '@/components/planner/use-shown'
import { useServiceOptions } from '@/components/planner/use-service-options'
import { Ring } from '@/components/planner/visuals'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { addPlanItem, removePlanItem, reorderPlanItems, updatePlanItem, type Plan, type PlanTask } from '@/lib/event-plans'

const FILTERS = [['all', 'All'], ['open', 'To do'], ['high', 'High priority'], ['done', 'Done']] as const

/** Due date and who does it, in words; "Overdue" is said, not only colored. */
/** `hideDue`: the day already stands beside the task. A late task still says so. */
export function TaskMeta({ task, hideDue }: { task: PlanTask; hideDue?: boolean }) {
  const late = !task.completed_at && !!task.due_date && task.due_date < manilaToday()
  const parts = [
    task.priority !== 'normal' && !task.completed_at && <span key="priority" className={task.priority === 'high' ? 'inline-flex items-center gap-1 font-semibold text-foreground' : undefined}>{task.priority === 'high' && <FlagIcon aria-hidden="true" className="size-4 shrink-0" />}{PRIORITY_LABEL[task.priority]} priority</span>,
    task.due_date && (late || !hideDue) && <span key="due" className={`inline-flex items-center gap-1 ${late ? 'font-semibold text-destructive' : ''}`}><CalendarDaysIcon aria-hidden="true" className="size-4 shrink-0" />{late ? 'Overdue: ' : 'Due '}{planDate(task.due_date)}</span>,
    task.assignee && <span key="who" className="inline-flex min-w-0 items-center gap-1"><UserIcon aria-hidden="true" className="size-4 shrink-0" />{task.assignee.name}</span>,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return <span className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">{parts}</span>
}

function TaskDialog({ plan, task, change, onClose }: { plan: Plan; task: PlanTask | null; change: PlanTabProps['change']; onClose: () => void }) {
  const services = useServiceOptions(task?.supplier_category)
  const people = plan.people.filter((person) => person.user && !person.pending)
  // Every task has a group; nobody should have to think of one to note a task.
  const grouped = (values: ItemValues) => ({ ...values, category: String(values.category || 'Other') })
  const fields: ItemField[] = [
    { name: 'title', label: 'Task', value: task?.title, required: true, maxLength: 150 },
    { name: 'category', label: 'Group (optional)', value: task?.category, maxLength: 60, hint: 'Tasks of one group stand together, for example Food. Left empty, it goes under Other.', suggestions: [...new Set(plan.tasks.map((entry) => entry.category))] },
    { name: 'due_date', label: 'Due date (optional)', type: 'date', value: task?.due_date, hint: task?.follows_event_date ? 'Moves with the event date until you pick a date yourself.' : undefined },
    { name: 'assignee', label: 'Who does it', type: 'select', value: task?.assignee?.id, options: [{ value: '', label: 'Nobody yet' }, ...people.map((person) => ({ value: person.user!, label: personName(person) }))] },
    { name: 'priority', label: 'Priority', type: 'select', value: task?.priority ?? 'normal', options: Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label })) },
    { name: 'supplier_category', label: 'Service to look for', type: 'select', value: task?.supplier_category?.slug, options: services, hint: 'We suggest suppliers for the services your open tasks need.' },
    { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: task?.notes, maxLength: 2000 },
  ]
  return (
    <ItemDialog
      title={task ? 'Edit task' : 'Add a task'}
      fields={fields}
      isNew={!task}
      submitLabel={task ? 'Save' : 'Add task'}
      onSubmit={(values) => task
        ? change.save(() => updatePlanItem(plan.id, 'tasks', task.id, 'category' in values ? grouped(values) : values), 'Task saved.')
        : change.save(() => addPlanItem(plan.id, 'tasks', grouped(values)), 'Task added.')}
      onDelete={task ? () => change.save(() => removePlanItem(plan.id, 'tasks', task.id), 'Task deleted.') : undefined}
      deleteLabel="Delete task"
      onClose={onClose}
    />
  )
}

export function ChecklistTab({ plan, canEdit, change }: PlanTabProps) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all')
  const [open, setOpen] = useState<PlanTask | 'new' | null>(null)
  const [ordering, setOrdering] = useState(false)
  const ticks = useShown<boolean>(change)
  const groups = new Map<string, PlanTask[]>()
  for (const task of plan.tasks) groups.set(task.category, [...(groups.get(task.category) ?? []), task])
  const matches: Record<(typeof FILTERS)[number][0], (task: PlanTask) => boolean> = {
    all: () => true, open: (task) => !task.completed_at, high: (task) => !task.completed_at && task.priority === 'high', done: (task) => !!task.completed_at,
  }
  const shown = matches[filter]
  const visible = [...groups].map(([name, tasks]) => ({ name, tasks: tasks.filter(shown), all: tasks })).filter((group) => group.tasks.length > 0)

  const move = (task: PlanTask, delta: -1 | 1, atEnd: boolean) => {
    if (atEnd || change.busy) return // aria-disabled instead of disabled, so the button keeps the keyboard focus
    const group = groups.get(task.category)!.filter(shown).map((entry) => entry.id)
    const ids = moveInGroup(plan.tasks.map((entry) => entry.id), group, task.id, delta)
    change.apply(() => reorderPlanItems(plan.id, 'tasks', ids), `"${task.title}" moved ${delta < 0 ? 'up' : 'down'}.`)
  }

  return (
    <div>
      <TabHeader title="Checklist" text={canEdit ? 'Start with these common tasks, then change them to fit your event.' : undefined}>
        {canEdit && <>
          {plan.tasks.length > 1 && <Button type="button" variant="outline" size="lg" aria-pressed={ordering} onClick={() => setOrdering(!ordering)}>{ordering ? 'Done ordering' : 'Change order'}</Button>}
          <Button type="button" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Add task</Button>
        </>}
      </TabHeader>
      {plan.tasks.length > 0 && <div className="mt-6"><Progress {...plan.progress} /></div>}
      {plan.tasks.length > 0 && (
        <div role="group" aria-label="Show tasks" className="mt-5 flex flex-wrap gap-2">
          {FILTERS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={chipClass(filter === key)}>
              {label} ({plan.tasks.filter(matches[key]).length})
            </button>
          ))}
        </div>
      )}
      {plan.tasks.length === 0 ? <Empty icon={ClipboardListIcon}><p>This checklist is empty.</p></Empty>
        : visible.length === 0 ? <Empty><p>{filter === 'done' ? 'No tasks are done yet.' : filter === 'high' ? 'No open task has a high priority.' : 'Everything is done.'}</p></Empty> : (
        <div className="mt-6 grid gap-8">
          {visible.map((group) => (
            <section key={group.name} aria-label={group.name}>
              <h3 className="flex items-center gap-3 text-lg font-semibold">
                <Ring percent={(group.all.filter((task) => task.completed_at).length / group.all.length) * 100} className="size-8" />
                <span className="min-w-0 break-words">{group.name}</span> <span className="shrink-0 text-sm font-normal text-muted-foreground">{group.all.filter((task) => task.completed_at).length} of {group.all.length} done</span>
              </h3>
              <ul className="mt-2 divide-y divide-border border-y border-border">
                {group.tasks.map((task, i) => (
                  <li key={task.id} className="flex items-start gap-2 py-2">
                    <label className="flex min-h-11 min-w-0 flex-1 items-start gap-3 py-1.5">
                      <input
                        type="checkbox"
                        checked={ticks.of(task.id, task.completed_at !== null)}
                        disabled={!canEdit}
                        onChange={(event) => {
                          const completed = event.target.checked
                          ticks.set(task.id, completed, () => updatePlanItem(plan.id, 'tasks', task.id, { completed }), completed ? 'Task done.' : 'Task reopened.')
                        }}
                        className="mt-0.5 size-5 shrink-0 accent-primary"
                      />
                      <span className="min-w-0">
                        <span className={`block break-words ${task.completed_at ? 'text-muted-foreground line-through' : ''}`}>{task.title}</span>
                        <TaskMeta task={task} />
                        {task.notes && <span className="mt-1 block text-sm break-words whitespace-pre-line text-muted-foreground">{task.notes}</span>}
                      </span>
                    </label>
                    {task.supplier_category && <span title={task.supplier_category.name} className="mt-2.5 hidden text-muted-foreground sm:block"><ServiceIcon slug={task.supplier_category.slug} className="size-5" /></span>}
                    {canEdit && (ordering ? <>
                      <Button type="button" variant="ghost" className="size-11 px-0 aria-disabled:opacity-50" aria-disabled={i === 0 || change.busy} aria-label={`Move "${task.title}" up`} onClick={() => move(task, -1, i === 0)}><ArrowUpIcon aria-hidden="true" /></Button>
                      <Button type="button" variant="ghost" className="size-11 px-0 aria-disabled:opacity-50" aria-disabled={i === group.tasks.length - 1 || change.busy} aria-label={`Move "${task.title}" down`} onClick={() => move(task, 1, i === group.tasks.length - 1)}><ArrowDownIcon aria-hidden="true" /></Button>
                    </> : <Button type="button" variant="ghost" className="h-11 px-3" aria-label={`Edit "${task.title}"`} onClick={() => setOpen(task)}>Edit</Button>)}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {open && <TaskDialog plan={plan} task={open === 'new' ? null : open} change={change} onClose={() => setOpen(null)} />}
    </div>
  )
}
