/**
 * The title and description the server wrote for the address the visitor opened (PageController). They name the town and
 * the service, so a page keeps them instead of its own shorter ones. Imported by app.tsx: read before any page renders.
 */
const read = () => ({
  address: window.location.pathname + window.location.search,
  title: document.title,
  description: document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? '',
})
const served = read()

/** Null for another address, and for a page the server gave only the general title. */
export function servedSeo() {
  const here = window.location.pathname + window.location.search
  return served.address === here && served.title && !served.title.startsWith('foreventsPh |') ? served : null
}
