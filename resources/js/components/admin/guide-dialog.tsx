import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { GuideBody } from '@/components/public/guide-body'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { adminGuidesKey, saveGuide, type AdminGuide } from '@/lib/admin/guides-api'
import type { ApiError } from '@/lib/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { toast } from '@/lib/toast'
import { confirmDiscard } from '@/lib/unsaved'

type Values = { title: string; summary: string; body: string; event_type: string; category: string; location: string }

/** Writes or changes a guide (WP-5.2). Saving keeps its state; publishing is a separate choice, so nothing goes public by accident. */
export function GuideDialog({ guide, onClose }: { guide: AdminGuide | null; onClose: () => void }) {
  const client = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  const { register, handleSubmit, setError, watch, formState: { errors, isDirty, dirtyFields } } = useForm<Values>({
    defaultValues: {
      title: guide?.title ?? '', summary: guide?.summary ?? '', body: guide?.body ?? '',
      event_type: guide?.event_type?.slug ?? '', category: guide?.category?.slug ?? '', location: guide?.location?.slug ?? '',
    },
  })
  useLeaveWarning(isDirty)
  const choices = [
    { field: 'event_type', label: 'Event type', any: 'Any event', list: useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes }) },
    { field: 'category', label: 'Service', any: 'Any service', list: useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories }) },
    { field: 'location', label: 'Town', any: 'All of Negros', list: useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations }) },
  ] as const
  // Until the lists are here a select cannot hold the saved choice, and saving would clear it.
  const ready = choices.every(({ list }) => list.data)
  const listError = choices.find(({ list }) => list.isError)?.list

  const save = useMutation({
    // Only the links that were changed: one that is closed for now shows as empty here, and must survive an edit of the text.
    mutationFn: ({ title, summary, body, ...links }: Values) => saveGuide(guide?.slug ?? null, {
      title, summary, body,
      ...Object.fromEntries((['event_type', 'category', 'location'] as const).filter((field) => dirtyFields[field]).map((field) => [field, links[field] || null])),
    }),
    onSuccess: (_, values) => {
      toast(guide?.published_at ? `“${values.title.trim()}” saved. The public page shows it now.` : `“${values.title.trim()}” saved as a draft.`)
      void client.invalidateQueries({ queryKey: adminGuidesKey })
      onClose()
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, ['title', 'summary', 'body', 'event_type', 'category', 'location'])),
  })
  const close = () => { if (!save.isPending && (!isDirty || confirmDiscard())) onClose() }
  const body = watch('body')

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{guide ? 'Edit guide' : 'Add guide'}</DialogTitle>
          <DialogDescription>Write only what you know to be true for Negros. Name no prices or businesses you did not check.</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={handleSubmit((values) => { setFormError(null); save.mutate(values) })}>
          <FormAlert error={formError} />
          <FormField id="guide-title" label="Title" error={errors.title?.message} maxLength={120} {...register('title', { required: 'Enter a title.', minLength: { value: 5, message: 'Enter at least 5 characters.' } })} />
          <FormField id="guide-summary" label="Summary" hint="One or two sentences for the list and for search engines." error={errors.summary?.message} maxLength={300}
            {...register('summary', { required: 'Enter a short summary.', minLength: { value: 20, message: 'Write at least 20 characters.' } })} />
          <fieldset className="grid gap-4 sm:grid-cols-3" disabled={!ready}>
            <legend className="mb-2 text-sm text-muted-foreground">What it is about. The guide ends with suppliers that match.</legend>
            {choices.map(({ field, label, any, list }) => (
              <div key={field} className="grid content-start gap-2">
                <Label htmlFor={`guide-${field}`}>{label}</Label>
                {/* Remounted when the list arrives, so the saved choice is selected. */}
                <select key={String(!!list.data)} id={`guide-${field}`} className={controlClass} aria-invalid={errors[field] ? true : undefined} aria-describedby={errors[field] ? `guide-${field}-error` : undefined} {...register(field)}>
                  <option value="">{any}</option>
                  {list.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
                {errors[field] && <p id={`guide-${field}-error`} className="text-sm text-destructive">{errors[field].message}</p>}
              </div>
            ))}
          </fieldset>
          {listError && <FormAlert error={listError.error as ApiError} onRetry={() => void listError.refetch()} />}
          <div className="grid gap-2">
            <Label htmlFor="guide-body">Guide</Label>
            <textarea id="guide-body" rows={14} maxLength={20000} className={textareaClass} aria-invalid={errors.body ? true : undefined} aria-describedby={errors.body ? 'guide-body-hint guide-body-error' : 'guide-body-hint'}
              {...register('body', { required: 'Write the guide.', minLength: { value: 100, message: 'Write at least 100 characters.' } })} />
            <p id="guide-body-hint" className="text-sm text-muted-foreground">Leave an empty line between paragraphs. Start a line with ## for a heading, or with - for a list.</p>
            {errors.body && <p id="guide-body-error" className="text-sm text-destructive">{errors.body.message}</p>}
          </div>
          {body.trim() !== '' && (
            <details className="rounded-lg border border-border">
              <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium">Preview</summary>
              <div className="border-t border-border p-4"><GuideBody text={body} /></div>
            </details>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" className="h-11" onClick={close}>Cancel</Button>
            <Button type="submit" size="lg" className="h-11" disabled={save.isPending || !ready}>{save.isPending ? 'Saving…' : guide?.published_at ? 'Save changes' : 'Save draft'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
