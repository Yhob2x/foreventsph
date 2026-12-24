import { Link } from '@inertiajs/react'
import { Button } from '@/components/ui/button'
import type { Me } from '@/lib/auth/api'

/** For accounts without the customer role: a supplier's own Google account gets it by signing in as a customer once. */
export function CustomerAccessNote({ me, returnTo, subject = 'Event requests' }: { me: Me; returnTo: string; subject?: string }) {
  if (!me.roles.includes('supplier')) return <p className="mt-6 text-muted-foreground">{subject} are for customer accounts.</p>
  return (
    <div className="mt-6">
      <p className="text-muted-foreground">{subject} are for customer accounts. You can use this same Google account: sign in as a customer once, and it works for both.</p>
      <Button asChild className="mt-4 h-11 px-6"><Link href={`/sign-in?redirect=${encodeURIComponent(returnTo)}`}>Sign in as a customer</Link></Button>
    </div>
  )
}
