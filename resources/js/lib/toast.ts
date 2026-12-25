/** Short confirmation at the bottom of the screen, for an action whose result is not already visible beside the button. */
export type ToastAction = { label: string } & ({ href: string } | { onClick: () => void })
export type Toast = { id: number; message: string; tone: 'success' | 'error'; action?: ToastAction }

let current: Toast | null = null
let nextId = 1
const listeners = new Set<() => void>()

function set(value: Toast | null) {
  current = value
  listeners.forEach((listener) => listener())
}

/** Only the newest message shows: a second one replaces the first, so messages never pile up over the page. */
export function toast(message: string, options: { tone?: Toast['tone']; action?: ToastAction } = {}) {
  set({ id: nextId++, message, tone: options.tone ?? 'success', action: options.action })
}

export const dismissToast = () => set(null)
export const currentToast = () => current
export function subscribeToToasts(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
