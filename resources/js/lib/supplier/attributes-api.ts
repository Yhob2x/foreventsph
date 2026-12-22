import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Services\Suppliers\SupplierAttributeService::forEditor (WP-2.12). */
const attributeSchema = z.object({
  key: z.string(),
  label: z.string(),
  value_type: z.enum(['single', 'multi', 'integer', 'boolean']),
  unit: z.string().nullable(),
  options: z.array(z.object({ key: z.string(), label: z.string() })),
  value: z.union([z.string(), z.array(z.string()), z.number(), z.boolean(), z.null()]),
})
const categoryDetailsSchema = z.object({
  slug: z.string(),
  name: z.string(),
  presentation: z.string(),
  is_primary: z.boolean(),
  attributes: z.array(attributeSchema),
})

export type CategoryAttributeField = z.infer<typeof attributeSchema>
export type CategoryDetails = z.infer<typeof categoryDetailsSchema>
export type AttributeValue = CategoryAttributeField['value']

export const attributesKey = (id: string) => ['supplier', 'business', id, 'attributes'] as const

const url = (id: string) => `/supplier/businesses/${encodeURIComponent(id)}/attributes`
const parse = (body: unknown) => z.object({ data: z.array(categoryDetailsSchema) }).parse(body).data

export async function getAttributes(id: string): Promise<CategoryDetails[]> {
  try {
    return parse((await api.get(url(id))).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Replaces one category's details; keys left out are cleared. */
export async function replaceAttributes(id: string, category: string, values: Record<string, AttributeValue>): Promise<CategoryDetails[]> {
  try {
    return parse((await api.put(url(id), { category, values })).data)
  } catch (error) {
    throw toApiError(error)
  }
}
