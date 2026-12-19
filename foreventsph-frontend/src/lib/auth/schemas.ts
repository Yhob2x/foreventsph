import { z } from 'zod'

/** Client-side checks mirror the Laravel Form Requests (UX only; the API is authoritative). */
const email = z.string().trim().min(1, 'Enter your email address.').email('Enter an email address like name@example.com.')
const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Keep your password under 72 characters.')

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name.').max(100, 'Keep this under 100 characters.'),
    email,
    business_name: z
      .string()
      .trim()
      .min(2, 'Enter the name of your business.')
      .max(150, 'Keep this under 150 characters.'),
    password: newPassword,
    password_confirmation: z.string().min(1, 'Repeat your password.'),
    accept_terms: z.boolean().refine((value) => value, 'Please agree to the Terms of Use and Privacy Notice.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ['password_confirmation'],
    message: 'The passwords do not match.',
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

export type RegisterValues = z.infer<typeof registerSchema>
export type LoginValues = z.infer<typeof loginSchema>
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>
