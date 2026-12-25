import { Link } from '@inertiajs/react'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'

const TEXT: Record<number, { title: string; body: string }> = {
  403: { title: 'You cannot open this page', body: 'Your account does not have access to this page. Sign in with another account or go back to the home page.' },
  429: { title: 'Too many requests', body: 'This page was opened too often in a short time. Wait a while, then try again.' },
  500: { title: 'Something went wrong', body: 'We could not finish loading this page. Try again in a moment.' },
  503: { title: 'foreventsPh is being updated', body: 'We are making a short update. Please come back in a few minutes.' },
}

/** Server errors on page loads (bootstrap/app.php); 404 has its own page. */
export function ErrorPage({ status }: { status: number }) {
  const text = TEXT[status] ?? TEXT[500]
  usePageTitle(text.title)

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <p className="text-sm font-medium text-muted-foreground">{status}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{text.title}</h1>
      <p className="mt-3 max-w-xl text-muted-foreground">{text.body}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {status !== 403 && <Button type="button" size="lg" onClick={() => window.location.reload()}>Try again</Button>}
        <Button asChild size="lg" variant={status === 403 ? 'default' : 'outline'}><Link href="/">Back to home</Link></Button>
      </div>
    </div>
  )
}

export default ErrorPage
