import { Link } from '@inertiajs/react'
import { ProfileNav } from '@/components/profile/profile-layout'
import { tabClass } from '@/components/profile/tab-class'
import { useNewCounts, waiting } from '@/components/supplier/new-counts'
import { cn } from '@/lib/utils'

export type InboxPage = 'inquiries' | 'leads' | 'jobs' | 'quotations'

const PAGES: { key: InboxPage; label: string; path: string }[] = [
  { key: 'inquiries', label: 'Inquiries', path: '/inquiries' },
  { key: 'leads', label: 'Leads', path: '/leads' },
  { key: 'jobs', label: 'Open jobs', path: '/leads?view=jobs' },
  { key: 'quotations', label: 'Quotations', path: '/inquiries?view=quotations' },
]

/** The pages of the Inquiries tab (WP-9.21): everything about customers in one place. The addresses are the old ones, so notices still open. */
export function InboxNav({ business, page }: { business: { id: string; slug: string }; page: InboxPage }) {
  const counts = useNewCounts(business.id)
  const fresh: Partial<Record<InboxPage, number>> = { inquiries: waiting(counts.inquiries.data), leads: waiting(counts.leads.data) }
  return (
    <ProfileNav label="Customers" className="mb-6 gap-5">
      {PAGES.map(({ key, label, path }) => {
        const count = fresh[key] ?? 0
        return (
          <Link key={key} href={`/supplier/${business.slug}${path}`} aria-current={key === page ? 'page' : undefined} aria-label={count > 0 ? `${label}, ${count} waiting` : undefined} className={cn(tabClass(key === page), 'text-sm')}>
            {label}
            {count > 0 && <>{' '}<span aria-hidden="true" className="ml-0.5 rounded-full bg-muted px-1.5 text-xs font-semibold text-foreground tabular-nums">{count > 99 ? '99+' : count}</span></>}
          </Link>
        )
      })}
    </ProfileNav>
  )
}
