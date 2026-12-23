import { useId, useState } from 'react'
import { fieldClass } from '@/components/supplier/field-class'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { PromoContent } from '@/lib/supplier/promo-api'
import { discountProblem, discountTexts, manilaToday, NO_DISCOUNT, OCCASIONS, type Discount } from '@/lib/supplier/promo-discount'
import { cn } from '@/lib/utils'

/** Writes a discount, for example for a season, into the texts of the design. */
export function PromoDiscount({ hasPrice, onAdd }: { hasPrice: boolean; onAdd: (texts: Partial<PromoContent>) => void }) {
  const id = useId()
  const [discount, setDiscount] = useState(NO_DISCOUNT)
  const [problem, setProblem] = useState<string | null>(null)
  const set = (changes: Partial<Discount>) => {
    setProblem(null)
    setDiscount((all) => ({ ...all, ...changes }))
  }
  const add = () => {
    const wrong = discountProblem(discount)
    setProblem(wrong)
    if (!wrong) onAdd(discountTexts(discount, hasPrice))
  }

  return (
    <details className="rounded-lg border border-border px-4">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium before:mr-2 before:content-['+'] [[open]>&]:before:content-['−']">Add a discount or seasonal promo</summary>
      <div className="grid gap-4 pt-1 pb-4 sm:grid-cols-2">
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor={`${id}-occasion`}>Occasion (optional)</Label>
          <Input id={`${id}-occasion`} list={`${id}-occasions`} maxLength={40} autoComplete="off" placeholder="Choose one or type your own" value={discount.occasion} onChange={(event) => set({ occasion: event.target.value })} />
          <datalist id={`${id}-occasions`}>{OCCASIONS.map((name) => <option key={name} value={name} />)}</datalist>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-kind`}>Discount type</Label>
          <select id={`${id}-kind`} value={discount.kind} onChange={(event) => set({ kind: event.target.value as Discount['kind'] })} className={cn(fieldClass, 'h-11')}>
            <option value="percent">Percent off (%)</option>
            <option value="peso">Pesos off (₱)</option>
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-amount`}>Discount</Label>
          <Input id={`${id}-amount`} inputMode="decimal" maxLength={15} placeholder={discount.kind === 'percent' ? '20' : '500'} value={discount.amount} onChange={(event) => set({ amount: event.target.value })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-regular`}>Regular price (optional)</Label>
          <Input id={`${id}-regular`} inputMode="decimal" maxLength={15} placeholder="10,000" value={discount.regular} onChange={(event) => set({ regular: event.target.value })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-until`}>Last day (optional)</Label>
          <Input id={`${id}-until`} type="date" min={manilaToday()} value={discount.until} onChange={(event) => set({ until: event.target.value })} />
        </div>
        <div className="grid justify-items-start gap-2 sm:col-span-2">
          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          <Button type="button" variant="outline" size="lg" onClick={add}>Add discount</Button>
          <p className="text-xs text-muted-foreground">This replaces the headline{hasPrice ? ', short line and price' : ' and short line'} below. You can still change them. Use your real regular price.</p>
        </div>
      </div>
    </details>
  )
}
