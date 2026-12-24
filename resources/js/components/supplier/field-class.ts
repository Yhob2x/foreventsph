/** Native textarea/select styling that matches components/ui/input.tsx (border, radius, focus ring). */
export const fieldClass = 'w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30'

/** Name, profile link and contact details of the business: an editor sees them but cannot change them (BR-030). */
export const readOnlyField = { readOnly: true, hint: 'Only the owner can change this.', className: 'h-11 bg-muted' } as const
