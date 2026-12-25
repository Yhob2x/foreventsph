import { ChevronDownIcon, ChevronUpIcon, CloseIcon } from 'dafyn'
import { useState } from 'react'
import type { Business } from '@/lib/supplier/api'

/**
 * Floating profile checklist (Behance pattern, UI_UX_GUIDELINES §11.1). Uses the API's
 * completeness score and missing items, so it never shows invented progress. Starts closed, so it
 * doesn't cover the work. Hidden when complete. Below lg it sits in the page flow, so it never covers content on phones.
 */
export function ProfileChecklist({ completeness, onItem }: { completeness: Business['completeness']; onItem: (key: string) => void }) {
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  if (dismissed || completeness.missing.length === 0) return null

  // At 100% only details that do not count toward the score are left, so do not say "100% done, 1 left".
  const { score, missing } = completeness
  const left = score < 100 ? `${score}% done, ${missing.length} left` : `Profile complete. ${missing.length === 1 ? '1 optional detail' : `${missing.length} optional details`} left`
  const r = 18
  const circumference = 2 * Math.PI * r
  return (
    <section aria-labelledby="checklist-heading" className="mt-6 w-full rounded-lg border border-border bg-white p-4 shadow-sm lg:fixed lg:right-4 lg:bottom-4 lg:z-40 lg:mt-0 lg:w-[22rem]">
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 44 44" className="size-12 shrink-0 -rotate-90" role="img" aria-label={`Profile ${score}% complete`}>
          <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" className="stroke-muted" />
          <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-brand"
            strokeDasharray={circumference} strokeDashoffset={circumference * (1 - score / 100)} />
        </svg>
        <div className="min-w-0 flex-1">
          <h2 id="checklist-heading" className="font-semibold">Profile checklist</h2>
          <p className="text-sm text-muted-foreground">{left}</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? 'Collapse checklist' : 'Expand checklist'} className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          {open ? <ChevronDownIcon aria-hidden="true" className="size-4" /> : <ChevronUpIcon aria-hidden="true" className="size-4" />}
        </button>
        <button type="button" onClick={() => setDismissed(true)} aria-label="Hide checklist" className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          <CloseIcon aria-hidden="true" className="size-4" />
        </button>
      </div>
      {open && (
        <ul className="mt-3 grid gap-1 border-t border-border pt-3">
          {missing.map((item) => (
            <li key={item.key}>
              <button type="button" onClick={() => onItem(item.key)} className="min-h-11 w-full rounded px-2 py-1.5 text-left text-sm text-brand-strong hover:bg-accent">
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
