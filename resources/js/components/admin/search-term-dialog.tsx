import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { controlClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { saveSearchTerm, searchTermsKey, TERM_KINDS, type SearchTerm, type SearchTermKind } from '@/lib/admin/search-api'
import type { ApiError } from '@/lib/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { toast } from '@/lib/toast'

type Values = { phrase: string; kind: SearchTermKind; means: string }

const KIND_HINT: Record<SearchTermKind, string> = {
  synonym: 'Finds both: what was typed, and the meaning. For local words such as kainan.',
  alias: 'Searches the meaning instead of what was typed. For short forms such as HMUA.',
  correction: 'Searches the right spelling, and tells the customer so.',
}

/** Adds or changes one search word. The API checks that the meaning is one the search knows. */
export function SearchTermDialog({ term, phrase = '', onClose }: { term: SearchTerm | null; phrase?: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  const { register, handleSubmit, setError, watch, formState: { errors } } = useForm<Values>({
    defaultValues: { phrase: term?.phrase ?? phrase, kind: term?.kind ?? 'synonym', means: term?.means ?? '' },
  })
  const save = useMutation({
    mutationFn: (values: Values) => saveSearchTerm(term?.id ?? null, values),
    onSuccess: (_, values) => {
      toast(`“${values.phrase.trim()}” saved. New searches use it now.`)
      void queryClient.invalidateQueries({ queryKey: searchTermsKey })
      onClose()
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, ['phrase', 'kind', 'means'])),
  })
  const length = { minLength: { value: 2, message: 'Enter at least 2 characters.' }, maxLength: { value: 100, message: 'Keep it under 100 characters.' } }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{term ? 'Edit search word' : 'Add search word'}</DialogTitle>
          <DialogDescription>Teach the search a word customers use.</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={handleSubmit((values) => { setFormError(null); save.mutate(values) })}>
          <FormAlert error={formError} />
          <FormField id="term-phrase" label="Customers type" hint="One word or a short phrase. Capitals and plurals do not matter." error={errors.phrase?.message}
            {...register('phrase', { required: 'Enter the words customers type.', ...length })} />
          <div className="grid gap-2">
            <Label htmlFor="term-kind">How to use it</Label>
            <select id="term-kind" aria-describedby="term-kind-hint" className={controlClass} {...register('kind')}>
              {TERM_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <p id="term-kind-hint" className="text-sm text-muted-foreground">{KIND_HINT[watch('kind')]}</p>
          </div>
          <FormField id="term-means" label="Meaning" hint="The name of a category, a category detail, an event type or a place, for example Catering." error={errors.means?.message}
            {...register('means', { required: 'Enter what the words mean.', ...length })} />
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" className="h-11" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="lg" className="h-11" disabled={save.isPending}>{save.isPending ? 'Saving…' : term ? 'Save changes' : 'Add search word'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
