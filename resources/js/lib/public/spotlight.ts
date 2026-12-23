import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { supplierSchema } from '@/lib/public/discovery'

const spotlightSchema = z.object({ data: z.array(z.object({ kind: z.string(), label: z.string(), supplier: supplierSchema })) })
export type SpotlightPick = z.infer<typeof spotlightSchema>['data'][number]

/** Editor's picks (recognition audit R-3): chosen by the team, never paid for. Own module so tests can stub it once. */
export async function getSpotlight(): Promise<SpotlightPick[]> {
  try {
    return spotlightSchema.parse((await api.get('/spotlight')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}
