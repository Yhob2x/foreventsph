import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { readOnlyField } from '@/components/supplier/field-class'
import { SavedNote, SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusinessSaved } from '@/hooks/use-business'
import type { ApiError } from '@/lib/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { updateBusiness, type Business } from '@/lib/supplier/api'
import { recheckHint } from '@/lib/supplier/status'
import { useReportUnsaved } from '@/hooks/use-leave-warning'

const DESCRIPTION_MIN = 80
const DESCRIPTION_MAX = 5000

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your business name.').max(150, 'Keep the name under 150 characters.'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Enter a profile link name.')
    .max(160, 'Keep the profile link under 160 characters.')
    // People paste their own website here; send them to the right field instead of a regex error.
    .refine((v) => !/[./:]/.test(v), 'This is your foreventsPh profile link, not your website. Add your website under Contact and links.')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens only, for example lens-and-light.'),
  tagline: z.string().trim().max(160, 'Keep the tagline under 160 characters.'),
  description: z.string().trim().max(DESCRIPTION_MAX, 'Keep the description under 5,000 characters.'),
  years_in_business: z
    .string()
    .trim()
    .refine((value) => value === '' || (/^\d+$/.test(value) && Number(value) <= 100), 'Enter a number from 0 to 100.'),
})

type Values = z.infer<typeof schema>
const FIELDS = ['name', 'slug', 'tagline', 'description', 'years_in_business'] as const

export function DetailsSection({ business }: { business: Business }) {
  const saved = useBusinessSaved()
  const { select } = useActiveBusiness()
  const owner = business.role === 'owner'
  const [formError, setFormError] = useState<ApiError | null>(null)
  const [justSaved, setJustSaved] = useState(false)

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      name: business.name,
      slug: business.slug,
      tagline: business.tagline ?? '',
      description: business.description ?? '',
      years_in_business: business.years_in_business?.toString() ?? '',
    },
  })

  const mutation = useMutation({
    mutationFn: (values: Values) =>
      updateBusiness(business.id, {
        // Owner-only (BR-030): the server refuses a change by an editor.
        ...(owner && { name: values.name, slug: values.slug }),
        tagline: values.tagline || null,
        description: values.description || null,
        years_in_business: values.years_in_business === '' ? null : Number(values.years_in_business),
      }),
    onSuccess: (result) => {
      // The page address still has the old link name: keep this business open, not the account's first one.
      if (result.slug !== business.slug) select(business.id)
      saved(result)
      setJustSaved(true)
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
  })
  useReportUnsaved(isDirty && !mutation.isPending) // a save in progress finishes after closing

  const descriptionLength = (useWatch({ control, name: 'description' }) ?? '').trim().length
  const slugChanged = useWatch({ control, name: 'slug' }) !== business.slug

  return (
    <SectionCard id="details" title="Business details" description="How customers will recognise and find you.">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={handleSubmit((values) => {
          setFormError(null)
          setJustSaved(false)
          mutation.mutate(values)
        })}
      >
        <FormAlert error={formError} />
        <FormField id="biz-name" label="Business name" hint={recheckHint(business, 'the name')} {...(!owner && readOnlyField)} error={errors.name?.message} {...register('name')} />
        <FormField
          id="biz-slug"
          label="foreventsPh profile link"
          hint={
            slugChanged
              ? 'Links to your old address will keep working and send visitors to the new one.'
              : `Your page on foreventsPh: ${window.location.origin}/suppliers/${business.slug}. Lowercase letters, numbers and hyphens. Your own website goes under Contact and links.`
          }
          {...(!owner && readOnlyField)}
          error={errors.slug?.message}
          {...register('slug')}
        />
        <FormField
          id="biz-tagline"
          label="Tagline (optional)"
          hint="One line about what you do and where, for example: Buffet catering in southern Negros."
          error={errors.tagline?.message}
          {...register('tagline')}
        />
        <div className="grid gap-2">
          <Label htmlFor="biz-description">About your business</Label>
          <textarea
            id="biz-description"
            rows={6}
            className="rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={`biz-description-hint${errors.description ? ' biz-description-error' : ''}`}
            {...register('description')}
          />
          <p id="biz-description-hint" className="text-sm text-muted-foreground">
            {descriptionLength < DESCRIPTION_MIN
              ? `At least ${DESCRIPTION_MIN} characters counts towards a complete profile (${descriptionLength} so far).`
              : `${descriptionLength} characters.`}
          </p>
          {errors.description && (
            <p id="biz-description-error" className="text-sm text-destructive">
              {errors.description.message}
            </p>
          )}
        </div>
        <FormField
          id="biz-years"
          label="Years in business (optional)"
          inputMode="numeric"
          className="h-11 w-32"
          error={errors.years_in_business?.message}
          {...register('years_in_business')}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" size="lg" className="h-11" disabled={mutation.isPending || !isDirty}>
            {mutation.isPending ? 'Saving…' : 'Save details'}
          </Button>
          <SavedNote show={justSaved && !isDirty} />
        </div>
      </form>
    </SectionCard>
  )
}
