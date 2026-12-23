/** Copy text; only true when the browser really copied (no clipboard on plain http, or permission denied). */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard) return false
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * Web Share when the browser has it, else copy `copyUrl`. Returns the note to show:
 * '' after a native share sheet, otherwise 'Link copied' or 'Copy failed'.
 */
export async function shareLink(title: string, url: string, copyUrl = url): Promise<string> {
  if (navigator.share) {
    await navigator.share({ title, url }).catch(() => undefined)
    return ''
  }
  return (await copyToClipboard(copyUrl)) ? 'Link copied' : 'Copy failed'
}

/** Facebook's own share window for a page; it reads the preview page's Open Graph tags. */
export const facebookShareUrl = (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`

/** The server's preview page: it carries Open Graph tags (Facebook does not run the app) and redirects to the profile. */
export function supplierShareUrl(slug: string, photoId?: string) {
  return `${window.location.origin}/share/suppliers/${encodeURIComponent(slug)}${photoId ? `?photo=${encodeURIComponent(photoId)}` : ''}`
}
