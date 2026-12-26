export { cn } from "cn"

/** People type these addresses: unescaped, `x?bcc=…@…` would add a recipient to the mail. */
export const mailto = (email: string) => `mailto:${encodeURIComponent(email).replaceAll('%40', '@')}`
