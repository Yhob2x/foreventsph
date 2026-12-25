import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import type { ApiError } from '@/lib/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import {
  adminTaxonomyKey,
  createTaxonomy,
  PRESENTATIONS,
  updateTaxonomy,
  type AdminCategory,
  type AdminEventType,
  type TaxonomyKind,
} from '@/lib/taxonomy/api'
import { toast } from '@/lib/toast'

const optionalText = (max: number, message: string) => z.string().trim().max(max, message)

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a name of at least 2 characters.').max(100, 'Keep the name under 100 characters.'),
  slug: z
    .string()
    .trim()
    .max(120, 'Keep the URL name under 120 characters.')
    .refine((value) => value === '' || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value), {
      message: 'Use lowercase letters, numbers and single hyphens only, for example event-styling.',
    }),
  description: optionalText(1000, 'Keep the description under 1,000 characters.'),
  icon_key: optionalText(64, 'Keep the icon name under 64 characters.').refine((value) => value === '' || /^[a-z0-9-]+$/.test(value), {
    message: 'Use an icon name in lowercase with hyphens, for example flower-2.',
  }),
  presentation: z.enum(['gallery', 'menu', 'venue', 'catalog', 'performer']),
  sort_order: z.coerce.number<string>().int('Use a whole number.').min(0, 'Use 0 or more.').max(100000, 'Use 100,000 or less.'),
})

type FormValues = z.input<typeof schema>
type Item = AdminCategory | AdminEventType

const FIELDS = ['name', 'slug', 'description', 'icon_key', 'presentation', 'sort_order'] as const

type Props = {
  kind: TaxonomyKind
  noun: string
  item: Item | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Create or edit a category / event type. The URL name (slug) is set once, on creation. */
export function TaxonomyFormDialog({ kind, noun, item, open, onOpenChange }: Props) {
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  const isCategory = kind === 'categories'
  const category = item && 'description' in item ? item : null

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    values: {
      name: item?.name ?? '',
      slug: item?.slug ?? '',
      description: category?.description ?? '',
      icon_key: category?.icon_key ?? '',
      presentation: category?.presentation ?? 'gallery',
      sort_order: String(item?.sort_order ?? 0),
    },
  })

  const mutation = useMutation({
    mutationFn: (values: z.output<typeof schema>) => {
      const payload = {
        name: values.name,
        sort_order: values.sort_order,
        ...(isCategory ? { description: values.description || null, icon_key: values.icon_key || null, presentation: values.presentation } : {}),
      }
      return item
        ? updateTaxonomy(kind, item.slug, payload)
        : createTaxonomy(kind, { ...payload, slug: values.slug || null })
    },
    onSuccess: (_, values) => {
      toast(item ? `${values.name} saved.` : `${values.name} added.`)
      void queryClient.invalidateQueries({ queryKey: adminTaxonomyKey(kind) })
      onOpenChange(false)
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setFormError(null)
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? `Edit ${noun}` : `Add ${noun}`}</DialogTitle>
          <DialogDescription>
            {item ? `Changes apply to every supplier listed under this ${noun}.` : `New ${noun}s are active straight away.`}
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="grid gap-5"
          onSubmit={handleSubmit((values) => {
            setFormError(null)
            // The API gives a second one a new URL name, and customers would see the same name twice.
            const taken = queryClient.getQueryData<Item[]>(adminTaxonomyKey(kind))?.some((other) => other.slug !== item?.slug && other.name.toLowerCase() === values.name.toLowerCase())
            if (taken) return setError('name', { message: `“${values.name}” is already in the list.` }, { shouldFocus: true })
            mutation.mutate(values)
          })}
        >
          <FormAlert error={formError} />
          <FormField id="tx-name" label="Name" error={errors.name?.message} {...register('name')} />
          {item ? (
            <div className="grid gap-2">
              <Label htmlFor="tx-slug-readonly">URL name</Label>
              <p id="tx-slug-readonly" className="text-sm text-muted-foreground">
                {item.slug} — fixed, because public links use it.
              </p>
            </div>
          ) : (
            <FormField
              id="tx-slug"
              label="URL name (optional)"
              hint="Leave empty to build it from the name. It cannot be changed later."
              error={errors.slug?.message}
              {...register('slug')}
            />
          )}
          {isCategory && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="tx-description">Description (optional)</Label>
                <textarea
                  id="tx-description"
                  rows={3}
                  className={textareaClass}
                  aria-invalid={errors.description ? true : undefined}
                  aria-describedby={errors.description ? 'tx-description-error' : undefined}
                  {...register('description')}
                />
                {errors.description && (
                  <p id="tx-description-error" className="text-sm text-destructive">
                    {errors.description.message}
                  </p>
                )}
              </div>
              <FormField
                id="tx-icon"
                label="Icon name (optional)"
                hint="An icon name, for example camera."
                error={errors.icon_key?.message}
                {...register('icon_key')}
              />
              <div className="grid gap-2">
                <Label htmlFor="tx-presentation">Profile emphasis</Label>
                <select
                  id="tx-presentation"
                  aria-describedby="tx-presentation-hint"
                  className={controlClass}
                  {...register('presentation')}
                >
                  {PRESENTATIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <p id="tx-presentation-hint" className="text-sm text-muted-foreground">How profiles whose main category is this one open.</p>
              </div>
            </>
          )}
          <FormField
            id="tx-sort"
            label="Order"
            type="number"
            inputMode="numeric"
            min={0}
            hint="Lower numbers appear first."
            error={errors.sort_order?.message}
            {...register('sort_order')}
          />
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" className="h-11" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" className="h-11" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving…' : item ? 'Save changes' : `Add ${noun}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
