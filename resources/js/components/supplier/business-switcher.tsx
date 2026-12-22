import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'

/** Shown only when the account manages more than one business. */
export function BusinessSwitcher() {
  const { businesses, active, select } = useActiveBusiness()
  if (businesses.length < 2 || !active) return null

  return (
    <div className="grid gap-2">
      <Label htmlFor="business-switcher">Business</Label>
      <select
        id="business-switcher"
        className="h-11 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        value={active.id}
        onChange={(event) => select(event.target.value)}
      >
        {businesses.map((business) => (
          <option key={business.id} value={business.id}>
            {business.name}
          </option>
        ))}
      </select>
    </div>
  )
}
