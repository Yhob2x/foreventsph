// Share pages (/share/suppliers/…, /rankings/…/share/…) carry the preview for Facebook, then send people on to the page
// their one link names. A file, because the content security policy refuses scripts inside a page.
location.replace(document.querySelector('a').href)
