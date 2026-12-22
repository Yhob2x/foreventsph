import { cn } from '@/lib/utils'
import type { AttributeDefinition, Specs } from '@/lib/supplier/attributes-api'

/** Choice chip for category details and album tags (WP-2.12/2.13). */
export const chip = (on: boolean) => cn(
  'min-h-11 rounded-full border px-4 text-sm font-semibold',
  on ? 'border-foreground bg-foreground text-white' : 'border-border bg-white hover:border-foreground',
)

/** Only keys the category still defines, without empty values (what the API stores, WP-2.13). */
export function specsFor(definitions: AttributeDefinition[], value: Specs): Specs {
  return Object.fromEntries(definitions
    .map((field) => [field.key, value[field.key] ?? null] as const)
    .filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)))
}
