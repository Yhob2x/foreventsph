import { createBrowserRouter, type RouteObject } from 'react-router'
import { RequireSupplier } from '@/components/auth/require-supplier'
import { PublicLayout } from '@/layouts/public-layout'
import { ForgotPasswordPage } from '@/pages/auth/forgot-password'
import { ResetPasswordPage } from '@/pages/auth/reset-password'
import { VerifyEmailPage } from '@/pages/auth/verify-email'
import { HomePage } from '@/pages/home'
import { LegalPendingPage } from '@/pages/legal-pending'
import { NotFoundPage } from '@/pages/not-found'
import { SupplierLoginPage } from '@/pages/supplier/login'
import { SupplierOverviewPage } from '@/pages/supplier/overview'
import { SupplierRegisterPage } from '@/pages/supplier/register'

/**
 * Route tree (UI_UX_GUIDELINES §18). The supplier area gets its own dashboard
 * layout in WP-1.3+; customer (/account) and admin (/admin) areas come later.
 */
export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'supplier/register', element: <SupplierRegisterPage /> },
      { path: 'supplier/login', element: <SupplierLoginPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'terms', element: <LegalPendingPage title="Terms of Use" /> },
      { path: 'privacy', element: <LegalPendingPage title="Privacy Notice" /> },
      {
        path: 'supplier',
        element: <RequireSupplier />,
        children: [{ index: true, element: <SupplierOverviewPage /> }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
