import { z } from 'zod'

/** Client-side checks mirror the Laravel Form Requests (UX only; the API is authoritative). */
const email = z.string().trim().min(1, 'Enter your email address.').email('Enter an email address like name@example.com.')
const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Keep your password under 72 characters.')

export const businessSchema = z.object({
  business_name: z.string().trim().min(2, 'Enter the name of your business.').max(150, 'Keep this under 150 characters.'),
  accept_terms: z.boolean().refine((value) => value, 'Please agree to the Terms of Use and Privacy Notice.'),
})

export const consentSchema = businessSchema.pick({ accept_terms: true })

export const accountSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(100, 'Keep this under 100 characters.'),
  mobile_number: z
    .string()
    .trim()
    .refine((value) => value === '' || /^(09|\+639)\d{9}$/.test(value.replace(/[\s-]/g, '')), 'Enter a Philippine mobile number, like 09171234567.'),
})

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.'),
  remember: z.boolean(),
})

export const forgotPasswordSchema = z.object({ email })

export const resetPasswordSchema = z
  .object({
    password: newPassword,
    password_confirmation: z.string().min(1, 'Repeat your password.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ['password_confirmation'],
    message: 'The passwords do not match.',
  })

export type BusinessValues = z.infer<typeof businessSchema>
export type ConsentValues = z.infer<typeof consentSchema>
export type AccountValues = z.infer<typeof accountSchema>
export type LoginValues = z.infer<typeof loginSchema>
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>
