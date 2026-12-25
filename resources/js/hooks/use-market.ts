import { usePage } from '@inertiajs/react'

/** Where foreventsPh is open, for public texts: the town's name while there is only one, then "Negros" (Location::marketName). */
export const useMarket = () => usePage<{ market?: string }>().props.market ?? 'Negros'
