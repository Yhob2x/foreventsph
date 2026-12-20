import { z } from 'zod'

/**
 * Public, build-time configuration. Everything here ships to the browser,
 * so it must never contain secrets (see .env.example).
 */
const envSchema = z.object({
  VITE_API_BASE_URL: z.url().default('http://localhost:8000/api/v1'),
  VITE_API_ORIGIN: z.url().default('http://localhost:8000'),
  VITE_APP_NAME: z.literal('foreventsPh').default('foreventsPh'),
  // Google Identity Services client id (supplier sign-in, ADR-0004). Public, not a secret.
  VITE_GOOGLE_CLIENT_ID: z.string().default(''),
})

export type AppEnv = z.infer<typeof envSchema>

export function parseEnv(source: Record<string, unknown>): AppEnv {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid frontend environment configuration: ${z.prettifyError(result.error)}`)
  }
  return result.data
}

export const env = parseEnv(import.meta.env)
