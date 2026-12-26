const HOSTS = ['facebook.com', 'fb.com', 'm.facebook.com', 'web.facebook.com']
const RESERVED = ['pages', 'groups', 'events', 'watch', 'share', 'sharer', 'login', 'marketplace', 'people', 'photo', 'photos', 'reel', 'reels', 'stories', 'story', 'videos', 'hashtag', 'help', 'messages']

/** Not URL.canParse: older phones do not have it. */
function parse(value: string) {
  try { return new URL(value) } catch { return null }
}

/** The Messenger link of a Facebook Page link, or null. Mirrors App\Support\Suppliers\FacebookMessengerUrl; the server decides. */
export function messengerUrl(value: string): string | null {
  const url = parse(value)
  if (!url || !HOSTS.includes(url.hostname.toLowerCase().replace(/^www\./, ''))) return null
  const segments = url.pathname.split('/').filter(Boolean)
  const first = segments[0] ?? ''
  const kind = first.toLowerCase()

  // A Page without a username: /profile.php?id=N, /people/Name/N or /N.
  const number = kind === 'profile.php' ? url.searchParams.get('id') : kind === 'people' ? segments[2] : first
  if (number && /^[1-9]\d{4,19}$/.test(number)) return `https://m.me/${number}`

  return RESERVED.includes(kind) || !/^(?=.*[A-Za-z])[A-Za-z0-9.]{3,100}$/.test(first) || /\.php$/i.test(first) ? null : `https://m.me/${first}`
}

/** Why a link cannot be used; the same words as the server's. */
export const facebookLinkProblem = (value: string) =>
  /^\/+groups(\/|$)/i.test(parse(value)?.pathname ?? '')
    ? 'This link is inside a Facebook group. Open your business Page and copy its link instead.'
    : 'Use the link of your Facebook Page, like facebook.com/yourpage or facebook.com/profile.php?id=12345. Links to a post, photo or shared item do not work.'
