import type { Business } from '@/lib/supplier/api'

/** What is still missing before the profile can be submitted (REQ-M09-05). */
export function CompletenessPanel({ completeness }: { completeness: Business['completeness'] }) {
  return (
    <section aria-labelledby="completeness-heading" className="rounded-lg border border-border p-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="completeness-heading" className="font-medium">
          Profile completeness
        </h2>
        <span className="text-2xl font-semibold tabular-nums">{completeness.score}%</span>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={completeness.score}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${completeness.score}%` }} />
      </div>
      {completeness.missing.length > 0 ? (
        <>
          <p className="mt-4 text-sm text-muted-foreground">Still to do:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {completeness.missing.map((item) => (
              <li key={item.key}>{item.label}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-4 text-sm">Everything on this page is filled in.</p>
      )}
    </section>
  )
}
