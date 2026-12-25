import axios, { AxiosError } from 'axios'
import type { ApiErrorEnvelope } from '@/types/api'

/**
 * Shared Axios instance for the Laravel REST API.
 *
 * - withCredentials + withXSRFToken: Sanctum cookie-based SPA authentication
 *   (the XSRF-TOKEN cookie is sent back as the X-XSRF-TOKEN header).
 * - Accept: application/json so Laravel always answers with JSON errors.
 * - No tokens are stored in localStorage.
 */
/** Same-origin JSON endpoints of this Laravel app (ADR-0007). */
export const API_BASE = '/api/v1'

/** For requests with a photo or file: 50 MB takes minutes on mobile data. */
export const UPLOAD_TIMEOUT = 300_000

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  withXSRFToken: true,
  timeout: 15_000,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
})

const fetchCsrfCookie = () => axios.get('/sanctum/csrf-cookie', { withCredentials: true, timeout: 15_000, headers: { Accept: 'application/json' } })

/** Fetches the CSRF cookie before the first state-changing request (login, forms). Pages already set it; it expires with the session. */
export async function ensureCsrfCookie() {
  if (!/(^|; )XSRF-TOKEN=./.test(document.cookie)) await fetchCsrfCookie()
}

// 419: the cookie belongs to an older session. Renew it and send the request once more, outside `api`, so it is never repeated twice.
api.interceptors.response.use(undefined, async (error: unknown) => {
  if (!(error instanceof AxiosError) || error.response?.status !== 419 || !error.config) throw error
  await fetchCsrfCookie()
  return axios.request(error.config)
})

/** Normalized API error, mirroring the backend envelope { error: { code, message, details, requestId } }. */
export class ApiError extends Error {
  readonly status: number | null
  readonly code: string
  readonly details: unknown
  readonly requestId: string | null

  constructor(opts: { message: string; status: number | null; code: string; details?: unknown; requestId?: string | null }) {
    super(opts.message)
    this.name = 'ApiError'
    this.status = opts.status
    this.code = opts.code
    this.details = opts.details ?? null
    this.requestId = opts.requestId ?? null
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  if (error instanceof AxiosError) {
    if (!error.response) {
      return new ApiError({
        message: 'Cannot reach the foreventsPh server. Check your connection and try again.',
        status: null,
        code: 'NETWORK_ERROR',
      })
    }
    const body = error.response.data as ApiErrorEnvelope | undefined
    return new ApiError({
      message: body?.error?.message ?? 'The request could not be completed.',
      status: error.response.status,
      code: body?.error?.code ?? 'HTTP_ERROR',
      details: body?.error?.details,
      requestId: body?.error?.requestId ?? error.response.headers?.['x-request-id'] ?? null,
    })
  }

  return new ApiError({ message: 'Unexpected error.', status: null, code: 'UNKNOWN_ERROR' })
}
