import { ChevronDownIcon, ChevronUpIcon, CloseIcon } from 'dafyn'
import { useState } from 'react'
import type { Business } from '@/lib/supplier/api'

/**
 * Floating profile checklist (Behance pattern, UI_UX_GUIDELINES §11.1). Uses the API's
 * completeness score and missing items, so it never shows invented progress. Hidden when complete.
 */
export function ProfileChecklist({ completeness, onItem }: { completeness: Business['completeness']; onItem: (key: string) => void }) {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 640px)').matches)
  const [dismissed, setDismissed] = useState(false)
  if (dismissed || completeness.missing.length === 0) return null

  const r = 18
  const circumference = 2 * Math.PI * r
  return (
    <section aria-labelledby="checklist-heading" className="fixed right-4 bottom-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-border bg-white p-4 shadow-xl">
      <div className="flex items-start gap-3">
        <svg viewBox="0 0 44 44" className="size-12 shrink-0 -rotate-90" role="img" aria-label={`Profile ${completeness.score}% complete`}>
          <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" className="stroke-muted" />
          <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-brand"
            strokeDasharray={circumference} strokeDashoffset={circumference * (1 - completeness.score / 100)} />
        </svg>
        <div className="min-w-0 flex-1">
          <h2 id="checklist-heading" className="font-semibold">Profile checklist</h2>
          <p className="text-sm text-muted-foreground">{completeness.score}% done. Complete your profile so customers can find and trust you.</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? 'Collapse checklist' : 'Expand checklist'} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted">
          {open ? <ChevronDownIcon aria-hidden="true" className="size-4" /> : <ChevronUpIcon aria-hidden="true" className="size-4" />}
        </button>
        <button type="button" onClick={() => setDismissed(true)} aria-label="Hide checklist" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted">
          <CloseIcon aria-hidden="true" className="size-4" />
        </button>
      </div>
      {open && (
        <ul className="mt-3 grid gap-1 border-t border-border pt-3">
          {completeness.missing.map((item) => (
            <li key={item.key}>
              <button type="button" onClick={() => onItem(item.key)} className="w-full rounded px-2 py-1.5 text-left text-sm text-brand-strong hover:bg-accent">
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
