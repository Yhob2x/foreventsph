import { HttpError, send, type RequestConfig, type RequestOptions } from '@/lib/http'
import type { ApiErrorEnvelope } from '@/types/api'

/** Same-origin JSON endpoints of this Laravel app (ADR-0007). */
export const API_BASE = '/api/v1'

/** For requests with a photo or file: 50 MB takes minutes on mobile data. */
export const UPLOAD_TIMEOUT = 300_000

const fetchCsrfCookie = () => send({ method: 'get', url: '/sanctum/csrf-cookie' })

/** Fetches the CSRF cookie before the first state-changing request (login, forms). Pages already set it; it expires with the session. */
export async function ensureCsrfCookie() {
  if (!/(^|; )XSRF-TOKEN=./.test(document.cookie)) await fetchCsrfCookie()
}

/** `baseURL`: '' for an address outside the API, such as the sign-in routes. */
type Options = RequestOptions & { baseURL?: string }
// oxlint-disable-next-line no-explicit-any -- callers check the body with Zod
type Answer = Promise<{ data: any }>

async function request({ baseURL = API_BASE, ...config }: RequestConfig & { baseURL?: string }): Answer {
  const sent = { ...config, url: `${baseURL}${config.url}` }
  try {
    return await send(sent)
  } catch (error) {
    // 419: the cookie belongs to an older session. Renew it and send the request once more, never twice.
    if (!(error instanceof HttpError) || error.response?.status !== 419) throw error
    await fetchCsrfCookie()
    return send(sent)
  }
}

/**
 * The Laravel JSON API. Session cookie sign-in (Sanctum): the XSRF-TOKEN cookie goes back as the X-XSRF-TOKEN header,
 * and no tokens are stored in localStorage.
 */
export const api = {
  request,
  get: (url: string, options?: Options) => request({ ...options, method: 'get', url }),
  delete: (url: string, options?: Options & { data?: unknown }) => request({ ...options, method: 'delete', url }),
  post: (url: string, data?: unknown, options?: Options) => request({ ...options, method: 'post', url, data }),
  put: (url: string, data?: unknown, options?: Options) => request({ ...options, method: 'put', url, data }),
  patch: (url: string, data?: unknown, options?: Options) => request({ ...options, method: 'patch', url, data }),
}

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

  if (error instanceof HttpError) {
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
      requestId: body?.error?.requestId ?? error.response.headers['x-request-id'] ?? null,
    })
  }

  return new ApiError({ message: 'Unexpected error.', status: null, code: 'UNKNOWN_ERROR' })
}
