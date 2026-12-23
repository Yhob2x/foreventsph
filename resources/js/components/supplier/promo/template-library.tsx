import { useQuery } from '@tanstack/react-query'
import { SearchIcon } from 'dafyn'
import { useEffect, useRef } from 'react'
import { LoadingShapes } from '@/components/supplier/promo/loading-shapes'
import { TierBadge } from '@/components/supplier/promo/premium'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { fieldClass } from '@/components/supplier/field-class'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { formatDate, getTemplates, promoKeys, type GoTo, type PromoStudio, type PromoTemplate } from '@/lib/supplier/promo-api'
import { cn } from '@/lib/utils'

const TIERS = [{ key: '', label: 'All' }, { key: 'free', label: 'Free' }, { key: 'premium', label: 'Pro' }]
const chip = (on: boolean) => cn('inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold', on ? 'border-foreground bg-foreground text-white' : 'border-border hover:bg-muted')

function accessLine({ premium, plan, ended_at, unlocked_by_ranking: ranked }: PromoStudio['access'], templates: PromoTemplate[]) {
  if (ranked) return `Unlocked by your ranking: all ${templates.length} templates are open while you hold a top 10 rank. Designs you make stay yours.`
  if (premium) return `Your ${plan.name} plan includes all ${templates.length} templates.`
  const free = templates.filter((template) => template.tier === 'free').length
  const count = `${free} free ${free === 1 ? 'template' : 'templates'}`
  return ended_at
    ? `Your paid plan ended on ${formatDate(ended_at)}. You can use ${count}. Saved Pro designs are kept, and Pro templates can be previewed.`
    : `Your ${plan.name} plan includes ${count}. Pro templates, included with Pro and Premium, can be previewed.`
}

function matches(template: PromoTemplate, words: string[]) {
  const text = [template.name, template.description, template.purpose.name, template.collection?.name, ...template.categories.map((category) => category.name)].join(' ').toLowerCase()
  return words.every((word) => text.includes(word))
}

function Gallery({ templates, onOpen }: { templates: PromoTemplate[]; onOpen: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 md:grid-cols-3 2xl:grid-cols-4">
      {templates.map((template) => (
        <li key={template.id} className="min-w-0">
          <button type="button" onClick={() => onOpen(template.id)} className="group block w-full rounded-lg text-left">
            <span className="block aspect-square overflow-hidden rounded-lg border border-border bg-muted">
              <FadeImage src={template.preview_url} alt="" loading="lazy" decoding="async" className="size-full object-contain group-hover:scale-[1.02]" failedClassName="aspect-auto" />
            </span>
            <span className="mt-2 block font-semibold break-words">{template.name}</span>
            <span className="block text-sm text-muted-foreground">{template.purpose.name}</span>
            <TierBadge tier={template.tier} className="mt-2" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** All templates, filtered in the browser. The filters live in the URL, so Back and links keep them. */
export function TemplateLibrary({ businessId, studio, go }: { businessId: string; studio: PromoStudio; go: GoTo }) {
  const [params, setParams] = useSearchParams()
  const templates = useQuery({ queryKey: promoKeys.templates(businessId), queryFn: () => getTemplates(businessId) })
  const tier = params.get('tier') ?? ''
  const category = params.get('category') ?? ''
  const q = params.get('q') ?? ''

  const setFilters = (changes: Record<string, string>, options?: { replace?: boolean }) => {
    // The address bar, not `params`: a delayed search must not undo a filter chosen meanwhile.
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, options)
  }
  const search = useRef<HTMLInputElement>(null)
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(typing.current), [])
  // Back or "Clear filters" changed the search: show it, but never while someone types.
  useEffect(() => {
    if (search.current && search.current !== document.activeElement) search.current.value = q
  }, [q])

  if (templates.isPending) return <LoadingShapes label="Loading templates…" />
  if (templates.isError) return <FormAlert error={toApiError(templates.error)} onRetry={() => void templates.refetch()} />

  const all = templates.data
  const own = studio.categories
  const others = [...new Map(all.flatMap((template) => template.categories).map((item) => [item.slug, item.name]))]
    .filter(([slug]) => !own.some((item) => item.slug === slug))
    .sort(([, a], [, b]) => a.localeCompare(b))
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = all.filter((template) =>
    (!tier || template.tier === tier) &&
    (!category || template.categories.length === 0 || template.categories.some((item) => item.slug === category)) &&
    matches(template, words))
  const filtering = tier !== '' || category !== '' || words.length > 0
  const open = (id: string) => {
    // A search still waiting for its pause would overwrite this step, so it goes along.
    clearTimeout(typing.current)
    const typed = search.current?.value.trim()
    go({ template: id, ...(typed && { q: typed }) })
  }
  const groups = new Map<string, PromoTemplate[]>()
  for (const template of all) {
    const name = template.collection?.name ?? ''
    groups.set(name, [...(groups.get(name) ?? []), template])
  }
  // Templates without a collection come last.
  const sections = [...groups].sort(([a], [b]) => Number(a === '') - Number(b === ''))

  return (
    <div className="grid gap-6">
      <p className="text-sm">{accessLine(studio.access, all)}</p>

      <div className="grid gap-4">
        <div className="grid gap-1.5 sm:max-w-md">
          <Label htmlFor="promo-search">Search templates</Label>
          <Input ref={search} id="promo-search" type="search" maxLength={100} defaultValue={q} onChange={(event) => {
            const value = event.target.value.trim()
            clearTimeout(typing.current)
            typing.current = setTimeout(() => setFilters({ q: value }, { replace: true }), 250)
          }} />
        </div>
        <div role="group" aria-label="Free or Pro" className="flex flex-wrap gap-2">
          {TIERS.map((item) => <button key={item.key} type="button" aria-pressed={tier === item.key} onClick={() => setFilters({ tier: item.key })} className={chip(tier === item.key)}>{item.label}</button>)}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
            {[{ slug: '', name: 'All categories' }, ...own].map((item) => (
              <button key={item.slug} type="button" aria-pressed={category === item.slug} onClick={() => setFilters({ category: item.slug })} className={chip(category === item.slug)}>{item.name}</button>
            ))}
          </div>
          {others.length > 0 && (
            <select aria-label="Other categories" value={others.some(([slug]) => slug === category) ? category : ''} onChange={(event) => setFilters({ category: event.target.value })} className={cn(fieldClass, 'h-11 w-auto max-w-full')}>
              <option value="">Other categories</option>
              {others.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
            </select>
          )}
        </div>
      </div>

      <p role="status" className={filtering ? 'text-sm text-muted-foreground' : 'sr-only'}>
        {filtering ? `${found.length} ${found.length === 1 ? 'template' : 'templates'} found` : ''}
      </p>

      {all.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-6 py-12 text-center text-muted-foreground">No templates are available yet.</p>
      ) : found.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-border px-6 py-12 text-center">
          <SearchIcon aria-hidden="true" className="size-8 text-muted-foreground" />
          <h3 className="mt-3 text-lg font-semibold">No templates match</h3>
          <p className="mt-1 text-sm text-muted-foreground">Try another word or category.</p>
          <Button type="button" size="lg" variant="outline" className="mt-4" onClick={() => {
            clearTimeout(typing.current)
            setFilters({ tier: '', category: '', q: '' })
          }}>Clear filters</Button>
        </div>
      ) : filtering ? (
        <Gallery templates={found} onOpen={open} />
      ) : (
        sections.map(([name, items]) => (
          <section key={name} aria-label={name || 'More templates'}>
            <h3 className="mb-3 text-lg font-semibold">{name || (sections.length > 1 ? 'More templates' : 'All templates')}</h3>
            <Gallery templates={items} onOpen={open} />
          </section>
        ))
      )}
    </div>
  )
}
