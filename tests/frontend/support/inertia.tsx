/**
 * Test double for `@inertiajs/react` (mocked in setup.ts). The current page lives in memory: a server
 * visit (`router.visit`, `Link`) resolves the next page through the route table in render-with-providers,
 * which mirrors routes/web.php; a client-side visit (`router.push`/`replace`) only changes the URL.
 * Server-side redirects and guards are covered by the PHP page tests.
 */
import { forwardRef, useSyncExternalStore, type AnchorHTMLAttributes, type ComponentType } from 'react'

export type TestPage = { component: string; url: string; props: Record<string, unknown> }
type Resolver = (url: string) => TestPage

let page: TestPage = { component: 'home', url: '/', props: {} }
let resolve: Resolver = (url) => ({ ...page, url })
const listeners = new Set<() => void>()
const beforeVisit = new Set<(event: CustomEvent) => void>()

function show(next: TestPage) {
  page = next
  window.history.replaceState(null, '', next.url)
  listeners.forEach((listener) => listener())
}

export function startTestPages(resolver: Resolver, url: string) {
  resolve = resolver
  show(resolver(url))
}

export function usePage<T = Record<string, unknown>>() {
  const current = useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, () => page)
  return current as unknown as TestPage & { props: T }
}

type ClientVisit = { url?: string }

export const router = {
  cancelAll: () => {},
  /** Like Inertia, a "before" listener can stop a visit (unsaved changes). */
  visit: (url: string) => {
    const event = new CustomEvent('before', { cancelable: true, detail: { visit: { prefetch: false } } })
    beforeVisit.forEach((listener) => listener(event))
    if (!event.defaultPrevented) show(resolve(url))
  },
  on: (name: string, listener: (event: CustomEvent) => void) => {
    if (name === 'before') beforeVisit.add(listener)
    return () => void beforeVisit.delete(listener)
  },
  get: (url: string) => show(resolve(url)),
  /** react-router name kept for older tests. */
  navigate: (url: string) => show(resolve(url)),
  push: ({ url }: ClientVisit) => url && show({ ...page, url }),
  replace: ({ url }: ClientVisit) => url && show({ ...page, url }),
  /** react-router style view of the URL, so assertions read `router.state.location.pathname`. */
  state: {
    get location() {
      const { pathname, search, hash } = new URL(page.url, window.location.origin)
      return { pathname, search, hash }
    },
  },
}

export const Link = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; as?: ComponentType; replace?: boolean; preserveState?: boolean; preserveScroll?: boolean }>(
  function Link({ href, onClick, as: _as, replace: _replace, preserveState: _state, preserveScroll: _scroll, ...rest }, ref) {
    return (
      <a
        ref={ref}
        href={href}
        {...rest}
        onClick={(event) => {
          onClick?.(event)
          if (event.defaultPrevented || event.metaKey || event.ctrlKey) return
          event.preventDefault()
          router.visit(href)
        }}
      />
    )
  },
)
