import { Link } from '@inertiajs/react'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'

const TEXT: Record<number, { title: string; body: string }> = {
  403: { title: 'You cannot open this page', body: 'Your account does not have access to this page. Sign in with another account or go back to the home page.' },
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
      <Button asChild size="lg" className="mt-8">
        <Link href="/">Back to home</Link>
      </Button>
    </div>
  )
}

export default ErrorPage
