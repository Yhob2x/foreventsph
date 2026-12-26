import { humanize } from '@/lib/admin/format'
import { cn } from '@/lib/utils'

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const TONE_CLASS: Record<Tone, string> = {
  success: 'border-success/30 bg-success/5 text-success',
  warning: 'border-warning/30 bg-warning/5 text-warning',
  danger: 'border-destructive/30 bg-destructive/5 text-destructive',
  info: 'border-info/30 bg-info/5 text-info',
  neutral: 'border-border bg-background text-muted-foreground',
}
/** Supplier, verification, report and event request states; anything else is neutral. */
const STATUS_TONE: Record<string, Tone> = {
  published: 'success', active: 'success', verified: 'success', approved: 'success', earned: 'success',
  pending: 'warning', pending_review: 'warning', needs_info: 'warning', submitted: 'warning', in_review: 'warning',
  rejected: 'danger', suspended: 'danger', revoked: 'danger', rejected_spam: 'danger', removed: 'danger',
  open: 'info', matching: 'info',
  // Support tickets (WP-9.18).
  new: 'info', in_progress: 'info', waiting_for_customer: 'neutral', waiting_for_admin: 'warning', resolved: 'success', high: 'warning', urgent: 'danger',
  scheduled: 'info',
}

/** Text first, color second: the word carries the meaning (WCAG 1.4.1). */
export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={cn('inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap', TONE_CLASS[STATUS_TONE[status] ?? 'neutral'])}>
      {label ?? humanize(status)}
    </span>
  )
}

export function StatusBadge({ active }: { active: boolean }) {
  return <StatusPill status={active ? 'published' : 'inactive'} label={active ? 'Active' : 'Inactive'} />
}
