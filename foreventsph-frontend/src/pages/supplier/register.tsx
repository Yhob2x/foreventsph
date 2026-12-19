import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import type { ApiError } from '@/lib/api'
import { meQueryKey, registerSupplier } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { registerSchema, type RegisterValues } from '@/lib/auth/schemas'

const FIELDS = ['name', 'email', 'business_name', 'password', 'password_confirmation', 'accept_terms'] as const

export function SupplierRegisterPage() {
  usePageTitle('List your business')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      business_name: '',
      password: '',
      password_confirmation: '',
      accept_terms: false,
    },
  })

  const mutation = useMutation({
    mutationFn: (values: RegisterValues) => registerSupplier(values),
    onSuccess: (me) => {
      queryClient.setQueryData(meQueryKey, me)
      void navigate('/supplier', { replace: true })
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
  })

  const onSubmit = handleSubmit((values) => {
    setFormError(null)
    mutation.mutate(values)
  })

  return (
    <AuthPage
      title="List your business on foreventsPh"
      intro={
        <p>
          Create a free supplier account. You can build your profile and portfolio before it goes public.
        </p>
      }
    >
      <form noValidate onSubmit={onSubmit} className="grid gap-5">
        <FormAlert error={formError} />
        <FormField id="name" label="Your full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <FormField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          id="business_name"
          label="Business name"
          autoComplete="organization"
          hint="The name customers will see. You can change it later."
          error={errors.business_name?.message}
          {...register('business_name')}
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <FormField
          id="password_confirmation"
          label="Repeat password"
          type="password"
          autoComplete="new-password"
          error={errors.password_confirmation?.message}
          {...register('password_confirmation')}
        />

        <div className="grid gap-2">
          <div className="flex items-start gap-3">
            <input
              id="accept_terms"
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-primary"
              aria-invalid={errors.accept_terms ? true : undefined}
              aria-describedby={errors.accept_terms ? 'accept_terms-error' : undefined}
              {...register('accept_terms')}
            />
            <label htmlFor="accept_terms" className="text-sm leading-6">
              I agree to the{' '}
              <Link to="/terms" className="text-brand-strong underline underline-offset-4">
                Terms of Use
              </Link>{' '}
              and the{' '}
              <Link to="/privacy" className="text-brand-strong underline underline-offset-4">
                Privacy Notice
              </Link>
              .
            </label>
          </div>
          {errors.accept_terms && (
            <p id="accept_terms-error" className="text-sm text-destructive">
              {errors.accept_terms.message}
            </p>
          )}
        </div>

        <SubmitButton pending={mutation.isPending} label="Create supplier account" pendingLabel="Creating your account…" />

        <p className="text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link to="/supplier/login" className="text-brand-strong underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </form>
    </AuthPage>
  )
}
