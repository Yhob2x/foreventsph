import type { ComponentType, ReactNode } from 'react'
import { PublicLayout } from '@/layouts/public-layout'

type Layout = ComponentType<{ children: ReactNode }>

// Visitors never download the signed-in areas (FE-23).
const areas = {
  admin: () => import('@/layouts/admin-layout').then((module) => module.AdminLayout),
  supplier: () => import('@/layouts/supplier-layout').then((module) => module.SupplierLayout),
}
const loaded: Partial<Record<keyof typeof areas, Layout>> = {}

function areaOf(name: string): keyof typeof areas | null {
  // The admin area opens only after the second sign-in step is set up, so its menu would lead nowhere.
  if (name.startsWith('admin/') && name !== 'admin/login' && name !== 'admin/two-factor') return 'admin'
  // Invite links open for guests and customers too (audit R13).
  if (name.startsWith('supplier/') && name !== 'supplier/login' && name !== 'supplier/invite') return 'supplier'
  return null
}

/** Call before the page renders: `layoutFor` answers at once, and always with the same component, so a layout stays mounted. */
export async function loadLayout(name: string) {
  const area = name === 'supplier/welcome' ? null : areaOf(name)
  if (area) loaded[area] ??= await areas[area]()
}

/** Layout of each Inertia page: sign-in pages share the public layout; the signed-in areas have their own; onboarding has none. */
export function layoutFor(name: string): Layout | null {
  if (name === 'supplier/welcome') return null
  const area = areaOf(name)
  return area ? loaded[area]! : PublicLayout
}
