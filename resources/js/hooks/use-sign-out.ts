import { router } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { leaveFreely, mayLeave } from '@/hooks/use-leave-warning'
import { logout } from '@/lib/auth/api'
import { switchUser } from '@/lib/auth/session'

export const SIGN_OUT_FAILED = 'You are still signed in. Check your connection and try again.'

/** Signs out and opens `to`. Unsaved work is asked about first, while the session still exists. A failure changes nothing here: the session is still valid, so callers show SIGN_OUT_FAILED. */
export function useSignOut(to: string) {
  const queryClient = useQueryClient()
  const { mutate, isPending, isError, reset } = useMutation({
    mutationFn: () => logout(),
    onSuccess: async () => {
      await switchUser(queryClient, null)
      leaveFreely()
      router.visit(to, { replace: true })
    },
  })
  return { isPending, isError, reset, mutate: () => { if (mayLeave()) mutate() } }
}
