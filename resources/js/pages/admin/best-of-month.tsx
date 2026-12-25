import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { EmptyState } from '@/components/admin/list-states'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonPanel, SkeletonRows } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { getMonthlyRanking, getMonthlyRecap, leaveOut, monthlyRankingKey, monthlyRecapKey, publishRanking, restoreWork, unpublishRanking, type MonthlyRanking, type RankingEntry } from '@/lib/admin/monthly-ranking-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { copyToClipboard } from '@/lib/public/share'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

/** YYYY-MM on the Manila calendar, `offset` months from now. */
function manilaMonth(offset = 0) {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7)
}

const copy = async (text: string, done: string) => (await copyToClipboard(text)) ? toast(done) : toast('Copy failed. Select the text and copy it yourself.', { tone: 'error' })

const download = (url: string) => `${url}${url.includes('?') ? '&' : '?'}download=1`

/**
 * Monthly recap kit (owner request 2026-12-24): the month's pictures, the current #1 of each ranking, and a caption with
 * real names and links to copy. Nothing is posted automatically.
 */
export function MonthlyRecap({ month }: { month: string }) {
  const recap = useQuery({ queryKey: monthlyRecapKey(month), queryFn: () => getMonthlyRecap(month) })
  if (recap.isError && !recap.data) return <FormAlert error={toApiError(recap.error)} onRetry={() => void recap.refetch()} />
  if (!recap.data) return <SkeletonPanel label="Loading the monthly recap…" />
  const { best_of: bestOf, leaders, caption } = recap.data
  return (
    <section aria-labelledby="recap-heading" className="grid grid-cols-1 gap-4 rounded-lg border border-border p-4 sm:p-5">
      <h2 id="recap-heading" className="font-semibold">Monthly recap</h2>
      {!bestOf && leaders.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing to recap yet: publish this month, or wait until a ranking list has enough suppliers.</p>
      ) : (
        <>
          <ul className="grid gap-2 text-sm">
            {bestOf && (
              <li className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 font-medium">{bestOf.title}</span>
                <Button asChild variant="outline" className="h-11"><a href={download(bestOf.image_url)} download>Download image</a></Button>
                <Button asChild variant="outline" className="h-11"><a href={download(bestOf.square_image_url)} download>Download square image</a></Button>
              </li>
            )}
            {leaders.map((leader) => (
              <li key={leader.list} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1"><span className="font-medium">#1 {leader.name}</span> · {leader.title} · {leader.period}</span>
                <Button asChild variant="outline" className="h-11"><a href={download(leader.image_url)} download aria-label={`Download image: ${leader.name}, ${leader.title}`}>Download image</a></Button>
              </li>
            ))}
          </ul>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Caption</span>
            <textarea readOnly value={caption} rows={10} className={textareaClass} />
          </label>
          <Button variant="outline" className="h-11 w-fit" onClick={() => void copy(caption, 'Caption copied')}>Copy caption</Button>
        </>
      )}
    </section>
  )
}

function Places({ title, entries, category, onLeaveOut, busy }: { title: string; entries: RankingEntry[]; category?: string; onLeaveOut?: (entry: RankingEntry) => void; busy: boolean }) {
  return (
    <ol aria-label={title} className="grid grid-cols-1 gap-3">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border p-3 text-sm">
          <span className="w-8 text-center text-lg font-bold" aria-label={`Rank ${entry.rank}`}>{entry.rank}</span>
          {entry.image.url && <FadeImage src={entry.image.url} alt={entry.alt_text ?? entry.caption ?? `Work by ${entry.supplier.name}`} className="size-16 rounded object-cover" failedClassName="aspect-auto" />}
          <div className="min-w-0 flex-1 basis-40">
            <p className="truncate font-medium">{entry.supplier.name}</p>
            <p className="truncate text-muted-foreground">{entry.caption || 'No caption'}</p>
            <p className="text-muted-foreground">{entry.appreciations} {entry.appreciations === 1 ? 'appreciation' : 'appreciations'} this month</p>
          </div>
          {onLeaveOut && (
            <Button size="sm" variant="outline" className={cn(rowButtonClass, 'max-sm:w-full')} aria-label={`Leave out work by ${entry.supplier.name} ranked ${entry.rank}${category ? ` in ${category}` : ''}`} disabled={busy} onClick={() => onLeaveOut(entry)}>Leave out</Button>
          )}
        </li>
      ))}
    </ol>
  )
}

/**
 * "Best of the month" (owner request 2026-12-24): public work ranked by the appreciations members gave it in one
 * Manila month. Live preview with real counts; leave a photo out, publish once the month has ended, then share.
 */
export function AdminBestOfMonthPage() {
  usePageTitle('Best of the month')
  const client = useQueryClient()
  const { params, change } = useListParams()
  const asked = params.get('month') ?? ''
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : manilaMonth(-1)
  const [publishing, setPublishing] = useState(false)
  // The change that waits for a reason: one work to leave out, or the whole month to unpublish.
  const [asking, setAsking] = useState<RankingEntry | 'unpublish' | null>(null)
  const ranking = useQuery({ queryKey: monthlyRankingKey(month), queryFn: () => getMonthlyRanking(month) })
  const update = (data: MonthlyRanking) => {
    client.setQueryData(monthlyRankingKey(data.month), data) // the saved month, not the one picked since
    // The recap kit names the published winners.
    void client.invalidateQueries({ queryKey: monthlyRecapKey(data.month) })
  }
  const restore = useMutation({ mutationFn: (id: string) => restoreWork(month, id), onSuccess: (data) => { update(data); toast('The work counts again.') } })
  const publish = useMutation({ mutationFn: () => publishRanking(month), onSuccess: (data) => { update(data); toast(`${data.title} is published.`) } })
  const decide = useMutation({
    mutationFn: ({ target, reason }: { target: RankingEntry | 'unpublish'; reason: string }) => target === 'unpublish' ? unpublishRanking(month, reason) : leaveOut(month, target.id, reason),
    onSuccess: (data, { target }) => {
      setAsking(null)
      update(data)
      toast(target === 'unpublish' ? `${data.title} is not public anymore.` : `Work by ${target.supplier.name} is left out.`)
    },
  })
  const data = ranking.data
  const draft = data?.status === 'draft'
  const busy = restore.isPending || publish.isPending || decide.isPending
  const ask = (target: RankingEntry | 'unpublish') => { decide.reset(); setAsking(target) }

  return (
    <AdminPage
      title="Best of the month"
      intro="Public work ranked by the appreciations foreventsPh members gave it during one month (Philippine time), at most two works per supplier. Rankings are never sold and never change search or feed order."
    >
      <FilterBar>
        <FilterField label="Month">
          <Input type="month" value={month} max={manilaMonth(0)} required onChange={(event) => { if (event.target.value) { restore.reset(); publish.reset(); change({ month: event.target.value }, { replace: true }) } }} className="h-11" />
        </FilterField>
      </FilterBar>
      {restore.isError && <FormAlert error={toApiError(restore.error)} />}
      {publish.isError && <FormAlert error={toApiError(publish.error)} />}
      {ranking.isPending && <SkeletonRows label="Loading ranking…" rows={5} avatar action />}
      {ranking.isError && <FormAlert error={toApiError(ranking.error)} onRetry={() => void ranking.refetch()} />}
      {data && (
        <>
          <section aria-label="Status" className="grid gap-3 rounded-lg border border-border p-4 sm:p-5">
            <p className="font-semibold">{data.title} · {draft ? 'Not published' : 'Published'}</p>
            {draft && !data.month_ended && <p className="text-sm text-muted-foreground">This month has not ended yet. This is a live preview; you can publish it after the month ends.</p>}
            {!draft && <p className="text-sm text-muted-foreground">The list is frozen. Unpublish to change it. The suppliers on it are told why, and told again when you publish the corrected list.</p>}
            <div className="flex flex-wrap gap-2">
              {draft ? (
                <Button className="h-11" disabled={busy || !data.month_ended || data.entries.length === 0} onClick={() => setPublishing(true)}>{publish.isPending ? 'Publishing…' : 'Publish'}</Button>
              ) : (
                <>
                  <Button variant="outline" className="h-11" onClick={() => void copy(data.share_url ?? data.public_url!, 'Link copied')}>Copy link</Button>
                  <Button asChild variant="outline" className="h-11">
                    <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(data.share_url ?? data.public_url!)}`} target="_blank" rel="noopener noreferrer">Share on Facebook</a>
                  </Button>
                  <Button asChild variant="outline" className="h-11"><a href={`${data.image_url}&download=1`} download>Download image</a></Button>
                  <Button asChild variant="outline" className="h-11"><a href={`${data.square_image_url}&download=1`} download>Download square image</a></Button>
                  <Button asChild variant="outline" className="h-11"><a href={data.public_url!} target="_blank" rel="noopener noreferrer">View page</a></Button>
                  <Button variant="outline" className="h-11" disabled={busy} onClick={() => ask('unpublish')}>Unpublish</Button>
                </>
              )}
            </div>
            </section>

          {data.entries.length === 0 ? (
            <EmptyState>No public work was appreciated in {data.label}.</EmptyState>
          ) : (
            <Places title={`${data.title} ranking`} entries={data.entries} onLeaveOut={draft ? ask : undefined} busy={busy} />
          )}

          {data.categories.length > 0 && (
            <section aria-labelledby="by-category" className="grid grid-cols-1 gap-4">
              <div>
                <h2 id="by-category" className="font-semibold">By category</h2>
                <p className="text-sm text-muted-foreground">The top three suppliers of each category, one work each. A category with appreciated work from fewer than three suppliers has no list. A work you leave out counts in no list.</p>
              </div>
              {data.categories.map((category) => (
                <div key={category.slug} className="grid grid-cols-1 gap-2">
                  <h3 className="text-sm font-semibold">{category.name}</h3>
                  <Places title={`${data.title} ranking, ${category.name}`} entries={category.entries} category={category.name} onLeaveOut={draft ? ask : undefined} busy={busy} />
                </div>
              ))}
            </section>
          )}

          <MonthlyRecap month={month} />

          {data.excluded.length > 0 && (
            <section aria-labelledby="excluded-heading" className="grid grid-cols-1 gap-2">
              <h2 id="excluded-heading" className="font-semibold">Left out</h2>
              <ul className="grid grid-cols-1 gap-2">
                {data.excluded.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
                    <span className="min-w-0 truncate">{item.supplier ?? 'Supplier'} · {item.caption || 'No caption'}</span>
                    {draft && <Button size="sm" variant="outline" className={rowButtonClass} aria-label={`Restore work by ${item.supplier ?? 'this supplier'}`} disabled={busy} onClick={() => restore.mutate(item.id)}>Restore</Button>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <ConfirmDialog
        open={publishing}
        isSafe
        title={`Publish ${data?.title ?? 'this month'}?`}
        description="The page becomes public and the list is frozen. Every supplier on it is told. To change it later you must unpublish it, with a reason they read."
        confirmLabel="Publish"
        onConfirm={() => { setPublishing(false); publish.mutate() }}
        onClose={() => setPublishing(false)}
      />
      <ReasonDialog
        open={asking !== null}
        title={asking === 'unpublish' ? 'Unpublish this month' : 'Leave this work out'}
        description={asking === 'unpublish'
          ? 'The public page goes away until you publish again. Every supplier on the list is told, and reads this reason, so do not name a business or who reported it.'
          : `This work by ${asking?.supplier.name ?? ''} does not count for this month's list. The supplier is told, and reads this reason, so do not name who reported it.`}
        label="Reason"
        maxLength={500}
        confirmLabel={asking === 'unpublish' ? 'Unpublish' : 'Leave out'}
        destructive
        pending={decide.isPending}
        error={decide.isError ? toApiError(decide.error) : null}
        onConfirm={(reason) => asking && decide.mutate({ target: asking, reason })}
        onClose={() => setAsking(null)}
      />
    </AdminPage>
  )
}

export default AdminBestOfMonthPage
