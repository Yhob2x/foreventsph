import { createBrowserRouter, type RouteObject } from 'react-router'
import { PublicLayout } from '@/layouts/public-layout'
import { HomePage } from '@/pages/home'
import { NotFoundPage } from '@/pages/not-found'

/**
 * Route tree. Customer (/account), supplier (/supplier) and admin (/admin)
 * areas get their own layouts and guards in later phases.
 */
export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
