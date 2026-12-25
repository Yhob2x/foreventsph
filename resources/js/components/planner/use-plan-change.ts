import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, toApiError } from '@/lib/api'
import { eventPlanKeys, type Plan } from '@/lib/event-plans'

/** `done`: what to say after saving; a function when only the answer tells. */
type Change = { run: () => Promise<Plan>; done: string | (() => string) }
export type PlanChange = {
  busy: boolean
  /** What the last change did, or why it failed; shown by ChangeStatus. */
  note: string
  error: ApiError | null
  clear: () => void
  /** For dialogs: throws, so the dialog can show the error beside its fields. */
  save: (run: Change['run'], done: Change['done']) => Promise<Plan>
  /** For buttons and checkboxes: a failure shows in ChangeStatus. */
  apply: (run: Change['run'], done: Change['done']) => Promise<void>
}

/** Every change answers with the whole plan. One at a time, so an earlier answer never replaces a later one. */
export function usePlanChange(id: string): PlanChange {
  const client = useQueryClient()
  const [note, setNote] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const { mutateAsync, isPending } = useMutation({
    mutationKey: [...eventPlanKeys.plan(id), 'change'],
    scope: { id: `event-plan-${id}` },
    mutationFn: async ({ run }: Change) => {
      try {
        return await run()
      } catch (cause) {
        const failed = toApiError(cause)
        throw failed.status === 404 ? new ApiError({ message: 'Someone deleted this, or you can no longer open the plan. The latest list is loading.', status: 404, code: failed.code }) : cause
      }
    },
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
      setNote(typeof done === 'string' ? done : done())
    },
    onError: (cause) => {
      // Someone else may have changed the plan: show what it looks like now. Typed values that were refused need no reload.
      // Nor when more changes wait: the next answer has the whole plan, and a slow reload could put an older one over it.
      if (toApiError(cause).status !== 422 && client.isMutating({ mutationKey: [...eventPlanKeys.plan(id), 'change'] }) === 1) void client.invalidateQueries({ queryKey: eventPlanKeys.plan(id), exact: true })
    },
  })
  const save: PlanChange['save'] = (run, done) => mutateAsync({ run, done })
  return {
    busy: isPending, note, error, save,
    clear: () => { setNote(''); setError(null) },
    apply: (run, done) => save(run, done).then(() => undefined, (cause: unknown) => setError(toApiError(cause))),
  }
}
