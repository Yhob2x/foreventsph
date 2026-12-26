import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { formatDate } from '@/lib/admin/format'
import { toApiError } from '@/lib/api'
import { getPromoConsent, promoConsentKey, setPromoConsent } from '@/lib/supplier/promo-consent-api'
import { toast } from '@/lib/toast'

/** The owner decides whether foreventsPh may show the business in its own social media posts (WP-9.19). Off until they agree. */
export function PromoConsentCard({ businessId }: { businessId: string }) {
  const client = useQueryClient()
  const query = useQuery({ queryKey: promoConsentKey(businessId), queryFn: () => getPromoConsent(businessId) })
  const change = useMutation({
    mutationFn: (agree: boolean) => setPromoConsent(businessId, agree),
    onSuccess: (saved) => {
      client.setQueryData(promoConsentKey(businessId), saved)
      toast(saved.agreed ? 'Thank you. foreventsPh may show your business in its posts.' : 'foreventsPh will not use your business in new posts.')
    },
  })
  const data = query.data
  return (
    <section aria-labelledby="posts-heading" className="mt-8">
      <h3 id="posts-heading" className="mb-3 text-lg font-medium">foreventsPh posts</h3>
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.isPending && <SkeletonPanel label="Loading…" />}
      {data && (
        <div className="grid gap-3 rounded-xl border border-border p-4 text-sm sm:p-6">
          <p>foreventsPh makes posts for its own Facebook page, like supplier spotlights and most viewed lists. Your business is in them only if you agree. It is free, and does not change your place in search or rankings.</p>
          <label className="flex min-h-11 items-start gap-3 py-2">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={change.isPending ? change.variables : data.agreed} disabled={!data.can_change || !data.text || change.isPending} onChange={(event) => change.mutate(event.target.checked)} />
            <span>{data.text ?? 'This is not available yet.'}</span>
          </label>
          {change.isError && <FormAlert error={toApiError(change.error)} />}
          <p className="text-muted-foreground">
            {data.agreed ? `You agreed on ${formatDate(data.agreed_at)}. If you stop, new posts leave you out. Ask us to remove a post that is already online.` : ''}
            {!data.can_change && ' Only the owner of the business can change this.'}
          </p>
        </div>
      )}
    </section>
  )
}
