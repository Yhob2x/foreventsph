import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, ensureCsrfCookie, toApiError } from '@/lib/api'
import { HttpError } from '@/lib/http'

const httpError = (status: number, data: unknown, headers: Record<string, string> = {}) => new HttpError('Request failed', { status, data, headers })

describe('toApiError', () => {
  it('maps the API error envelope', () => {
    const error = toApiError(
      httpError(422, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'The submitted data is invalid.',
          details: { email: ['Enter an email address.'] },
          requestId: 'req-123',
        },
      }),
    )

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(422)
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('The submitted data is invalid.')
    expect(error.details).toEqual({ email: ['Enter an email address.'] })
    expect(error.requestId).toBe('req-123')
  })

  it('falls back to a generic message and the X-Request-Id header when the body is not an envelope', () => {
    const error = toApiError(httpError(502, '<html>Bad gateway</html>', { 'x-request-id': 'hdr-456' }))

    expect(error.status).toBe(502)
    expect(error.code).toBe('HTTP_ERROR')
    expect(error.message).toBe('The request could not be completed.')
    expect(error.requestId).toBe('hdr-456')
  })

  it('reports network failures without a status', () => {
    const error = toApiError(new HttpError('Network Error'))

    expect(error.status).toBeNull()
    expect(error.code).toBe('NETWORK_ERROR')
    expect(error.message).toMatch(/Cannot reach the foreventsPh server/)
  })

  it('passes ApiError through and wraps unknown values', () => {
    const original = new ApiError({ message: 'x', status: 409, code: 'CONFLICT' })
    expect(toApiError(original)).toBe(original)
    expect(toApiError('boom').code).toBe('UNKNOWN_ERROR')
  })
})

/** Stands in for the browser's XMLHttpRequest: keeps what was sent and answers from `answers`; without one it stays open. */
type Answer = { status: number; body?: string; headers?: string } | 'network' | 'timeout'
let answers: Answer[] = []
let sent: FakeRequest[] = []
class FakeRequest {
  method = ''; url = ''; body: unknown; headers: Record<string, string> = {}
  withCredentials = false; timeout = 0; responseType = ''; status = 0; responseText = ''; response: unknown; received = ''
  upload: { onprogress?: (event: object) => void } = {}
  onload?: () => void; onerror?: () => void; ontimeout?: () => void; onabort?: () => void; onloadend?: () => void
  open(method: string, url: string) { this.method = method; this.url = url }
  setRequestHeader(name: string, value: string) { this.headers[name] = value }
  getAllResponseHeaders() { return this.received }
  abort() { this.onabort?.(); this.onloadend?.() }
  send(body: unknown) {
    this.body = body
    sent.push(this)
    const answer = answers.shift()
    if (!answer) return
    queueMicrotask(() => {
      if (answer === 'network') this.onerror?.()
      else if (answer === 'timeout') this.ontimeout?.()
      else {
        this.status = answer.status
        this.received = answer.headers ?? ''
        this.responseText = answer.body ?? ''
        this.response = new Blob([this.responseText])
        if (this.url.includes('csrf-cookie')) document.cookie = 'XSRF-TOKEN=new; path=/'
        this.onload?.()
      }
      this.onloadend?.()
    })
  }
}
const setCookie = (value: string, more = '') => { document.cookie = `XSRF-TOKEN=${value}; path=/${more}` }

beforeEach(() => {
  answers = []
  sent = []
  setCookie('', '; max-age=0')
  vi.stubGlobal('XMLHttpRequest', FakeRequest)
})
afterEach(() => vi.unstubAllGlobals())

describe('Requests', () => {
  it('go to the API with the session, the CSRF token and the query, and read JSON', async () => {
    setCookie('a%3D')
    answers = [{ status: 200, body: '{"data":[1]}' }]
    await expect(api.get('/portfolio', { params: { category: undefined, q: 'a b', per_page: 24, ids: [1, 2] } })).resolves.toMatchObject({ data: { data: [1] } })
    expect(sent[0]).toMatchObject({ method: 'GET', url: '/api/v1/portfolio?q=a+b&per_page=24&ids%5B%5D=1&ids%5B%5D=2', withCredentials: true, timeout: 15_000, body: null })
    expect(sent[0].headers).toEqual({ Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': 'a=' })
  })

  it('send JSON, or a form as it is with its progress', async () => {
    answers = [{ status: 204 }, { status: 201, body: '{}' }]
    await expect(api.delete('/me', { data: { confirm: true } })).resolves.toMatchObject({ data: '' })
    expect(sent[0]).toMatchObject({ method: 'DELETE', body: '{"confirm":true}', headers: { 'Content-Type': 'application/json' } })

    const form = new FormData()
    const progress = vi.fn()
    await api.post('/photos', form, { timeout: 300_000, onUploadProgress: progress })
    expect(sent[1]).toMatchObject({ body: form, timeout: 300_000 })
    expect(sent[1].headers).not.toHaveProperty('Content-Type')
    sent[1].upload.onprogress!({ lengthComputable: true, loaded: 1, total: 4 })
    expect(progress).toHaveBeenCalledWith({ progress: 0.25 })
  })

  it('give pictures as a Blob, and use another address when told', async () => {
    answers = [{ status: 200, body: 'png' }, { status: 200, body: '{}' }]
    expect((await api.get('/picture', { responseType: 'blob' })).data).toBeInstanceOf(Blob)
    await api.post('/login', {}, { baseURL: '' })
    expect(sent[1].url).toBe('/login')
  })

  it('fail with the answer, or without one when nothing came back', async () => {
    answers = [{ status: 422, body: '{"error":{"code":"VALIDATION_ERROR","message":"No."}}', headers: 'X-Request-Id: req-1\r\n' }, { status: 502, body: '<html>' }, 'network', 'timeout']
    const failure = () => api.get('/x').then(() => null, toApiError)
    expect(await failure()).toMatchObject({ status: 422, code: 'VALIDATION_ERROR', requestId: 'req-1' })
    expect(await failure()).toMatchObject({ status: 502, code: 'HTTP_ERROR' })
    expect(await failure()).toMatchObject({ status: null, code: 'NETWORK_ERROR' })
    expect(await failure()).toMatchObject({ status: null, code: 'NETWORK_ERROR' })
  })

  it('stop when cancelled, before or after they are sent', async () => {
    const control = new AbortController()
    const open = api.get('/x', { signal: control.signal })
    control.abort()
    await expect(open).rejects.toBeInstanceOf(HttpError)
    await expect(api.get('/x', { signal: control.signal })).rejects.toBeInstanceOf(HttpError)
    expect(sent).toHaveLength(1)
  })
})

describe('CSRF cookie', () => {
  it('is fetched only when the browser has none', async () => {
    answers = [{ status: 204 }]
    await ensureCsrfCookie()
    await ensureCsrfCookie()
    expect(sent.map((request) => request.url)).toEqual(['/sanctum/csrf-cookie'])
  })

  it('is renewed after a 419 and the request is sent once more with the same body', async () => {
    setCookie('old')
    answers = [{ status: 419 }, { status: 204 }, { status: 200, body: '{}' }]
    await expect(api.post('/thing', { a: 1 })).resolves.toMatchObject({ data: {} })
    expect(sent.map((request) => [request.url, request.body, request.headers['X-XSRF-TOKEN']])).toEqual([
      ['/api/v1/thing', '{"a":1}', 'old'], ['/sanctum/csrf-cookie', null, 'old'], ['/api/v1/thing', '{"a":1}', 'new'],
    ])

    // A second 419 is reported, not repeated for ever.
    answers = [{ status: 419 }, { status: 204 }, { status: 419 }, { status: 200 }]
    await expect(api.post('/thing', { a: 1 })).rejects.toMatchObject({ response: { status: 419 } })
    expect(answers).toHaveLength(1)
  })
})
