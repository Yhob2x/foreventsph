import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'
import { ApiError, toApiError } from '@/lib/api'

function httpError(status: number, data: unknown, headers: Record<string, string> = {}) {
  const response = {
    status,
    statusText: '',
    data,
    headers,
    config: { headers: new AxiosHeaders() },
  } as AxiosResponse
  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', response.config, null, response)
}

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
    const error = toApiError(new AxiosError('Network Error', 'ERR_NETWORK'))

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
