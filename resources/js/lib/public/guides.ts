type Named = { slug: string; name: string }

/** Mirrors PageController::guideCard (WP-5.2). */
export type Guide = { slug: string; title: string; summary: string; event_type: Named | null; category: Named | null; location: Named | null; updated_at: string }

/** The supplier list a guide leads to: its service, town and event type. */
export function guideSuppliersHref({ category, location, event_type }: Pick<Guide, 'category' | 'location' | 'event_type'>) {
  const path = category && location ? `/locations/${location.slug}/${category.slug}` : category ? `/categories/${category.slug}` : location ? `/locations/${location.slug}` : '/'
  return `${path}?${new URLSearchParams({ view: 'suppliers', ...(event_type ? { event: event_type.slug } : {}) })}`
}
