import { Link } from '@inertiajs/react'
import { BookOpenIcon } from 'dafyn'
import { EmptyPanel } from '@/components/public/discovery'
import { GuideTopics } from '@/components/public/guide-topics'
import { ServiceIcon } from '@/components/supplier/category-icon'
import { Button } from '@/components/ui/button'
import { usePublicSeo } from '@/hooks/use-public-seo'
import type { Guide } from '@/lib/public/guides'

/** Planning guides written by administrators (WP-5.2). The menu links here only while there is one. */
export function GuidesPage({ guides = [] }: { guides?: Guide[] }) {
  usePublicSeo('Event guides', 'Guides for planning an event in Negros, with suppliers that can help.')

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Event guides</h1>
      <p className="mt-3 max-w-prose text-lg text-pretty text-muted-foreground">Help with planning an event in Negros, and suppliers for each part of it.</p>
      {guides.length === 0 ? (
        <div className="mt-8">
          <EmptyPanel title="No guides yet.">
            <p className="mt-2 text-muted-foreground">You can already plan your event step by step.</p>
            <Button asChild className="mt-5 h-11"><Link href="/event-planner">See the event planner</Link></Button>
          </EmptyPanel>
        </div>
      ) : (
        <ul className="mt-8 grid gap-5 md:grid-cols-2">
          {guides.map((guide) => (
            <li key={guide.slug} className="relative flex gap-4 rounded-lg border border-border p-5 transition-colors duration-150 hover:border-foreground/30">
              <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-strong">
                {guide.category ? <ServiceIcon slug={guide.category.slug} className="size-6" /> : <BookOpenIcon className="size-6" />}
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-balance wrap-anywhere">
                  <Link href={`/guides/${guide.slug}`} className="underline-offset-4 after:absolute after:inset-0 after:rounded-lg hover:underline">{guide.title}</Link>
                </h2>
                <p className="mt-1 text-pretty text-muted-foreground wrap-anywhere">{guide.summary}</p>
                <GuideTopics guide={guide} className="mt-3" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default GuidesPage
