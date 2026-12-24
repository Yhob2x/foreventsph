import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { DecisionCard } from '@/components/moderation/decision-card'
import type { ApiError } from '@/lib/api'
import { askAccountReview, suspensionOf, type Decision } from '@/lib/moderation'

function Suspension({ decision: first, url }: { decision: Decision; url: string }) {
  const [decision, setDecision] = useState(first)
  return <DecisionCard decision={decision} onAsk={async (message) => setDecision(await askAccountReview(url, message))} />
}

/** The error of a Google sign-in; for a suspended account also why, and the way to ask for a review. */
export function SignInAlert({ error }: { error: ApiError | null }) {
  const suspension = suspensionOf(error)
  return (
    <>
      <FormAlert error={error} />
      {suspension && <Suspension key={suspension.review_url} decision={suspension.decision} url={suspension.review_url} />}
    </>
  )
}
