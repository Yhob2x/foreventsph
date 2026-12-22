import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ContactConsentDialog } from '@/components/public/contact-consent-dialog'
import { toApiError } from '@/lib/api'
import { acceptMyProposal, myProposalKey, myProposalsKey, shareMyContact, type MyProposal } from '@/lib/public/proposals'

export const acceptedMessage = (supplier: string) =>
  `You accepted ${supplier}'s proposal. This is not a booking or payment — confirm details and payment directly with the supplier.`

/** Accept and "Share my contact" for one proposal, with the consent dialog (WP-3.4). Shared by the comparison and the detail page. */
export function useContactActions(consent: string | null | undefined) {
  const client = useQueryClient()
  const [target, setTarget] = useState<{ mode: 'accept' | 'share'; proposal: MyProposal } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const action = useMutation({
    mutationFn: async ({ mode, proposal }: { mode: 'accept' | 'share'; proposal: MyProposal }) => {
      if (mode === 'accept') await acceptMyProposal(proposal.id)
      else await shareMyContact(proposal.event_request_id, proposal.supplier.slug)
    },
    onSuccess: (_, { mode, proposal }) => {
      setTarget(null)
      setDone(mode === 'accept' ? acceptedMessage(proposal.supplier.name) : `${proposal.supplier.name} can now see your contact details.`)
      return Promise.all([
        client.invalidateQueries({ queryKey: myProposalsKey(proposal.event_request_id) }),
        client.invalidateQueries({ queryKey: myProposalKey(proposal.id) }),
      ])
    },
  })
  const open = (mode: 'accept' | 'share', proposal: MyProposal) => { action.reset(); setDone(null); setTarget({ mode, proposal }) }
  const dialog = target && (
    <ContactConsentDialog
      mode={target.mode}
      supplierName={target.proposal.supplier.name}
      consent={consent}
      open
      onOpenChange={(next) => { if (!next) setTarget(null) }}
      pending={action.isPending}
      error={action.isError ? toApiError(action.error) : null}
      onConfirm={() => action.mutate(target)}
    />
  )
  const message = done && <p role="status" className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">{done}</p>

  return { open, dialog, message }
}
