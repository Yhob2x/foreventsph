import { useMutation } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { textareaClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/admin/format'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { decisionTitle, type Decision } from '@/lib/moderation'

const MIN_MESSAGE = 10

/** One decision by foreventsPh: what, why, and the one request to look at it again (BR-316, BR-317). */
export function DecisionCard({ decision, onAsk }: { decision: Decision; /** Left out for a member who may not ask. */ onAsk?: (message: string) => Promise<unknown> }) {
  const id = useId()
  const [writing, setWriting] = useState(false)
  const [message, setMessage] = useState('')
  const ask = useMutation({ mutationFn: (text: string) => onAsk!(text), onSuccess: () => setWriting(false) })
  const { review } = decision
  const tooShort = message.trim().length < MIN_MESSAGE
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!tooShort) ask.mutate(message.trim())
  }

  return (
    <article aria-labelledby={`${id}-title`} className="grid gap-3 rounded-lg border border-border p-4 text-sm sm:p-5">
      <div>
        <h4 id={`${id}-title`} className="text-base font-semibold break-words">{decisionTitle(decision)}</h4>
        <p className="text-muted-foreground">{formatDate(decision.decided_at)}</p>
      </div>
      <p className="break-words whitespace-pre-line"><span className="font-medium">Reason:</span> {decision.reason}</p>
      {review && (
        <div role="status" className="grid gap-2 border-t border-border pt-3">
          <p className="break-words whitespace-pre-line"><span className="font-medium">You asked for a review on {formatDate(review.sent_at)}:</span> {review.message}</p>
          {review.answer
            ? <p className="break-words whitespace-pre-line"><span className="font-medium">An admin looked again and kept the decision:</span> {review.answer}</p>
            : <p className="text-muted-foreground">An admin will look at it again. The answer appears here.</p>}
        </div>
      )}
      {decision.can_ask_review && (!onAsk
        ? <p className="text-muted-foreground">Only the owner can ask for a review.</p>
        : !writing
          ? <Button type="button" variant="outline" size="lg" className="justify-self-start" onClick={() => setWriting(true)}>Ask for a review</Button>
          : (
            <form onSubmit={submit} className="grid gap-3 border-t border-border pt-3">
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-message`} className="font-medium">Why should we look again?</label>
                <textarea id={`${id}-message`} autoFocus rows={4} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} aria-describedby={`${id}-hint`} className={textareaClass} />
                <p id={`${id}-hint`} className="text-muted-foreground">At least {MIN_MESSAGE} characters. You can ask once for each decision, so include everything we should know.</p>
              </div>
              <FormAlert error={ask.isError ? withFieldMessage(ask.error) : null} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="lg" disabled={ask.isPending || tooShort}>{ask.isPending ? 'Sending…' : 'Send request'}</Button>
                <Button type="button" size="lg" variant="outline" onClick={() => setWriting(false)}>Cancel</Button>
              </div>
            </form>
          ))}
    </article>
  )
}
