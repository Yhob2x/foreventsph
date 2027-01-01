import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { router, startTestPages, usePage, type TestPage } from './inertia'
import { layoutFor, loadLayout } from '@/layouts/layout-for'
import { QueryProvider } from '@/providers/query-provider'
import { Toaster } from '@/components/ui/toaster'

const pages = import.meta.glob<{ default: ComponentType<Record<string, unknown>> }>('/resources/js/pages/**/*.tsx', { eager: true })
// The app loads a layout together with its page; tests render at once.
await Promise.all(['admin/overview', 'supplier/profile'].map(loadLayout))

const TABS = 'photos|services|calendar|inquiries|leads|promo|verification|dashboard|recognition|plan'

export const CONTACT_CONSENT = 'I agree that foreventsPh will share my name, email address and mobile number with {supplier_name}.'

/** URL → Inertia page, mirroring routes/web.php (without its guards and redirects). */
const ROUTES: [RegExp, string, (match: RegExpMatchArray) => Record<string, unknown>][] = [
  [/^\/$/, 'home', () => ({})],
  [/^\/(about|contact|help|terms|privacy|topics|account)$/, '', () => ({})],
  [/^\/account\/saved$/, 'account-saved', () => ({})],
  [/^\/account\/inquiries$/, 'account-inquiries', () => ({})],
  [/^\/account\/support$/, 'account-support', () => ({})],
  [/^\/account\/support\/new$/, 'account-support-new', () => ({})],
  [/^\/account\/support\/([0-9A-Za-z]{26})$/, 'account-support-ticket', (m) => ({ id: m[1] })],
  [/^\/admin\/support\/([0-9A-Za-z]{26})$/, 'admin/support-ticket', (m) => ({ id: m[1] })],
  [/^\/admin\/content$/, 'admin/content', () => ({})],
  [/^\/admin\/content\/(new|library|templates)$/, 'admin/content-', () => ({})],
  [/^\/admin\/content\/posts\/([0-9A-Za-z]{26})$/, 'admin/content-post', (m) => ({ id: m[1] })],
  [/^\/account\/notifications$/, 'account-notifications', () => ({})],
  [/^\/account\/event-requests$/, 'account-event-requests', () => ({ contactConsent: CONTACT_CONSENT })],
  [/^\/account\/proposals\/([0-9A-Za-z]{26})$/, 'account-proposal', (m) => ({ id: m[1], contactConsent: CONTACT_CONSENT })],
  [/^\/account\/event-requests\/new$/, 'account-event-request-new', () => ({ consent: 'I agree that foreventsPh will share my event details with matching suppliers.', applicationsConsent: 'Also let other verified suppliers apply.' })],
  [/^\/account\/plans$/, 'account-plans', () => ({})],
  [/^\/account\/plans\/new$/, 'account-plan-new', () => ({ eventTypes: [{ slug: 'wedding', name: 'Wedding' }] })],
  [/^\/account\/plans\/([0-9A-Za-z]{26})(?:\/([a-z-]+))?$/, 'account-plan', (m) => ({ id: m[1], tab: m[2] ?? 'overview', contactConsent: CONTACT_CONSENT })],
  [/^\/event-plans\/invite\/([A-Za-z0-9]{48})$/, 'event-plan-invite', (m) => ({ token: m[1] })],
  [/^\/sign-in$/, 'auth/sign-in', () => ({})],
  [/^\/(forgot-password|reset-password|verify-email)$/, 'auth/', () => ({})],
  [/^\/supplier\/(login|register)$/, 'supplier/login', () => ({})],
  [/^\/admin\/login$/, 'admin/login', () => ({})],
  [/^\/categories\/([^/]+)$/, 'public/category', (m) => ({ slug: m[1] })],
  [/^\/locations\/([^/]+)$/, 'public/location', (m) => ({ slug: m[1] })],
  [/^\/guides$/, 'public/guides', () => ({})],
  [/^\/suppliers\/([^/]+)$/, 'public/supplier', (m) => ({ slug: m[1] })],
  [/^\/(event-planner|event-plans|full-packages)$/, 'public/', () => ({})],
  [/^\/event-plans\/([^/]+)$/, 'public/event-plan', (m) => ({ slug: m[1] })],
  [/^\/supplier\/invite\/([A-Za-z0-9]{48})$/, 'supplier/invite', (m) => ({ token: m[1] })],
  [/^\/supplier\/welcome$/, 'supplier/welcome', () => ({})],
  [/^\/supplier\/([^/]+)\/preview$/, 'public/supplier', (m) => ({ slug: m[1], preview: '01JFG8Z0Q5T7N4W3K2H1M9P6RX' })],
  [/^\/supplier\/profile$/, 'supplier/profile', () => ({})],
  [new RegExp(`^/supplier/([^/]+)(?:/(${TABS}))?$`), 'supplier/profile', (m) => ({ slug: m[1], tab: m[2] ?? null })],
  [/^\/admin$/, 'admin/overview', () => ({})],
  [/^\/admin\/taxonomy\/event-types\/([^/]+)\/starter$/, 'admin/event-plan-starter', (m) => ({ slug: m[1] })],
  [/^\/admin\/taxonomy\/(categories|event-types|locations)$/, 'admin/', () => ({})],
  [/^\/admin\/verifications$/, 'admin/verification-queue', () => ({})],
  [/^\/admin\/publication-review$/, 'admin/publication-queue', () => ({})],
  [/^\/admin\/(audit-logs|users|suppliers|inquiries|best-of|messages|reports|review-requests|event-requests|kpis|plans|payments|featured|search|search-words|promo-templates|event-plans|event-plan-analytics|two-factor|guides|market|support)$/, 'admin/', () => ({})],
]

function resolveUrl(url: string): TestPage {
  const { pathname } = new URL(url, window.location.origin)
  for (const [pattern, component, props] of ROUTES) {
    const match = pathname.match(pattern)
    // A component ending in '', '/' or '-' takes its name from the URL's first captured segment.
    if (match) return { component: component === '' || /[/-]$/.test(component) ? `${component}${match[1]}` : component, url, props: props(match) }
  }
  return { component: 'not-found', url, props: {} }
}

function TestApp() {
  const { component, props } = usePage()
  const Page = pages[`/resources/js/pages/${component}.tsx`]?.default
  if (!Page) throw new Error(`No page component: ${component}`)
  const Layout = layoutFor(component) as ComponentType<{ children: ReactNode }> | null
  const content = <Page key={component} {...props} />
  return <>{Layout ? <Layout>{content}</Layout> : content}<Toaster /></>
}

/** A page inside the app's own QueryProvider, for behavior that depends on its settings. */
export function renderRouteInApp(path: string) {
  startTestPages(resolveUrl, path)
  return render(<QueryProvider><TestApp /></QueryProvider>)
}

/** `props`: extra server props for the first page. */
export function renderRoute(path = '/', props: Record<string, unknown> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  startTestPages((url) => {
    const page = resolveUrl(url)
    return url === path ? { ...page, props: { ...page.props, ...props } } : page
  }, path)
  const view = render(
    <QueryClientProvider client={queryClient}>
      <TestApp />
    </QueryClientProvider>,
  )
  return Object.assign(view, { router, queryClient })
}

/** One component with a fresh TanStack Query client (components that call useMe, e.g. the inquiry dialog). */
export function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}
