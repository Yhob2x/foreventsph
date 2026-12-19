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
import { AdminVerificationQueuePage } from '@/pages/admin/verification-queue'
import { AdminPublicationQueuePage } from '@/pages/admin/publication-queue'
import { AdminAuditLogsPage } from '@/pages/admin/audit-logs'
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
import { SupplierVerificationPage } from '@/pages/supplier/verification'

export const routes: RouteObject[] = [
  { element: <PublicLayout />, children: [
    { index: true, element: <HomePage /> },
    { path: 'explore', lazy: async () => { const m = await import('@/pages/public/directory'); return { Component: m.DirectoryPage } } },
    { path: 'categories/:slug', lazy: async () => { const m = await import('@/pages/public/category'); return { Component: m.CategoryPage } } },
    { path: 'locations/:slug', lazy: async () => { const m = await import('@/pages/public/location'); return { Component: m.LocationPage } } },
    { path: 'suppliers/:slug', lazy: async () => { const m = await import('@/pages/public/supplier'); return { Component: m.SupplierPage } } },
    { path: 'supplier/register', element: <SupplierRegisterPage /> },
    { path: 'supplier/login', element: <SupplierLoginPage /> },
    { path: 'admin/login', element: <AdminLoginPage /> },
    { path: 'forgot-password', element: <ForgotPasswordPage /> },
    { path: 'reset-password', element: <ResetPasswordPage /> },
    { path: 'verify-email', element: <VerifyEmailPage /> },
    { path: 'terms', element: <LegalPendingPage title="Terms of Use" /> },
    { path: 'privacy', element: <LegalPendingPage title="Privacy Notice" /> },
    { path: '*', element: <NotFoundPage /> },
  ] },
  { path: 'supplier', element: <RequireSupplier />, children: [{ element: <SupplierLayout />, children: [
    { index: true, element: <SupplierOverviewPage /> }, { path: 'profile', element: <SupplierProfilePage /> },
    { path: 'inquiries', HydrateFallback: () => <p role="status" className="px-4 py-8 text-muted-foreground">Loading inquiries…</p>, lazy: async () => { const m = await import('@/pages/supplier/inquiries'); return { Component: m.SupplierInquiriesPage } } },
    { path: 'services-packages', HydrateFallback: () => <p role="status" className="px-4 py-8 text-muted-foreground">Loading services and packages…</p>, lazy: async () => { const m = await import('@/pages/supplier/services-packages'); return { Component: m.SupplierServicesPackagesPage } } },
    { path: 'portfolio', HydrateFallback: () => <p role="status" className="px-4 py-8 text-muted-foreground">Loading portfolio…</p>, lazy: async () => { const m = await import('@/pages/supplier/portfolio'); return { Component: m.SupplierPortfolioPage } } },
    { path: 'verification', element: <SupplierVerificationPage /> },
  ] }] },
  { path: 'admin', element: <RequireAdmin />, children: [{ element: <AdminLayout />, children: [
    { index: true, element: <AdminOverviewPage /> }, { path: 'taxonomy/categories', element: <AdminCategoriesPage /> },
    { path: 'taxonomy/event-types', element: <AdminEventTypesPage /> }, { path: 'taxonomy/locations', element: <AdminLocationsPage /> },
    { path: 'verifications', element: <AdminVerificationQueuePage /> }, { path: 'publication-review', element: <AdminPublicationQueuePage /> },
    { path: 'audit-logs', element: <AdminAuditLogsPage /> },
  ] }] },
]
export const router = createBrowserRouter(routes)
