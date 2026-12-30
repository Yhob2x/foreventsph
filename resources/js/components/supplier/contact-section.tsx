import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { fieldClass, readOnlyField } from '@/components/supplier/field-class'
import { SaveBar, SavedNote, SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useBusinessSaved } from '@/hooks/use-business'
import type { ApiError } from '@/lib/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { updateBusiness, type Business } from '@/lib/supplier/api'
import { facebookLinkProblem, messengerUrl, pageLink } from '@/lib/supplier/messenger-url'
import { recheckHint } from '@/lib/supplier/status'
import type { PublicLocation } from '@/lib/taxonomy/public'
import { useReportUnsaved } from '@/hooks/use-leave-warning'

/** People paste "facebook.com/mypage" as often as the full link; only the https:// is missing. */
const withHttps = (value: string) => (value === '' || /^https:/i.test(value) ? value : `https://${value.replace(/^http:\/\//i, '')}`)

const optionalUrl = (message: string) =>
  z.string().trim().transform(withHttps).refine((value) => value === '' || /^https:\/\/[^\s/]+\.\S+$/i.test(value), message)

export const facebookPageUrl = z.string().trim().transform(pageLink).pipe(optionalUrl('Enter the full link to your Facebook Page or profile, starting with https://.')).superRefine((value, context) => {
  if (/^https:\/\//i.test(value) && !messengerUrl(value)) context.addIssue({ code: 'custom', message: facebookLinkProblem(value) })
})

const schema = z.object({
  base_location: z.string(),
  address_line: z.string().trim().max(255, 'Keep the address under 255 characters.'),
  show_address: z.boolean(),
  public_email: z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, 'Enter an email address like name@example.com.'),
  public_phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\(?(\+?63|0)[\d\s\-()]{9,14}$/.test(v), 'Enter a Philippine number, for example 0917 123 4567.'),
  facebook_url: facebookPageUrl,
  instagram_url: optionalUrl('Enter the full link to your Instagram page, starting with https://.'),
  tiktok_url: optionalUrl('Enter the full link to your TikTok page, starting with https://.'),
  website_url: z.string().trim().transform((v) => (/^https?:\/\//i.test(v) ? v : withHttps(v))).refine((v) => v === '' || /^https?:\/\/[^\s/]+\.\S+$/i.test(v), 'Enter a full link starting with https://.'),
})

type Values = z.infer<typeof schema>
/** An editor does not send the owner-only fields (BR-030), so an older link in them must not stop the save. */
const editorSchema = schema.extend({ public_email: z.string(), public_phone: z.string(), facebook_url: z.string(), instagram_url: z.string(), tiktok_url: z.string(), website_url: z.string() })
const FIELDS = [
  'base_location',
  'address_line',
  'show_address',
  'public_email',
  'public_phone',
  'facebook_url',
  'instagram_url',
  'tiktok_url',
  'website_url',
] as const

const orNull = (value: string) => (value === '' ? null : value)

/** Under a Facebook link field: how to create a Page, or a test of the link as it is typed now, before it is saved. */
export function FacebookLinkHelp({ typed, owner }: { typed: string; owner: boolean }) {
  const testId = useId()
  const testUrl = messengerUrl(withHttps(pageLink(typed.trim())))
  return (
    <>
      {owner && !testUrl && (
        <details className="text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-strong underline">Optional: create a free Page for your business</summary>
          <p className="mb-2 text-muted-foreground">A Page keeps customers apart from your personal chats, and everyone can see its posts.</p>
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
            <li><a href="https://www.facebook.com/pages/create" target="_blank" rel="noreferrer" className="font-medium text-brand-strong underline">Open Facebook’s Create a Page</a> and sign in with your own account. Your personal profile stays separate.</li>
            <li>Enter your business name and a category, then create the Page.</li>
            <li>Add your logo and a cover photo, so customers recognize you.</li>
            <li>Open your new Page in Chrome or Safari, copy the address at the top and paste it here.</li>
          </ol>
        </details>
      )}
      {testUrl && (
        <div className="text-sm">
          <a href={testUrl} target="_blank" rel="noreferrer" aria-describedby={testId} className="inline-flex min-h-11 items-center font-medium text-brand-strong underline">Test your Messenger link</a>
          <p id={testId} className="text-muted-foreground">Opens in a new tab. The chat must show your Page or your own name. With a personal profile, look in Message requests too: messages from people who are not your friends can land there. Then ask a friend to open it on their phone and send you “Test”.</p>
        </div>
      )}
    </>
  )
}

export function ContactSection({ business, places }: { business: Business; places: PublicLocation[] }) {
  const saved = useBusinessSaved()
  const owner = business.role === 'owner'
  const [formError, setFormError] = useState<ApiError | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const towns = places.filter((place) => place.type === 'city' || place.type === 'municipality')

  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(owner ? schema : editorSchema),
    values: {
      base_location: business.base_location?.slug ?? '',
      address_line: business.address_line ?? '',
      show_address: business.show_address,
      public_email: business.public_email ?? '',
      public_phone: business.public_phone ?? '',
      facebook_url: business.facebook_url ?? '',
      instagram_url: business.instagram_url ?? '',
      tiktok_url: business.tiktok_url ?? '',
      website_url: business.website_url ?? '',
    },
  })

  const facebook = useWatch({ control, name: 'facebook_url' })

  const mutation = useMutation({
    mutationFn: (values: Values) =>
      updateBusiness(business.id, {
        base_location: orNull(values.base_location),
        address_line: orNull(values.address_line),
        show_address: values.show_address,
        // Owner-only (BR-030): the server refuses a change by an editor.
        ...(owner && {
          public_email: orNull(values.public_email),
          public_phone: orNull(values.public_phone),
          facebook_url: orNull(values.facebook_url),
          instagram_url: orNull(values.instagram_url),
          tiktok_url: orNull(values.tiktok_url),
          website_url: orNull(values.website_url),
        }),
      }),
    onSuccess: (result) => {
      saved(result)
      setJustSaved(true)
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
  })
  useReportUnsaved(isDirty && !mutation.isPending) // a save in progress finishes after closing

  return (
    <SectionCard
      id="contact"
      title="Location and contact"
      description="Customers see the contact details you add here on your public profile."
    >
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
        <div className="grid gap-2">
          <Label htmlFor="biz-base">Where your business is based</Label>
          <select
            id="biz-base"
            className={`h-11 ${fieldClass}`}
            aria-invalid={errors.base_location ? true : undefined}
            aria-describedby={errors.base_location ? 'biz-base-error' : 'biz-base-hint'}
            {...register('base_location')}
          >
            <option value="">Not set</option>
            {towns.map((place) => (
              <option key={place.slug} value={place.slug}>
                {place.name}
                {place.parent ? `, ${place.parent.name}` : ''}
              </option>
            ))}
          </select>
          {errors.base_location ? (
            <p id="biz-base-error" className="text-sm text-destructive">
              {errors.base_location.message}
            </p>
          ) : (
            <p id="biz-base-hint" className="text-sm text-muted-foreground">
              {towns.length === 0
                ? 'No places are open yet. foreventsPh starts in City of Kabankalan.'
                : 'This is not the same as where you serve. Choose those under Service areas.'}
            </p>
          )}
        </div>
        <FormField
          id="biz-address"
          label="Street address (optional)"
          autoComplete="street-address"
          error={errors.address_line?.message}
          {...register('address_line')}
        />
        <label htmlFor="biz-show-address" className="flex min-h-11 items-center gap-3 text-sm">
          <input id="biz-show-address" type="checkbox" className="size-5 accent-primary" {...register('show_address')} />
          Show the street address on my public profile
        </label>
        <div className="grid items-start gap-5 sm:grid-cols-2">
        <FormField
          id="biz-email" {...(!owner && readOnlyField)}
          label="Public email (optional)"
          type="email"
          inputMode="email"
          error={errors.public_email?.message}
          {...register('public_email')}
        />
        <FormField
          id="biz-phone"
          label="Public phone (optional)"
          type="tel"
          inputMode="tel"
          hint="For example 0917 123 4567."
          {...(!owner && readOnlyField)}
          error={errors.public_phone?.message}
          {...register('public_phone')}
        />
        </div>
        <div className="grid gap-2">
          <FormField id="biz-facebook" label="Facebook link (required to publish)" type="url" hint={`Your business Page or your personal profile. Customers message you there in Messenger, and the link shows on your public profile. For example facebook.com/yourname, facebook.com/profile.php?id=12345 or @yourname. ${recheckHint(business, 'this link')}`.trim()} {...(!owner && readOnlyField)} error={errors.facebook_url?.message} {...register('facebook_url')} />
          <FacebookLinkHelp typed={facebook} owner={owner} />
        </div>
        <div className="grid items-start gap-5 sm:grid-cols-2">
        <FormField id="biz-instagram" {...(!owner && readOnlyField)} label="Instagram (optional)" type="url" error={errors.instagram_url?.message} {...register('instagram_url')} />
        <FormField id="biz-tiktok" {...(!owner && readOnlyField)} label="TikTok (optional)" type="url" error={errors.tiktok_url?.message} {...register('tiktok_url')} />
        </div>
        <FormField id="biz-website" {...(!owner && readOnlyField)} label="Website (optional)" type="url" error={errors.website_url?.message} {...register('website_url')} />
        <SaveBar>
          <Button type="submit" size="lg" className="h-11" disabled={mutation.isPending || !isDirty}>
            {mutation.isPending ? 'Saving…' : 'Save location and contact'}
          </Button>
          <SavedNote show={justSaved && !isDirty} />
        </SaveBar>
      </form>
    </SectionCard>
  )
}
