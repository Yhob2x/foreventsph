import { createInertiaApp } from '@inertiajs/react'
import type { ComponentType } from 'react'
import { ErrorBoundary } from '@/components/error-boundary'
import { Toaster } from '@/components/ui/toaster'
import { installBackToClose } from '@/hooks/use-back-to-close'
import { layoutFor, loadLayout } from '@/layouts/layout-for'
import '@/lib/served-page' // first, while the document is as the server sent it
import { installFieldMessages } from '@/lib/field-messages'
import { installAppPrompt } from '@/lib/install-app'
import { installFailedPageMessage, installMissingFileReload, installPageAnnouncer } from '@/lib/page-events'
import { QueryProvider } from '@/providers/query-provider'
import '../css/app.css'

const pages = import.meta.glob<{ default: ComponentType }>('./pages/**/*.tsx')

installBackToClose() // before Inertia adds its own Back handling
installMissingFileReload()
installFailedPageMessage()
installPageAnnouncer()
installFieldMessages()
installAppPrompt()

void createInertiaApp({
  title: (title) => title,
  resolve: async (name) => {
    const load = pages[`./pages/${name}.tsx`]
    if (!load) throw new Error(`Unknown page: ${name}`)
    const [page] = await Promise.all([load(), loadLayout(name)])
    return page.default
  },
  layout: layoutFor,
  strictMode: true,
  withApp: (app) => <ErrorBoundary><QueryProvider>{app}<Toaster /></QueryProvider></ErrorBoundary>,
  progress: { color: '#0F766E' },
})

// Installable app (PWA): the worker caches built assets and the offline page only.
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js', { scope: '/' })
