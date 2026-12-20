import type { ComponentType } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { SupplierTabRedirect } from '@/components/supplier/tab-redirect'
import { RequireAdmin } from '@/components/auth/require-admin'
import { RequireSupplier } from '@/components/auth/require-supplier'
import { PublicLayout } from '@/layouts/public-layout'
import { AdminLoginPage } from '@/pages/admin/login'
import { ForgotPasswordPage } from '@/pages/auth/forgot-password'
import { ResetPasswordPage } from '@/pages/auth/reset-password'
import { VerifyEmailPage } from '@/pages/auth/verify-email'
import { HomePage } from '@/pages/home'
import { AboutPage } from '@/pages/about'
import { ContactPage } from '@/pages/contact'
import { PrivacyPage, TermsPage } from '@/pages/legal'
import { NotFoundPage } from '@/pages/not-found'
import { SupplierLoginPage } from '@/pages/supplier/login'

// Supplier and admin screens load on demand so public visitors never download them (KI-004).
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K): Pick<RouteObject, 'lazy' | 'HydrateFallback'> {
  return { HydrateFallback: () => <p role="status" className="px-4 py-8 text-muted-foreground">Loading…</p>, lazy: async () => ({ Component: (await load())[name] }) }
}

export const routes: RouteObject[] = [
  { element: <PublicLayout />, children: [
    { index: true, element: <HomePage /> },
    { path: 'explore', lazy: async () => { const m = await import('@/pages/public/directory'); return { Component: m.DirectoryPage } } },
    { path: 'categories/:slug', lazy: async () => { const m = await import('@/pages/public/category'); return { Component: m.CategoryPage } } },
    { path: 'locations/:slug', lazy: async () => { const m = await import('@/pages/public/location'); return { Component: m.LocationPage } } },
    { path: 'suppliers/:slug', lazy: async () => { const m = await import('@/pages/public/supplier'); return { Component: m.SupplierPage } } },
    { path: 'sign-in', ...page(() => import('@/pages/auth/sign-in'), 'SignInPage') },
    { path: 'account', ...page(() => import('@/pages/account'), 'AccountPage') },
    { path: 'account/saved', ...page(() => import('@/pages/account-saved'), 'AccountSavedPage') },
    { path: 'topics', ...page(() => import('@/pages/topics'), 'TopicsPage') },
    { path: 'supplier/register', element: <SupplierLoginPage /> },
    { path: 'supplier/login', element: <SupplierLoginPage /> },
    { path: 'admin/login', element: <AdminLoginPage /> },
    { path: 'forgot-password', element: <ForgotPasswordPage /> },
    { path: 'reset-password', element: <ResetPasswordPage /> },
    { path: 'verify-email', element: <VerifyEmailPage /> },
    { path: 'about', element: <AboutPage /> },
    { path: 'contact', element: <ContactPage /> },
    { path: 'terms', element: <TermsPage /> },
    { path: 'privacy', element: <PrivacyPage /> },
    { path: '*', element: <NotFoundPage /> },
  ] },
  { path: 'supplier', element: <RequireSupplier />, children: [{ path: 'welcome', ...page(() => import('@/pages/supplier/welcome'), 'SupplierWelcomePage') }, { ...page(() => import('@/layouts/supplier-layout'), 'SupplierLayout'), children: [
    { index: true, element: <SupplierTabRedirect tab="dashboard" /> },
    { path: 'profile', ...page(() => import('@/pages/supplier/profile'), 'SupplierProfilePage') },
    { path: 'inquiries', element: <SupplierTabRedirect tab="inquiries" /> },
    { path: 'services-packages', element: <SupplierTabRedirect tab="services" /> },
    { path: 'portfolio', element: <SupplierTabRedirect tab="photos" /> },
    { path: 'verification', element: <SupplierTabRedirect tab="verification" /> },
    // The supplier's own profile lives at their business slug; /supplier/profile redirects there.
    { path: ':slug', ...page(() => import('@/pages/supplier/profile'), 'SupplierProfilePage'), children: [
      // Photo uploads open under the Work tab, so the supplier never leaves their profile.
      { path: 'photos', ...page(() => import('@/pages/supplier/portfolio'), 'SupplierPortfolioPage') },
      { path: 'services', ...page(() => import('@/pages/supplier/services-packages'), 'SupplierServicesPackagesPage') },
      { path: 'inquiries', ...page(() => import('@/pages/supplier/inquiries'), 'SupplierInquiriesPage') },
      { path: 'verification', ...page(() => import('@/pages/supplier/verification'), 'SupplierVerificationPage') },
      { path: 'dashboard', ...page(() => import('@/pages/supplier/overview'), 'SupplierOverviewPage') },
    ] },
  ] }] },
  { path: 'admin', element: <RequireAdmin />, children: [{ ...page(() => import('@/layouts/admin-layout'), 'AdminLayout'), children: [
    { index: true, ...page(() => import('@/pages/admin/overview'), 'AdminOverviewPage') },
    { path: 'taxonomy/categories', ...page(() => import('@/pages/admin/categories'), 'AdminCategoriesPage') },
    { path: 'taxonomy/event-types', ...page(() => import('@/pages/admin/event-types'), 'AdminEventTypesPage') },
    { path: 'taxonomy/locations', ...page(() => import('@/pages/admin/locations'), 'AdminLocationsPage') },
    { path: 'verifications', ...page(() => import('@/pages/admin/verification-queue'), 'AdminVerificationQueuePage') },
    { path: 'publication-review', ...page(() => import('@/pages/admin/publication-queue'), 'AdminPublicationQueuePage') },
    { path: 'audit-logs', ...page(() => import('@/pages/admin/audit-logs'), 'AdminAuditLogsPage') },
    { path: 'two-factor', ...page(() => import('@/pages/admin/two-factor'), 'AdminTwoFactorPage') },
  ] }] },
]
export const router = createBrowserRouter(routes)
