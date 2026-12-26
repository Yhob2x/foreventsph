import { router } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { FactsList, LeftOut, Methodology } from '@/components/admin/content/data-review'
import { FiltersForm } from '@/components/admin/content/filters-form'
import { Needs } from '@/components/admin/list-states'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonForm, SkeletonPanel } from '@/components/skeletons'
import { ShapePicker } from '@/components/supplier/promo/promo-preview'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { checkContentData, contentKey, contentPostUrl, createContent, getContentOptions, listContentTemplates, missingFilters, type ContentFilters, type ContentOptions, type ContentTemplate, type ContentTypeOption, type RatioKey } from '@/lib/admin/content-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { cn } from '@/lib/utils'

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`step-${number}`} className="grid gap-4 rounded-lg border border-border p-4 sm:p-6">
      <h2 id={`step-${number}`} className="text-lg font-medium">{number}. {title}</h2>
      {children}
    </section>
  )
}

const option = 'relative flex cursor-pointer rounded-lg border p-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring'
const picked = (on: boolean) => (on ? 'border-primary bg-brand-subtle ring-1 ring-primary' : 'border-border hover:bg-muted')

/** Steps 2 to 4 for one kind of post. Keyed by the kind, so another kind starts fresh. */
function Generator({ type, options, templates }: { type: ContentTypeOption; options: ContentOptions; templates: ContentTemplate[] }) {
  const client = useQueryClient()
  const fits = templates.filter((item) => options.layouts.find(({ key }) => key === item.layout)?.shapes.includes(type.shape))
  const [filters, setFilters] = useState<ContentFilters>({})
  const [templateId, setTemplateId] = useState(fits[0]?.id)
  const [shape, setShape] = useState<RatioKey>('square')
  const template = fits.find(({ id }) => id === templateId)
  const layout = options.layouts.find(({ key }) => key === template?.layout)
  const ratios = options.ratios.filter(({ key }) => layout?.ratios.includes(key))
  const ratio = ratios.find(({ key }) => key === shape) ?? ratios[0]
  const missing = missingFilters(type, filters)
  const data = useQuery({
    queryKey: [...contentKey, 'data', type.key, filters], queryFn: () => checkContentData(type.key, filters), enabled: missing.length === 0, retry: false, placeholderData: keepPreviousData,
  })
  const ready = missing.length === 0 && data.isSuccess && !data.isPlaceholderData
  const make = useMutation({
    mutationFn: () => createContent({ type: type.key, filters, template: template!.id, ratio: ratio!.key }),
    onSuccess: (post) => {
      client.setQueryData([...contentKey, 'post', post.id], post)
      for (const part of ['posts', 'overview']) void client.invalidateQueries({ queryKey: [...contentKey, part] })
      router.visit(contentPostUrl(post.id))
    },
  })
  const problem = data.isError ? withFieldMessage(data.error) : null

  return (
    <>
      <Step number={2} title="Choose the data">
        <FiltersForm type={type} options={options} filters={filters} onChange={setFilters} />
        {type.shape !== 'points' && type.shape !== 'message' || type.key === 'milestone' ? (
          <div aria-live="polite" aria-busy={data.isFetching} className="grid gap-4">
            <h3 className="font-medium">What the post will show</h3>
            <LeftOut methodology={data.data?.methodology} filters={filters} onChange={setFilters} />
            {missing.length > 0 ? <Needs id="data-needs" items={missing} />
              : problem ? (problem.code === 'CONTENT_NOT_ENOUGH_DATA' || problem.status === 422
                ? <p className="rounded-lg border border-dashed border-border p-4 text-sm text-pretty">{problem.message}</p>
                : <FormAlert error={problem} onRetry={() => void data.refetch()} />)
              : data.data ? (
                <div className={cn('grid gap-4', data.isPlaceholderData && 'opacity-50')}>
                  <FactsList facts={data.data.facts} onLeaveOut={type.filters.includes('left_out') ? (supplier, reason) => setFilters({ ...filters, left_out: [...(filters.left_out ?? []), { supplier, reason }] }) : undefined} />
                  <Methodology methodology={data.data.methodology} />
                </div>
              ) : <SkeletonPanel label="Reading the data…" />}
          </div>
        ) : type.starts_empty && <p className="text-sm text-muted-foreground">You write the text yourself in the next step. The studio does not make up news.</p>}
      </Step>

      <Step number={3} title="Choose a template and size">
        <div role="radiogroup" aria-label="Template" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {fits.map((item) => (
            <label key={item.id} className={cn(option, 'flex-col gap-2', picked(item.id === templateId))}>
              <input type="radio" name="template" checked={item.id === templateId} onChange={() => setTemplateId(item.id)} className="sr-only" />
              <FadeImage src={item.sample_url} alt="" loading="lazy" className="aspect-square w-full rounded bg-muted object-contain" />
              <span className="font-medium break-words">{item.name}</span>
            </label>
          ))}
        </div>
        {ratio && <ShapePicker ratios={ratios} value={ratio} onChange={({ key }) => setShape(key)} />}
        <p className="text-sm text-muted-foreground">You can change both later. Approved posts come in every size of the template.</p>
      </Step>

      {make.isError && <FormAlert error={withFieldMessage(make.error)} />}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" disabled={!ready || !template || make.isPending} aria-describedby={missing.length ? 'make-needs' : undefined} onClick={() => make.mutate()}>{make.isPending ? 'Making the post…' : 'Make the post'}</Button>
        <Needs id="make-needs" items={missing} />
      </div>
    </>
  )
}

/** Guided steps to a new post: kind, data, template. Editing, approval and download follow on the post's own page. */
export function AdminContentNewPage() {
  usePageTitle('New post')
  const { params, change } = useListParams()
  const options = useQuery({ queryKey: [...contentKey, 'options'], queryFn: getContentOptions })
  const templates = useQuery({ queryKey: [...contentKey, 'templates'], queryFn: listContentTemplates })
  const type = options.data?.types.find(({ key }) => key === params.get('type'))
  const group = type?.category ?? params.get('group') ?? options.data?.categories[0]?.key ?? ''
  const failed = options.isError ? options : templates.isError ? templates : null
  return (
    <AdminPage title="New post" intro="Names and figures are read from the database. If there is too little data, you see why.">
      {failed && <FormAlert error={toApiError(failed.error)} onRetry={() => void failed.refetch()} />}
      {!failed && (options.isPending || templates.isPending) && <SkeletonForm label="Loading…" />}
      {options.data && templates.data && (
        <>
          <Step number={1} title="Choose the kind of post">
            <StatusChips label="Group" value={group} options={options.data.categories.map(({ key, label }) => [key, label] as const)} onChange={(key) => change({ group: key, type: '' }, { replace: true })} />
            <p className="text-sm text-muted-foreground">{options.data.categories.find(({ key }) => key === group)?.description}</p>
            <div role="radiogroup" aria-label="Kind of post" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {options.data.types.filter((item) => item.category === group).map((item) => (
                <label key={item.key} className={cn(option, 'min-h-11 items-center font-medium', picked(item.key === type?.key))}>
                  <input type="radio" name="type" checked={item.key === type?.key} onChange={() => change({ type: item.key, group: '' }, { replace: true })} className="sr-only" />
                  {item.label}
                </label>
              ))}
            </div>
          </Step>
          {type && <Generator key={type.key} type={type} options={options.data} templates={templates.data} />}
        </>
      )}
    </AdminPage>
  )
}

export default AdminContentNewPage
