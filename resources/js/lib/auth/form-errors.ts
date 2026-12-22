import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { ApiError, toApiError } from '@/lib/api'

/**
 * Puts 422 field errors from the API on the matching form fields. Returns the error for a
 * form-level alert when it is not a field validation error (or no field matched).
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): ApiError | null {
  const apiError = toApiError(error)

  if (apiError.status === 422 && apiError.details && typeof apiError.details === 'object') {
    let matched = false
    for (const [field, messages] of Object.entries(apiError.details as Record<string, unknown>)) {
      if ((fields as readonly string[]).includes(field) && Array.isArray(messages) && typeof messages[0] === 'string') {
        setError(field as Path<T>, { type: 'server', message: messages[0] }, { shouldFocus: !matched })
        matched = true
      }
    }
    if (matched) return null
  }

  return apiError
}

/** For forms without per-field slots: a 422 shows its first field message instead of the generic one. */
export function withFieldMessage(error: unknown): ApiError {
  const apiError = toApiError(error)
  const first = apiError.status === 422 && apiError.details && typeof apiError.details === 'object'
    ? Object.values(apiError.details as Record<string, unknown>).find((m): m is string[] => Array.isArray(m) && typeof m[0] === 'string')?.[0]
    : undefined
  return first
    ? new ApiError({ message: first, status: apiError.status, code: apiError.code, details: apiError.details, requestId: apiError.requestId })
    : apiError
}
