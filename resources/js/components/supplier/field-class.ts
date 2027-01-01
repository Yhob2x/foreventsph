export { fieldClass } from '@/components/ui/field-class'

/** Name, profile link and contact details of the business: an editor sees them but cannot change them (BR-030). */
export const readOnlyField = { readOnly: true, hint: 'Only the owner can change this.', className: 'h-11 bg-muted' } as const
