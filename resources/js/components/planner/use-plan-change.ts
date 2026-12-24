import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toApiError, type ApiError } from '@/lib/api'
import { eventPlanKeys, type Plan } from '@/lib/event-plans'

type Change = { run: () => Promise<Plan>; done: string }
export type PlanChange = {
  busy: boolean
  /** What the last change did, or why it failed; shown by ChangeStatus. */
  note: string
  error: ApiError | null
  clear: () => void
  /** For dialogs: throws, so the dialog can show the error beside its fields. */
  save: (run: Change['run'], done: string) => Promise<Plan>
  /** For buttons and checkboxes: a failure shows in ChangeStatus. */
  apply: (run: Change['run'], done: string) => void
}

/** Every change answers with the whole plan. One at a time, so an earlier answer never replaces a later one. */
export function usePlanChange(id: string): PlanChange {
  const client = useQueryClient()
  const [note, setNote] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const { mutateAsync, isPending } = useMutation({
    scope: { id: `event-plan-${id}` },
    mutationFn: ({ run }: Change) => run(),
    onMutate: () => {
      setNote('')
      setError(null)
      return client.cancelQueries({ queryKey: eventPlanKeys.plan(id), exact: true })
    },
    onSuccess: (plan, { done }) => {
      // Only while this person still has the plan open: an answer after signing out must not bring it back.
      client.setQueryData(eventPlanKeys.plan(id), (old: Plan | undefined) => old && plan)
      void client.invalidateQueries({ queryKey: [...eventPlanKeys.plan(id), 'recommendations'] })
      void client.invalidateQueries({ queryKey: [...eventPlanKeys.mine, 'list'] })
      setNote(done)
    },
  })
  const save: PlanChange['save'] = (run, done) => mutateAsync({ run, done })
  return {
    busy: isPending, note, error, save,
    clear: () => { setNote(''); setError(null) },
    apply: (run, done) => {
      save(run, done).catch((cause: unknown) => {
        setError(toApiError(cause))
        // Someone else changed the plan: show what it looks like now.
        void client.invalidateQueries({ queryKey: eventPlanKeys.plan(id), exact: true })
      })
    },
  }
}
