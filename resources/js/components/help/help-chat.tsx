import { Link, router, usePage } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDownIcon } from 'dafyn'
import { useEffect, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SupportConversation } from '@/components/help/support-conversation'
import { SkeletonPanel } from '@/components/skeletons'
import { Input } from '@/components/ui/input'
import { useMe } from '@/hooks/use-me'
import { toApiError } from '@/lib/api'
import { COMMON_QUESTIONS } from '@/lib/common-questions'
import { getHelpChat, helpKey, sendHelpMessage } from '@/lib/help'

/** Help (WP-9.15): ready answers first, then a chat an admin answers. */
export function HelpChat() {
  const client = useQueryClient()
  const { data: me } = useMe()
  const { helpAnswered } = usePage<{ helpAnswered?: boolean }>().props
  const [email, setEmail] = useState('')
  const key = [...helpKey, me?.id ?? 'guest']
  // An answer shows without opening Help again.
  const chat = useQuery({ queryKey: key, queryFn: getHelpChat, enabled: me !== undefined, refetchInterval: 30_000 })
  // The answer is read now, so the Help link stops saying there is one.
  const read = chat.isSuccess && !!helpAnswered
  useEffect(() => { if (read) router.reload({ only: ['helpAnswered'] }) }, [read])
  const send = useMutation({
    mutationFn: (body: string) => sendHelpMessage(body, me || chat.data?.started ? undefined : email.trim()),
    onSettled: () => client.invalidateQueries({ queryKey: helpKey }),
  })
  const messages = chat.data?.messages ?? []

  return (
    <div className="grid gap-5">
      <div className="divide-y divide-border border-y border-border">
        {COMMON_QUESTIONS.map(({ q, a }) => (
          <details key={q} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
              {q}
              <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <p className="pb-4 text-sm text-pretty text-muted-foreground">{a}</p>
          </details>
        ))}
      </div>
      <section aria-label="Chat with foreventsPh" className="grid gap-3">
        <p className="text-sm font-semibold">Not answered? Ask us.</p>
        {chat.isPending ? <SkeletonPanel label="Loading your chat…" lines={2} /> : !chat.data ? <FormAlert error={toApiError(chat.error)} onRetry={() => void chat.refetch()} /> : (
          <SupportConversation messages={messages} side="person" otherName="foreventsPh" label="Your question" pending={send.isPending} error={send.isError ? toApiError(send.error) : null} onSend={send.mutateAsync}>
            <p className="text-sm text-muted-foreground">
              {messages.at(-1)?.from === 'person' ? 'We got your message. A person answers here, so it can take some time.' : 'A person answers, so it can take some time. The answer shows here.'}
              {!me && ' This browser keeps the chat for 7 days after your last message.'}
            </p>
            {!me && !chat.data.started && (
              <div>
                <label className="block text-sm font-medium">
                  Your email
                  <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} maxLength={255} autoComplete="email" className="mt-1 h-11 font-normal" />
                </label>
                <p className="mt-1 text-xs text-muted-foreground">We use it only to answer you. Only foreventsPh admins see it. <Link href="/privacy" className="underline">Privacy</Link></p>
              </div>
            )}
          </SupportConversation>
        )}
      </section>
    </div>
  )
}
