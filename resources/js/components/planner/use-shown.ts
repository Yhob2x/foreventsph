import { useState } from 'react'
import type { PlanChange } from '@/components/planner/use-plan-change'

/**
 * Shows a tick or a choice at once and keeps the control usable while it is saved, so the keyboard stays where it is
 * and quick changes queue up. A change that fails goes back by itself.
 */
export function useShown<T>(change: PlanChange) {
  const [next, setNext] = useState<Record<string, T>>({})
  return {
    of: (id: string, saved: T) => (id in next ? next[id] : saved),
    set: (id: string, value: T, run: Parameters<PlanChange['apply']>[0], done: string) => {
      setNext((all) => ({ ...all, [id]: value }))
      void change.apply(run, done).then(() => setNext(({ [id]: shown, ...rest }) => (shown === undefined || shown === value ? rest : { ...rest, [id]: shown })))
    },
  }
}
