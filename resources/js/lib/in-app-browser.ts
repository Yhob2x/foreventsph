/**
 * Whether the page is open inside another app (Messenger, Facebook, Instagram, TikTok, an Android web view). Google
 * refuses sign-in there: https://developers.google.com/identity/protocols/oauth2/policies#browsers
 */
export const isInAppBrowser = (userAgent = navigator.userAgent) =>
  /\bFB(AN|AV|_IAB)\b|Messenger|Instagram|musical_ly|BytedanceWebview|\bLine\/|\bTwitter|; wv\)/i.test(userAgent)
