import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import { switchUser } from '@/lib/auth/session'
import { recentSearches, rememberSearch } from '@/lib/public/search-session'
import { createMe } from '../fixtures/me'

it('signing out leaves no searches or loaded data for the next person on this device', async () => {
  const client = new QueryClient()
  rememberSearch('surprise party')
  await switchUser(client, createMe())
  expect(recentSearches()).toEqual(['surprise party']) // signing in keeps what this person just searched
  client.setQueryData(['inquiries'], ['private'])
  await switchUser(client, null)
  expect(recentSearches()).toEqual([])
  expect(client.getQueryData(['inquiries'])).toBeUndefined()
})
