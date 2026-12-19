import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { createHealth } from '../fixtures/health'
import { renderRoute } from '../support/render-with-providers'
import { fetchHealth } from '@/lib/system/health'

vi.mock('@/lib/system/health', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/health')>()
  return { ...actual, fetchHealth: vi.fn() }
})

const mockedFetchHealth = vi.mocked(fetchHealth)

describe('ApiStatus on the home page', () => {
  beforeEach(() => {
    mockedFetchHealth.mockReset()
  })

  it('shows a loading state first, then a healthy connection', async () => {
    mockedFetchHealth.mockResolvedValue(createHealth())
    renderRoute('/')

    expect(screen.getByText('Checking the API…')).toBeInTheDocument()
    expect(await screen.findByText('Connected.')).toBeInTheDocument()
    expect(screen.getByText('foreventsPh API')).toBeInTheDocument()
  })

  it('reports a degraded API when the database is unavailable', async () => {
    mockedFetchHealth.mockResolvedValue(createHealth({ status: 'degraded', checks: { database: 'unavailable' } }))
    renderRoute('/')

    expect(await screen.findByText('API reachable, database unavailable.')).toBeInTheDocument()
  })

  it('reports an unreachable API with the normalized error message', async () => {
    mockedFetchHealth.mockRejectedValue(
      new ApiError({ message: 'Cannot reach the foreventsPh server.', status: null, code: 'NETWORK_ERROR' }),
    )
    renderRoute('/')

    expect(await screen.findByText('API unreachable.')).toBeInTheDocument()
    expect(screen.getByText(/Cannot reach the foreventsPh server/)).toBeInTheDocument()
  })
})
