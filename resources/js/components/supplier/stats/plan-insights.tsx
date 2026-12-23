import type { SupplierStats } from '@/lib/supplier/stats-api'

/** The 5 most viewed photos and videos (R9, standard+). Item views are kept as all-time totals only, so say so. */
export function TopWork({ items }: { items: NonNullable<SupplierStats['top_work']> }) {
  return (
    <section aria-labelledby="top-work-heading">
      <h4 id="top-work-heading" className="text-sm font-medium">Top work <span className="font-normal text-muted-foreground">· All time</span></h4>
      {items.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No data yet</p> : (
        <table className="mt-2 w-full text-left text-sm tabular-nums">
          <thead className="text-muted-foreground">
            <tr><th scope="col" className="py-1 font-normal">Photo or video</th><th scope="col" className="py-1 text-right font-normal">Views</th><th scope="col" className="py-1 text-right font-normal">Appreciations</th></tr>
          </thead>
          <tbody className="divide-y divide-border border-y border-border">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="max-w-0 truncate py-2 pr-3">{item.caption ?? <span className="text-muted-foreground">No caption</span>}</td>
                <td className="py-2 text-right">{item.views.toLocaleString('en-PH')}</td>
                <td className="py-2 text-right">{item.appreciations.toLocaleString('en-PH')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Inquiries in the period per package the customer picked (R9, standard+). */
export function InquiriesByPackage({ rows }: { rows: NonNullable<SupplierStats['inquiries_by_package']> }) {
  return (
    <section aria-labelledby="by-package-heading">
      <h4 id="by-package-heading" className="text-sm font-medium">Inquiries per package</h4>
      {rows.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No data yet</p> : (
        <dl className="mt-2 divide-y divide-border border-y border-border text-sm">
          {rows.map((row) => (
            <div key={row.package ?? ''} className="flex justify-between gap-3 py-2">
              <dt className={row.package === null ? 'text-muted-foreground' : undefined}>{row.package ?? 'No package chosen'}</dt>
              <dd className="tabular-nums">{row.inquiries.toLocaleString('en-PH')}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
