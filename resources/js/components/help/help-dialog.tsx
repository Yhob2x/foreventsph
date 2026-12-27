import { usePage } from '@inertiajs/react'
import { useEffect, useState } from 'react'
import { later } from '@/components/later'
import { onOpenHelp, openHelp } from '@/lib/help'

const HelpWindow = later(() => import('@/components/help/help-window').then((module) => module.HelpWindow), () => null)

/** One per layout. Opened from anywhere with `openHelp`. */
export function HelpDialog() {
  const [open, setOpen] = useState(false)
  useEffect(() => onOpenHelp(() => setOpen(true)), [])
  return <HelpWindow open={open} onOpenChange={setOpen} />
}

/** Opens Help. Tells a visitor, who has no notifications, that an answer came in. */
export function HelpButton({ className }: { className?: string }) {
  const { helpAnswered } = usePage<{ helpAnswered?: boolean }>().props
  return (
    <button type="button" aria-haspopup="dialog" onClick={openHelp} className={className}>
      Help{helpAnswered && <span className="ml-1.5 rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">1 answer</span>}
    </button>
  )
}
