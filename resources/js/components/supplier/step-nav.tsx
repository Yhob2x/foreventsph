import { ArrowLeftIcon, ArrowRightIcon } from 'dafyn'
import { Button } from '@/components/ui/button'

/** How a form section behaves as one step of the Go live card: Next saves it and moves on. */
export type FormStep = { back?: () => void; next: () => void }

/** Previous and Next under a step. Without `onNext`, Next submits the form around it. */
export function StepNav({ back, onNext, pending, pendingLabel = 'Saving…' }: { back?: () => void; onNext?: () => void; pending?: boolean; pendingLabel?: string }) {
  return (
    <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-5">
      {back ? <Button type="button" variant="ghost" className="-ml-3 h-11 px-3" onClick={back}><ArrowLeftIcon aria-hidden="true" /> Previous</Button> : <span />}
      <Button type={onNext ? 'button' : 'submit'} className="h-11 px-6" onClick={onNext} disabled={pending}>{pending ? pendingLabel : <>Next <ArrowRightIcon aria-hidden="true" /></>}</Button>
    </div>
  )
}
