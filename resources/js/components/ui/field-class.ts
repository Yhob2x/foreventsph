/** One look for every text box, select, date box and text area (UI_UX_GUIDELINES §7). 16px text, or iPhones zoom in on focus. */
export const fieldClass = 'w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base font-normal text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20'
export const controlClass = `h-11 ${fieldClass}`
export const textareaClass = `min-h-20 py-2.5 ${fieldClass}`

/** For a field inside or right after a block label. The scroll margin keeps the label in view when the browser goes to a field that needs an answer. */
export const underLabelClass = `mt-2 min-h-11 scroll-mt-10 py-2 ${fieldClass}`
export const labelClass = 'block text-sm font-medium'
