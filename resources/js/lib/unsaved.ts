import { createContext, use, useEffect, useId } from 'react'

/** Which sections inside a dialog hold unsaved text, so closing it can ask first (UI_UX_GUIDELINES §11). */
export const UnsavedContext = createContext<Set<string> | null>(null)

/** A form section reports whether it holds unsaved changes. Does nothing outside a provider. */
export function useReportUnsaved(dirty: boolean) {
  const sections = use(UnsavedContext)
  const id = useId()
  useEffect(() => {
    if (!sections || !dirty) return
    sections.add(id)
    return () => void sections.delete(id)
  }, [dirty, id, sections])
}

export const confirmDiscard = () => window.confirm('You have changes that are not saved. Close without saving them?')
