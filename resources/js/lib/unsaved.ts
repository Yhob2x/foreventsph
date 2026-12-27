import { createContext } from 'react'

/** Which sections inside a dialog hold unsaved text, so closing it can ask first (UI_UX_GUIDELINES §11). */
export const UnsavedContext = createContext<Set<string> | null>(null)

export const confirmDiscard = () => window.confirm('You have changes that are not saved. Close without saving them?')
