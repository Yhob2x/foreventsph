import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'

/** A confirm step for an action that changes the plan. */
export function ConfirmButton({ label, question, confirmLabel, dismissLabel = 'Keep it', onConfirm, pending }: { label: string; question: string; confirmLabel: string; dismissLabel?: string; onConfirm: () => void; pending: boolean }) {
  // null until first opened: the button takes the focus back after "Keep it", but not when the page loads.
  const [asking, setAsking] = useState<boolean | null>(null)
  const questionId = useId()
  if (!asking) return <Button type="button" variant="outline" size="lg" autoFocus={asking === false} onClick={() => setAsking(true)}>{label}</Button>
  return (
    <div role="group" aria-label={label} className="grid gap-3 rounded-md border border-border p-4">
      <p id={questionId} className="text-sm">{question}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="lg" disabled={pending} onClick={onConfirm}>{confirmLabel}</Button>
        <Button type="button" variant="outline" size="lg" autoFocus aria-describedby={questionId} onClick={() => setAsking(false)}>{dismissLabel}</Button>
      </div>
    </div>
  )
}
