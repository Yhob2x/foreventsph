import { createBrowserRouter, type RouteObject } from 'react-router'
import { RequireAdmin } from '@/components/auth/require-admin'
import { RequireSupplier } from '@/components/auth/require-supplier'
import { AdminLayout } from '@/layouts/admin-layout'
import { SupplierLayout } from '@/layouts/supplier-layout'
import { PublicLayout } from '@/layouts/public-layout'
import { AdminCategoriesPage } from '@/pages/admin/categories'
import { AdminEventTypesPage } from '@/pages/admin/event-types'
import { AdminLocationsPage } from '@/pages/admin/locations'
import { AdminLoginPage } from '@/pages/admin/login'
import { AdminOverviewPage } from '@/pages/admin/overview'
import { ForgotPasswordPage } from '@/pages/auth/forgot-password'
import { ResetPasswordPage } from '@/pages/auth/reset-password'
import { VerifyEmailPage } from '@/pages/auth/verify-email'
import { HomePage } from '@/pages/home'
import { LegalPendingPage } from '@/pages/legal-pending'
import { NotFoundPage } from '@/pages/not-found'
import { SupplierLoginPage } from '@/pages/supplier/login'
import { SupplierOverviewPage } from '@/pages/supplier/overview'
import { SupplierProfilePage } from '@/pages/supplier/profile'
import { SupplierRegisterPage } from '@/pages/supplier/register'

/**
 * Route tree (UI_UX_GUIDELINES §18). Public pages share PublicLayout; the supplier and admin
 * areas use the dashboard shell. The customer area (/account) arrives in Phase 2.
 */
export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'supplier/register', element: <SupplierRegisterPage /> },
      { path: 'supplier/login', element: <SupplierLoginPage /> },
      { path: 'admin/login', element: <AdminLoginPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'terms', element: <LegalPendingPage title="Terms of Use" /> },
      { path: 'privacy', element: <LegalPendingPage title="Privacy Notice" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: 'supplier',
    element: <RequireSupplier />,
    children: [
      {
        element: <SupplierLayout />,
        children: [
          { index: true, element: <SupplierOverviewPage /> },
          { path: 'profile', element: <SupplierProfilePage /> },
        ],
      },
    ],
  },
  {
    path: 'admin',
    element: <RequireAdmin />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <AdminOverviewPage /> },
          { path: 'taxonomy/categories', element: <AdminCategoriesPage /> },
          { path: 'taxonomy/event-types', element: <AdminEventTypesPage /> },
          { path: 'taxonomy/locations', element: <AdminLocationsPage /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
