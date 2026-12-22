import { AdminLayout } from '@/layouts/admin-layout'
import { PublicLayout } from '@/layouts/public-layout'
import { SupplierLayout } from '@/layouts/supplier-layout'

/** Layout of each Inertia page: sign-in pages share the public layout; the signed-in areas have their own; onboarding has none. */
export function layoutFor(name: string) {
  if (name === 'supplier/welcome') return null
  if (name.startsWith('admin/') && name !== 'admin/login') return AdminLayout
  if (name.startsWith('supplier/') && name !== 'supplier/login') return SupplierLayout
  return PublicLayout
}
