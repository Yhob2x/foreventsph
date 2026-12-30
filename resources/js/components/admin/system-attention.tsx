import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { WarningIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { attentionItems, getSystemStatus, retryFailedJobs, setAutomaticPublication, systemStatusKey } from '@/lib/admin/system-api'
import { toApiError } from '@/lib/api'
import { toast } from '@/lib/toast'

const useSystemStatus = () => useQuery({ queryKey: systemStatusKey, queryFn: getSystemStatus, staleTime: 60_000, refetchInterval: 60_000 })

export function SystemAttention() {
  const client = useQueryClient()
  const { data: me } = useMe()
  const query = useSystemStatus()
  const retry = useMutation({
    mutationFn: retryFailedJobs,
    onSuccess: (status) => { client.setQueryData(systemStatusKey, status); toast('The failed jobs run again.') },
  })
  if (query.isError && !query.data) return <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  const items = query.data ? attentionItems(query.data) : []
  if (items.length === 0) return null
  const text = (item: (typeof items)[number]): ReactNode => <span className="min-w-0 flex-1"><span className="block font-semibold">{item.title}</span><span className="block text-sm text-muted-foreground">{item.text}</span></span>
  return (
    <section aria-labelledby="attention-heading" className="rounded-lg border border-warning/40 bg-warning/10 p-4 sm:p-5">
      <h2 id="attention-heading" className="flex items-center gap-2 text-lg font-semibold"><WarningIcon aria-hidden="true" className="size-5 shrink-0 text-warning" />Needs attention</h2>
      <ul className="mt-2 divide-y divide-border">
        {items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            {text(item)}
            {item.to && <Link href={item.to} aria-label={`Open: ${item.title}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline underline-offset-4">Open</Link>}
            {item.retry && me?.permissions.includes('settings.manage') && <Button type="button" variant="outline" className="h-11" disabled={retry.isPending} onClick={() => retry.mutate()}>{retry.isPending ? 'Starting…' : 'Run them again'}</Button>}
          </li>
        ))}
      </ul>
      {retry.isError && <FormAlert error={toApiError(retry.error)} />}
    </section>
  )
}

/** Whether complete first submissions go online without an admin (WP-9.20). Everyone sees the state; a super admin changes it. */
export function AutomaticPublication() {
  const client = useQueryClient()
  const { data: me } = useMe()
  const { data } = useSystemStatus()
  const change = useMutation({
    mutationFn: setAutomaticPublication,
    onSuccess: (status) => { client.setQueryData(systemStatusKey, status); toast(status.publication.automatic ? 'Automatic publishing is on.' : 'Automatic publishing is off.') },
  })
  if (!data) return null
  const { automatic, published_by_system_7_days: count } = data.publication
  return (
    <section aria-labelledby="automatic-heading" className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-border p-4 text-sm">
      <div className="min-w-0 flex-1 basis-80">
        <h2 id="automatic-heading" className="font-semibold">Automatic publishing is {automatic ? 'on' : 'off'}</h2>
        <p className="mt-1 text-muted-foreground">
          {automatic
            ? `A first profile with a category, area, Facebook link, profile picture and cover photo goes online by itself. You get those that look like another business, were refused before or lost their verification. ${count} went online by itself in the last 7 days.`
            : 'Every profile waits here for you. When it is on, complete first profiles go online by themselves, and you get only those with a warning.'}
        </p>
      </div>
      {me?.permissions.includes('settings.manage') && <Button type="button" variant="outline" className="h-11" disabled={change.isPending} onClick={() => change.mutate(!automatic)}>{change.isPending ? 'Saving…' : automatic ? 'Turn it off' : 'Turn it on'}</Button>}
      {change.isError && <div className="w-full"><FormAlert error={toApiError(change.error)} /></div>}
    </section>
  )
}
