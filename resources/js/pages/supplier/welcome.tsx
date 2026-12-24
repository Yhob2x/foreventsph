import { useMutation, useQuery } from '@tanstack/react-query'
import { CheckIcon } from 'dafyn'
import { useState } from 'react'
import { Link, router } from '@inertiajs/react'
import { FormAlert } from '@/components/auth/form-alert'
import { CategoryIcon } from '@/components/supplier/category-icon'
import { SkeletonTiles } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusinessSaved } from '@/hooks/use-business'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { MAX_CATEGORIES, replaceSelection } from '@/lib/supplier/api'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

/** Onboarding step 2: pick what the business offers. The first pick becomes the main category. */
export function SupplierWelcomePage() {
  usePageTitle('Pick your categories')
  const saved = useBusinessSaved()
  const { active } = useActiveBusiness()
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, staleTime: 300_000 })
  const [selected, setSelected] = useState<string[]>([])

  const mutation = useMutation({
    mutationFn: () => replaceSelection(active!.id, 'categories', selected),
    onSuccess: (business) => {
      saved(business)
      router.visit('/supplier/profile', { replace: true })
    },
  })

  const toggle = (slug: string) =>
    setSelected((current) =>
      current.includes(slug) ? current.filter((s) => s !== slug) : current.length >= MAX_CATEGORIES ? current : [...current, slug],
    )

  const atLimit = selected.length >= MAX_CATEGORIES

  return (
    <main className="min-h-dvh bg-muted px-4 py-8 sm:py-14">
      <section className="mx-auto flex w-full max-w-4xl flex-col rounded-xl bg-white shadow-xl">
        <header className="px-6 pt-8 sm:px-10 sm:pt-10">
          <h1 className="text-3xl font-semibold tracking-tight">What does your business offer?</h1>
          <p className="mt-2 text-lg text-muted-foreground">
            Pick one or more categories. Customers find you by these. Your first pick is your main category.
          </p>
        </header>

        <div className="px-6 py-8 sm:px-10">
          <FormAlert error={mutation.isError ? toApiError(mutation.error) : null} />
          {categories.isPending && <SkeletonTiles label="Loading categories…" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" />}
          {categories.isError && !categories.data && <FormAlert error={toApiError(categories.error)} onRetry={() => void categories.refetch()} />}
          {categories.data && (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.data.map((category) => {
                const on = selected.includes(category.slug)
                const position = selected.indexOf(category.slug)
                return (
                  <li key={category.slug}>
                    <button
                      type="button"
                      aria-pressed={on}
                      disabled={!on && atLimit}
                      onClick={() => toggle(category.slug)}
                      className={`flex w-full flex-col overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 ${
                        on ? 'border-brand bg-brand text-white' : 'border-border bg-white hover:border-brand'
                      }`}
                    >
                      <span className={`flex h-28 items-center justify-center ${on ? 'bg-white/15' : 'bg-brand-subtle'}`}>
                        <CategoryIcon iconKey={category.icon_key} className={`size-12 ${on ? 'text-white' : 'text-brand-strong'}`} />
                      </span>
                      <span className="flex min-h-14 items-center justify-between gap-2 px-4 py-3">
                        <span className="text-lg font-semibold">{category.name}</span>
                        {on && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium">
                            <CheckIcon aria-hidden="true" className="size-4" />
                            {position === 0 ? 'Main' : 'Selected'}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-4 rounded-b-xl border-t border-border bg-white px-6 py-4 sm:px-10">
          <p aria-live="polite" className="mr-auto text-sm text-muted-foreground">
            {selected.length === 0
              ? 'Choose at least one.'
              : atLimit
                ? `${selected.length} selected. That is the maximum.`
                : `${selected.length} selected.`}
          </p>
          <Link href="/supplier/profile" className="text-sm text-muted-foreground underline underline-offset-4">
            Skip for now
          </Link>
          <Button size="lg" disabled={selected.length === 0 || mutation.isPending || !active} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Saving…' : 'Continue to my profile'}
          </Button>
        </footer>
      </section>
    </main>
  )
}

export default SupplierWelcomePage
