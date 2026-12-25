export const NOT_ENOUGH = 'Not enough data'

/** One recorded figure inside a `<dl>`. Null means there is nothing to count or divide by, which is not a zero. */
export function StatTile({ label, value, detail }: { label: string; value: number | string | null; detail?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={value === null ? 'mt-1 text-base text-muted-foreground' : 'mt-1 text-2xl font-semibold tabular-nums'}>
        {value === null ? NOT_ENOUGH : typeof value === 'number' ? value.toLocaleString('en-PH') : value}
      </dd>
      {detail && <dd className="mt-1 text-sm text-muted-foreground">{detail}</dd>}
    </div>
  )
}
