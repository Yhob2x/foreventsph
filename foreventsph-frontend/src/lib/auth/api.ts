import { z } from 'zod'
import { api, ApiError, ensureCsrfCookie, toApiError } from '@/lib/api'
import { env } from '@/lib/env'

/** Mirrors App\Http\Resources\MeResource. */
export const meSchema = z.object({
  id: z.string().length(26),
  name: z.string(),
  email: z.string(),
  email_verified: z.boolean(),
  roles: z.array(z.string()),
  suppliers: z.array(
    z.object({
      id: z.string().length(26),
      name: z.string(),
      slug: z.string(),
      status: z.string(),
      role: z.string(),
    }),
  ),
})

export type Me = z.infer<typeof meSchema>

const meEnvelope = z.object({ data: meSchema })
const messageSchema = z.object({ message: z.string() })

export const meQueryKey = ['auth', 'me'] as const

async function call<T>(request: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    const response = await request()
    return schema.parse(response.data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** The signed-in user, or null for guests (401). */
export async function fetchMe(): Promise<Me | null> {
  try {
    return (await call(() => api.get('/me'), meEnvelope)).data
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export type RegisterInput = {
  name: string
  email: string
  password: string
  password_confirmation: string
  business_name: string
  accept_terms: boolean
}

export async function registerSupplier(input: RegisterInput): Promise<Me> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/auth/register', { ...input, account_type: 'supplier' }), meEnvelope)).data
}

export async function login(input: { email: string; password: string; remember: boolean }): Promise<Me> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/auth/login', input), meEnvelope)).data
}

export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout')
  } catch (error) {
    throw toApiError(error)
  }
}

export async function requestPasswordReset(email: string): Promise<string> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/auth/forgot-password', { email }), messageSchema)).message
}

export async function resetPassword(input: {
  token: string
  email: string
  password: string
  password_confirmation: string
}): Promise<string> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/auth/reset-password', input), messageSchema)).message
}

export async function resendVerificationEmail(): Promise<string> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/auth/email/verification-notification'), messageSchema)).message
}

const VERIFY_PREFIX = `${env.VITE_API_BASE_URL}/auth/email/verify/`

/**
 * Only signed verification links that point at our own API are followed, so a crafted
 * link cannot make the browser send credentialed requests elsewhere.
 */
export function isTrustedVerifyUrl(url: string | null): url is string {
  return typeof url === 'string' && url.startsWith(VERIFY_PREFIX) && !url.includes('..')
}

export async function verifyEmail(verifyUrl: string): Promise<{ message: string; already_verified: boolean }> {
  if (!isTrustedVerifyUrl(verifyUrl)) {
    throw new ApiError({ message: 'This verification link is not valid.', status: 400, code: 'INVALID_LINK' })
  }
  return call(
    () => api.get(verifyUrl, { baseURL: undefined }),
    z.object({ message: z.string(), already_verified: z.boolean() }),
  )
}
