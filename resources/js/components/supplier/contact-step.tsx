import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { FacebookLinkHelp, facebookPageUrl } from '@/components/supplier/contact-section'
import { fieldClass, readOnlyField } from '@/components/supplier/field-class'
import { SectionCard } from '@/components/supplier/section-card'
import { StepNav, type FormStep } from '@/components/supplier/step-nav'
import { Label } from '@/components/ui/label'
import { useBusinessSaved } from '@/hooks/use-business'
import type { ApiError } from '@/lib/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { updateBusiness, type Business } from '@/lib/supplier/api'
import { recheckHint } from '@/lib/supplier/status'
import type { PublicLocation } from '@/lib/taxonomy/public'
import { useReportUnsaved } from '@/hooks/use-leave-warning'

const schema = z.object({ base_location: z.string(), facebook_url: facebookPageUrl.refine((value) => value !== '', 'Add your Facebook link, so customers can message you.') })
/** The Facebook link is the owner's (BR-030): an editor only sees it. */
const editorSchema = schema.extend({ facebook_url: z.string() })

/** The two contact details that matter before going live; the rest stay in the edit dialog (ContactSection). */
export function ContactStep({ business, places, step }: { business: Business; places: PublicLocation[]; step: FormStep }) {
  const saved = useBusinessSaved()
  const owner = business.role === 'owner'
  const [formError, setFormError] = useState<ApiError | null>(null)
  const { control, register, handleSubmit, setError, formState: { errors, isDirty } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(owner ? schema : editorSchema),
    values: { base_location: business.base_location?.slug ?? '', facebook_url: business.facebook_url ?? '' },
  })
  const facebook = useWatch({ control, name: 'facebook_url' })
  const mutation = useMutation({
    mutationFn: ({ base_location, facebook_url }: z.infer<typeof schema>) => updateBusiness(business.id, { base_location: base_location || null, ...(owner && { facebook_url }) }),
    onSuccess: (result) => { saved(result); step.next() },
    onError: (error) => setFormError(applyServerErrors(error, setError, ['base_location', 'facebook_url'])),
  })
  useReportUnsaved(isDirty && !mutation.isPending)

  return (
    <SectionCard plain id="go-live-contact" title="Location and contact" description="Where you are based, and where customers message you.">
      <form noValidate className="grid gap-5" onSubmit={handleSubmit((values) => {
        setFormError(null)
        if (isDirty) mutation.mutate(values)
        else step.next()
      })}>
        <FormAlert error={formError} />
        <div className="grid gap-2">
          <FormField id="go-live-facebook" label="Facebook link" type="url" hint={`Your business Page or your personal profile. For example facebook.com/yourname or @yourname. ${recheckHint(business, 'this link')}`.trim()} {...(!owner && readOnlyField)} error={errors.facebook_url?.message} {...register('facebook_url')} />
          <FacebookLinkHelp typed={facebook} owner={owner} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="go-live-base">Where your business is based (optional)</Label>
          <select id="go-live-base" className={`h-11 ${fieldClass}`} aria-invalid={errors.base_location ? true : undefined} aria-describedby={errors.base_location ? 'go-live-base-error' : undefined} {...register('base_location')}>
            <option value="">Not set</option>
            {places.filter((place) => place.type === 'city' || place.type === 'municipality').map((place) => (
              <option key={place.slug} value={place.slug}>{place.name}{place.parent ? `, ${place.parent.name}` : ''}</option>
            ))}
          </select>
          {errors.base_location && <p id="go-live-base-error" className="text-sm text-destructive">{errors.base_location.message}</p>}
        </div>
        <StepNav back={step.back} pending={mutation.isPending} />
      </form>
    </SectionCard>
  )
}
