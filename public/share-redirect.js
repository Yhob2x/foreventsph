// Sends people on from a link-preview page. A file, because the content security policy blocks inline scripts.
location.replace(document.querySelector('a').href)
