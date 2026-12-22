/** Error envelope returned by every failing foreventsPh API request. */
export type ApiErrorEnvelope = {
  error?: {
    code?: string
    message?: string
    details?: unknown
    requestId?: string
  }
}
