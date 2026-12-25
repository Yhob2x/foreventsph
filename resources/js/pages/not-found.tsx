import { Link } from '@inertiajs/react'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'

export function NotFoundPage() {
  usePageTitle('Page not found')

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-3 max-w-xl text-muted-foreground">
        The page you are looking for doesn&apos;t exist or is no longer available.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild size="lg"><Link href="/">Back to home</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href="/?view=suppliers">Explore suppliers</Link></Button>
      </div>
    </div>
  )
}

export default NotFoundPage
