/**
 * The requests behind `api` (lib/api.ts). XMLHttpRequest, because fetch cannot report upload progress. Small on purpose:
 * every visitor downloads it before the first page shows.
 */
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

export type RequestOptions = {
  params?: unknown
  /** Milliseconds for the whole request. */
  timeout?: number
  signal?: AbortSignal
  responseType?: 'blob'
  onUploadProgress?: (event: { progress: number | undefined }) => void
  validateStatus?: (status: number) => boolean
}
export type RequestConfig = RequestOptions & { method: Method; url: string; data?: unknown }

export type HttpResponse = { status: number; data: unknown; headers: Record<string, string> }

/** A refused request has a `response`; one that never got an answer (offline, too slow, cancelled) has none. */
export class HttpError extends Error {
  readonly response?: HttpResponse

  constructor(message: string, response?: HttpResponse) {
    super(message)
    this.name = 'HttpError'
    this.response = response
  }
}

function withQuery(url: string, params: unknown) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params ?? {})) {
    if (Array.isArray(value)) value.forEach((item) => query.append(`${key}[]`, String(item)))
    else if (value !== undefined && value !== null) query.append(key, String(value))
  }
  return query.size > 0 ? `${url}?${query}` : url
}

function readHeaders(xhr: XMLHttpRequest) {
  return Object.fromEntries(xhr.getAllResponseHeaders().trim().split(/\r?\n/).filter(Boolean).map((line) => {
    const colon = line.indexOf(':')
    return [line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]
  }))
}

function readBody(xhr: XMLHttpRequest, blob: boolean): unknown {
  if (blob) return xhr.response
  try {
    return JSON.parse(xhr.responseText)
  } catch {
    return xhr.responseText // an empty answer, or an error page from the web server
  }
}

export function send({ method, url, data, params, timeout = 15_000, signal, responseType, onUploadProgress, validateStatus }: RequestConfig): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    const fail = (message: string) => () => reject(new HttpError(message))
    if (signal?.aborted) return fail('Cancelled')()

    xhr.open(method.toUpperCase(), withQuery(url, params))
    xhr.withCredentials = true // must match the page's preload links (app.blade.php)
    xhr.timeout = timeout
    if (responseType) xhr.responseType = responseType
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest')
    const token = /(?:^|; )XSRF-TOKEN=([^;]+)/.exec(document.cookie)?.[1]
    if (token) xhr.setRequestHeader('X-XSRF-TOKEN', decodeURIComponent(token))
    // For a form the browser sets the type itself, with its boundary.
    const json = data !== undefined && !(data instanceof FormData)
    if (json) xhr.setRequestHeader('Content-Type', 'application/json')

    if (onUploadProgress) xhr.upload.onprogress = (event) => onUploadProgress({ progress: event.lengthComputable ? event.loaded / event.total : undefined })
    xhr.onerror = fail('Network Error')
    xhr.ontimeout = fail('Timeout')
    xhr.onabort = fail('Cancelled')
    xhr.onload = () => {
      const response = { status: xhr.status, data: readBody(xhr, responseType === 'blob'), headers: readHeaders(xhr) }
      const ok = validateStatus ? validateStatus(xhr.status) : xhr.status >= 200 && xhr.status < 300
      if (ok) resolve(response)
      else reject(new HttpError(`Request failed with status ${xhr.status}`, response))
    }
    xhr.onloadend = () => signal?.removeEventListener('abort', abort)
    signal?.addEventListener('abort', abort)
    xhr.send(json ? JSON.stringify(data) : (data as FormData | undefined) ?? null)
  })
}
