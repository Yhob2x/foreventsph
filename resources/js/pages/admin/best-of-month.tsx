import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { EmptyState, LoadingRows } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { getMonthlyRanking, monthlyRankingKey, publishRanking, setExcluded, type MonthlyRanking } from '@/lib/admin/monthly-ranking-api'
import { copyToClipboard } from '@/lib/public/share'

/** YYYY-MM on the Manila calendar, `offset` months from now. */
function manilaMonth(offset = 0) {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7)
}

/**
 * "Best of the month" (owner request 2026-12-24): public work ranked by the appreciations members gave it in one
 * Manila month. Live preview with real counts; leave a photo out, publish once the month has ended, then share.
 */
export function AdminBestOfMonthPage() {
  usePageTitle('Best of the month')
  const client = useQueryClient()
  const [month, setMonth] = useState(() => manilaMonth(-1))
  const [note, setNote] = useState('')
  const ranking = useQuery({ queryKey: monthlyRankingKey(month), queryFn: () => getMonthlyRanking(month), enabled: /^\d{4}-\d{2}$/.test(month) })
  const update = (data: MonthlyRanking) => client.setQueryData(monthlyRankingKey(month), data)
  const exclude = useMutation({ mutationFn: ({ id, excluded }: { id: string; excluded: boolean }) => setExcluded(month, id, excluded), onSuccess: update })
  const publish = useMutation({ mutationFn: (on: boolean) => publishRanking(month, on), onSuccess: update })
  const data = ranking.data
  const draft = data?.status === 'draft'
  const busy = exclude.isPending || publish.isPending

  return (
    <AdminPage
      title="Best of the month"
      intro="Public work ranked by the appreciations foreventsPh members gave it during one month (Philippine time), at most two works per supplier. Rankings are never sold and never change search or feed order."
    >
      <FilterBar>
        <FilterField label="Month">
          <Input type="month" value={month} max={manilaMonth(0)} onChange={(event) => { setMonth(event.target.value); setNote('') }} className="h-11" />
        </FilterField>
      </FilterBar>
      {exclude.isError && <FormAlert error={toApiError(exclude.error)} />}
      {publish.isError && <FormAlert error={toApiError(publish.error)} />}
      {ranking.isPending && <LoadingRows label="Loading ranking…" />}
      {ranking.isError && <FormAlert error={toApiError(ranking.error)} onRetry={() => void ranking.refetch()} />}
      {data && (
        <>
          <section aria-label="Status" className="grid gap-3 rounded border p-4">
            <p className="font-semibold">{data.title} · {draft ? 'Not published' : 'Published'}</p>
            {draft && !data.month_ended && <p className="text-sm text-muted-foreground">This month has not ended yet. This is a live preview; you can publish it after the month ends.</p>}
            {!draft && <p className="text-sm text-muted-foreground">The list is frozen. Unpublish to change it; publishing again does not notify suppliers twice.</p>}
            <div className="flex flex-wrap gap-2">
              {draft ? (
                <Button className="h-11" disabled={busy || !data.month_ended || data.entries.length === 0} onClick={() => publish.mutate(true)}>Publish</Button>
              ) : (
                <>
                  <Button variant="outline" className="h-11" onClick={async () => setNote((await copyToClipboard(data.public_url!)) ? 'Link copied' : 'Copy failed')}>Copy link</Button>
                  <Button asChild variant="outline" className="h-11">
                    <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(data.public_url!)}`} target="_blank" rel="noopener noreferrer">Share on Facebook</a>
                  </Button>
                  <Button asChild variant="outline" className="h-11"><a href={`${data.image_url}&download=1`} download>Download image</a></Button>
                  <Button asChild variant="outline" className="h-11"><a href={`${data.square_image_url}&download=1`} download>Download square image</a></Button>
                  <Button asChild variant="outline" className="h-11"><a href={data.public_url!} target="_blank" rel="noopener noreferrer">View page</a></Button>
                  <Button variant="outline" className="h-11" disabled={busy} onClick={() => publish.mutate(false)}>Unpublish</Button>
                </>
              )}
            </div>
            {note && <p role="status" className="text-sm">{note}</p>}
          </section>

          {data.entries.length === 0 ? (
            <EmptyState>No public work was appreciated in {data.label}.</EmptyState>
          ) : (
            <ol aria-label={`${data.title} ranking`} className="grid gap-3">
              {data.entries.map((entry) => (
                <li key={entry.id} className="flex items-center gap-4 rounded border p-3 text-sm">
                  <span className="w-8 text-center text-lg font-bold" aria-label={`Rank ${entry.rank}`}>{entry.rank}</span>
                  {entry.image.url && <img src={entry.image.url} alt={entry.alt_text ?? entry.caption ?? `Work by ${entry.supplier.name}`} className="size-16 rounded object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{entry.supplier.name}</p>
                    <p className="truncate text-muted-foreground">{entry.caption || 'No caption'}</p>
                    <p className="text-muted-foreground">{entry.appreciations} {entry.appreciations === 1 ? 'appreciation' : 'appreciations'} this month</p>
                  </div>
                  {draft && (
                    <Button size="sm" variant="outline" className="h-11 md:h-8" aria-label={`Leave out work by ${entry.supplier.name} ranked ${entry.rank}`} disabled={busy} onClick={() => exclude.mutate({ id: entry.id, excluded: true })}>Leave out</Button>
                  )}
                </li>
              ))}
            </ol>
          )}

          {data.excluded.length > 0 && (
            <section aria-labelledby="excluded-heading" className="grid gap-2">
              <h2 id="excluded-heading" className="font-semibold">Left out</h2>
              <ul className="grid gap-2">
                {data.excluded.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 rounded border p-3 text-sm">
                    <span className="truncate">{item.supplier ?? 'Supplier'} · {item.caption || 'No caption'}</span>
                    {draft && <Button size="sm" variant="outline" className="h-11 md:h-8" disabled={busy} onClick={() => exclude.mutate({ id: item.id, excluded: false })}>Restore</Button>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </AdminPage>
  )
}

export default AdminBestOfMonthPage
