import { lazy, Suspense, type ComponentType } from 'react'

/**
 * A part the page can start without: it downloads right after the first paint, and `Placeholder` holds its place until
 * then. Without a connection the placeholder stays, so a missing menu never takes the page down.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>, Placeholder: ComponentType<P>) {
  const Loaded = lazy(() => load().catch(() => Placeholder).then((component) => ({ default: component as ComponentType<object> })))
  return function Later(props: P) {
    return <Suspense fallback={<Placeholder {...props} />}><Loaded {...props} /></Suspense>
  }
}
