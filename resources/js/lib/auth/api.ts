import { z } from 'zod'
import { api, API_BASE, ApiError, ensureCsrfCookie, toApiError } from '@/lib/api'

/** Mirrors App\Http\Resources\MeResource. */
export const meSchema = z.object({
  id: z.string().length(26),
  name: z.string(),
  email: z.string(),
  email_verified: z.boolean(),
  mobile_number: z.string().nullable().default(null),
  interests: z.array(z.string()).default([]),
  roles: z.array(z.string()),
  /** Sent for admins only. */
  permissions: z.array(z.string()).default([]),
  suppliers: z.array(
    z.object({
      id: z.string().length(26),
      name: z.string(),
      slug: z.string(),
      status: z.string(),
      role: z.string(),
      /** An editor over the plan's team size: can look, not change (BR-032). */
      read_only: z.boolean().optional(),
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

export type GoogleSignInInput = {
  credential: string
  account_type?: 'customer' | 'supplier'
  business_name?: string
  accept_terms?: boolean
}

/** Supplier (ADR-0004) and customer (ADR-0006) sign-in and sign-up with a Google ID token. */
export async function googleSignIn(input: GoogleSignInInput): Promise<Me> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/auth/google', input), meEnvelope)).data
}

/** Laravel Fortify's sign-in routes live at the app root, not under /api/v1 (ADR-0007). */
const fortify = { baseURL: '/' }

/** Null when the password was right and the account also needs a code: `submitSignInCode` finishes the sign-in. */
export async function login(input: { email: string; password: string }): Promise<Me | null> {
  await ensureCsrfCookie()
  const result = await call(() => api.post('/login', input, fortify), z.union([meEnvelope, z.object({ two_factor: z.literal(true) })]))
  return 'data' in result ? result.data : null
}

/** A code from the authenticator app, or a recovery code. */
export async function submitSignInCode(code: string): Promise<Me> {
  return (await call(() => api.post('/two-factor-challenge', { code }, fortify), meEnvelope)).data
}

export async function startTwoFactorSetup(): Promise<{ secret: string; qr_svg: string }> {
  return (await call(() => api.post('/admin/two-factor'), z.object({ data: z.object({ secret: z.string(), qr_svg: z.string() }) }))).data
}

/** Turns it on and returns the recovery codes, which are never sent again. */
export async function confirmTwoFactorSetup(code: string): Promise<string[]> {
  return (await call(() => api.post('/admin/two-factor/confirm', { code }), z.object({ data: z.object({ recovery_codes: z.array(z.string()) }) }))).data.recovery_codes
}

export async function logout(): Promise<void> {
  try {
    await api.post('/logout', undefined, fortify)
  } catch (error) {
    const failure = toApiError(error)
    // 401 and 419: the session was already over.
    if (failure.status !== 401 && failure.status !== 419) throw failure
  }
}

/** The signed-in user's own profile (REQ-M15-02). */
export async function updateAccount(input: { name: string; mobile_number: string | null }): Promise<Me> {
  return (await call(() => api.patch('/me', input), meEnvelope)).data
}

/** Replaces the categories the user follows (onboarding topics). */
export async function setInterests(categories: string[]): Promise<Me> {
  return (await call(() => api.put('/me/interests', { categories }), meEnvelope)).data
}

/** Everything the account holds, as JSON, for the "Download my data" button. */
export async function exportAccount(): Promise<unknown> {
  return (await call(() => api.get('/me/export'), z.object({ data: z.unknown() }))).data
}

/** Deactivates the account now; the API anonymizes it after 30 days. */
export async function deleteAccount(): Promise<void> {
  try {
    await api.delete('/me', { data: { confirm: true } })
  } catch (error) {
    throw toApiError(error)
  }
}

export async function requestPasswordReset(email: string): Promise<string> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/forgot-password', { email }, fortify), messageSchema)).message
}

export async function resetPassword(input: {
  token: string
  email: string
  password: string
  password_confirmation: string
}): Promise<string> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/reset-password', input, fortify), messageSchema)).message
}

export async function resendVerificationEmail(): Promise<string> {
  await ensureCsrfCookie()
  return (await call(() => api.post('/auth/email/verification-notification'), messageSchema)).message
}

const VERIFY_PREFIX = `${window.location.origin}${API_BASE}/auth/email/verify/`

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
