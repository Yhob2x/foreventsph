import type { ReactNode } from 'react'
import type { HelpId } from '@/lib/help-topics'
import { cn } from '@/lib/utils'

/** From a page to its answer in Help (WP-9.34). A new tab, so nothing typed on the page is lost. */
export function HelpLink({ to, className, children }: { to: HelpId; className?: string; children: ReactNode }) {
  return (
    <a href={`/help#${to}`} target="_blank" rel="noreferrer" className={cn('inline-flex min-h-11 items-center text-sm font-medium text-brand-strong underline underline-offset-4', className)}>
      {children}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}
