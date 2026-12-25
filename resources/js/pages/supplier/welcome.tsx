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
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { planInviteRedirect } from '@/lib/auth/redirect'
import { MAX_CATEGORIES, replaceSelection } from '@/lib/supplier/api'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

/** Onboarding step 2: pick what the business offers. The first pick becomes the main category. */
export function SupplierWelcomePage() {
  usePageTitle('Pick your categories')
  const [params] = useSearchParams()
  const invite = planInviteRedirect(params.get('redirect'))
  const next = invite ?? '/supplier/profile'
  const saved = useBusinessSaved()
  const { active } = useActiveBusiness()
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, staleTime: 300_000 })
  const [selected, setSelected] = useState<string[]>([])

  const mutation = useMutation({
    mutationFn: () => replaceSelection(active!.id, 'categories', selected),
    onSuccess: (business) => {
      saved(business)
      router.visit(next, { replace: true })
    },
  })

  const toggle = (slug: string) =>
    setSelected((current) =>
      current.includes(slug) ? current.filter((s) => s !== slug) : current.length >= MAX_CATEGORIES ? current : [...current, slug],
    )

  const atLimit = selected.length >= MAX_CATEGORIES

  return (
    <main className="min-h-dvh bg-white sm:bg-muted sm:px-4 sm:py-14">
      <section className="mx-auto flex w-full max-w-4xl flex-col bg-white sm:rounded-xl sm:border sm:border-border">
        <header className="px-4 pt-8 sm:px-10 sm:pt-10">
          <h1 className="text-3xl font-semibold tracking-tight">What does your business offer?</h1>
          <p className="mt-2 text-lg text-muted-foreground">
            Pick one or more categories. Customers find you by these. Your first pick is your main category.
          </p>
        </header>

        <div className="px-4 py-6 sm:px-10 sm:py-8">
          <FormAlert error={mutation.isError ? toApiError(mutation.error) : null} />
          {categories.isPending && <SkeletonTiles label="Loading categories…" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3" />}
          {categories.isError && !categories.data && <FormAlert error={toApiError(categories.error)} onRetry={() => void categories.refetch()} />}
          {categories.data && (
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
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
                      className={`flex size-full flex-col overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 ${
                        on ? 'border-brand bg-brand text-white' : 'border-border bg-white hover:border-brand'
                      }`}
                    >
                      <span className={`flex h-16 items-center sm:h-28 justify-center ${on ? 'bg-white/15' : 'bg-brand-subtle'}`}>
                        <CategoryIcon iconKey={category.icon_key} className={`size-8 sm:size-12 ${on ? 'text-white' : 'text-brand-strong'}`} />
                      </span>
                      <span className="flex min-h-16 flex-wrap items-center justify-between gap-x-2 px-3 py-2 sm:min-h-14 sm:px-4 sm:py-3">
                        <span className="min-w-0 font-semibold sm:text-lg">{category.name}</span>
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

        <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-x-4 border-t border-border bg-white px-4 py-3 sm:rounded-b-xl sm:px-10 sm:py-4">
          <p aria-live="polite" className="mr-auto text-sm text-muted-foreground">
            {selected.length === 0
              ? 'Choose at least one.'
              : atLimit
                ? `${selected.length} selected. That is the maximum.`
                : `${selected.length} selected.`}
          </p>
          <Link href={next} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4">
            Skip for now
          </Link>
          <Button size="lg" className="w-full sm:w-auto" disabled={selected.length === 0 || mutation.isPending || !active} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Saving…' : invite ? 'Continue to the invitation' : 'Continue to my profile'}
          </Button>
        </footer>
      </section>
    </main>
  )
}

export default SupplierWelcomePage
