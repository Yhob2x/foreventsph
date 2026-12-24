import { CalendarPlusIcon } from 'dafyn'
import { router } from '@inertiajs/react'
import { useState } from 'react'
import type { AddToPlanTarget } from '@/components/planner/add-to-plan-dialog'
import { AddToPlanDialog } from '@/components/public/on-demand'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'

/** "Add to plan" on a profile (block) and in the photo viewer (rail). Guests sign in and come back. Hidden on the person's own business. */
export function AddToPlanButton({ target, variant, className }: { target: AddToPlanTarget; variant: 'block' | 'rail'; className?: string }) {
  const me = useMe()
  const [open, setOpen] = useState(false)
  const { slug } = target.supplier
  if (me.isLoading || me.data?.suppliers.some((own) => own.slug === slug)) return null
  const onClick = () => {
    if (me.data) return setOpen(true)
    router.visit(`/sign-in?redirect=${encodeURIComponent(`/suppliers/${slug}${target.photo ? `#photo-${target.photo}` : ''}`)}`, { replace: variant === 'rail' })
  }
  const dialog = open && <AddToPlanDialog target={target} replace={variant === 'rail'} onClose={() => setOpen(false)} />

  if (variant === 'block') return <><Button type="button" variant="outline" size="lg" className={className} onClick={onClick}><CalendarPlusIcon aria-hidden="true" /> Add to plan</Button>{dialog}</>
  return (
    <div className="flex flex-col items-center gap-1 text-xs font-semibold">
      <button type="button" aria-label="Add to plan" onClick={onClick} className="flex size-12 items-center justify-center rounded-full bg-white text-foreground transition-[transform,background-color] duration-100 hover:bg-white/90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <CalendarPlusIcon aria-hidden="true" />
      </button>
      <span aria-hidden="true">Add to plan</span>
      {dialog}
    </div>
  )
}
