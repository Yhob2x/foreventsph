import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const port = 9333
const origin = 'http://127.0.0.1:5174'
const targetUrl = origin + '/suppliers/sample-photo-studio'
const profile = join(tmpdir(), 'foreventsph-wp110-edge-profile')
const browser = spawn(edge, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore', windowsHide: true })

let socket
let nextId = 0
const pending = new Map()
const failures = []
function send(method, params = {}) {
  const id = ++nextId
  socket.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)) }, 10000)
    pending.set(id, { resolve, reject, timer, method })
  })
}
async function evaluate(expression, awaitPromise = false) {
  const result = await send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise, userGesture: true,
  })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Browser evaluation failed')
  return result.result?.value
}
async function waitFor(check, label, timeout = 12000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const value = await check()
    if (value) return value
    await delay(250)
  }
  throw new Error('Timed out waiting for ' + label)
}
function assert(condition, message) {
  if (!condition) throw new Error('FAIL: ' + message)
  console.log('PASS: ' + message)
}

try {
  let version
  for (let i = 0; i < 40; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break } catch { await delay(250) }
  }
  if (!version) throw new Error('Edge DevTools endpoint did not start')
  const created = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(targetUrl)}`, { method: 'PUT' })
  if (!created.ok) throw new Error('Could not create browser tab: ' + created.status)
  const target = await created.json()
  socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data)
    if (message.method === 'Runtime.exceptionThrown') failures.push(message.params.exceptionDetails?.text || 'page exception')
    if (!message.id) return
    const item = pending.get(message.id)
    if (!item) return
    clearTimeout(item.timer)
    pending.delete(message.id)
    if (message.error) item.reject(new Error(message.error.message))
    else item.resolve(message.result || {})
  })
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Browser.grantPermissions', {
    origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
  })
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
  })
  await send('Page.navigate', { url: targetUrl })
  await waitFor(async () => (await evaluate('document.readyState')) === 'complete', 'page load')
  await waitFor(async () => await evaluate("document.body.innerText.includes('Sample Photo Studio')"), 'supplier profile render')
  assert(await evaluate("!![...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Message Supplier')"), 'public supplier profile displays Message Supplier CTA')
  assert(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), 'mobile supplier profile has no horizontal overflow')

  await evaluate(`(() => {
    window.__messengerDestination = null;
    window.open = () => ({
      opener: null,
      location: { replace: (url) => { window.__messengerDestination = url } },
      close: () => { window.__popupClosed = true },
    });
  })()`)
  await evaluate("[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Message Supplier').click()")
  await waitFor(async () => await evaluate("!!document.querySelector('[role=dialog] form')"), 'inquiry dialog')
  assert(await evaluate("!!document.querySelector('input[name=contact_name]') && !!document.querySelector('textarea[name=message]')"), 'inquiry form fields render in mobile dialog')
  assert(await evaluate("document.querySelector('[role=dialog]').getBoundingClientRect().width <= window.innerWidth"), 'mobile inquiry dialog fits viewport width')
  assert(await evaluate("document.querySelector('[role=dialog]').getBoundingClientRect().height <= window.innerHeight"), 'mobile inquiry dialog fits viewport height with internal scrolling')

  await evaluate(`(() => {
    const set = (selector, value) => {
      const el = document.querySelector(selector);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('input[name=contact_name]', 'Browser QA Customer');
    set('select[name=event_type]', 'wedding');
    set('select[name=location]', 'kabankalan-city');
    set('textarea[name=message]', 'Please share your wedding packages and current rates.');
    document.querySelector('input[name=consent]').checked = true;
    document.querySelector('[role=dialog] form').requestSubmit();
  })()`)
  await waitFor(async () => await evaluate("!!document.querySelector('[role=dialog] h3') && document.querySelector('[role=dialog] h3').textContent.includes('Your inquiry has been saved')"), 'successful inquiry handoff')
  assert(await evaluate("document.querySelector('[role=dialog] textarea[readonly]')?.value.includes('Browser QA Customer')"), 'saved state displays the formatted customer message')
  assert(await evaluate(`document.querySelector('[role=dialog] a[href="https://m.me/samplephotostudio"]') !== null`), 'Messenger fallback link points to the synthetic Page destination')
  assert(await evaluate("window.__messengerDestination === 'https://m.me/samplephotostudio'"), 'popup handoff redirects to the derived Messenger destination')
  const clipboard = await evaluate('navigator.clipboard.readText()', true)
  assert(clipboard.includes('Browser QA Customer') && clipboard.includes('Inquiry reference:'), 'browser clipboard contains the prepared inquiry message')
  assert(await evaluate("document.body.innerText.includes('tap Send in Messenger')"), 'customer is explicitly told to paste and manually send')

  await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Close').click()")
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false,
  })
  await evaluate("[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Message Supplier').click()")
  await waitFor(async () => await evaluate("!!document.querySelector('[role=dialog] form')"), 'desktop inquiry dialog')
  assert(await evaluate("document.querySelector('[role=dialog]').getBoundingClientRect().width <= 700"), 'desktop inquiry dialog respects its max-width')
  assert(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), 'desktop supplier profile has no horizontal overflow')

  await evaluate("window.open = () => null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('permission denied')) } })")
  await evaluate(`(() => {
    const set = (selector, value) => {
      const el = document.querySelector(selector);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('input[name=contact_name]', 'Fallback QA Customer');
    set('textarea[name=message]', 'Please share your event packages and current rates.');
    document.querySelector('input[name=consent]').checked = true;
    document.querySelector('[role=dialog] form').requestSubmit();
  })()`)
  await waitFor(async () => await evaluate("!!document.querySelector('[role=dialog] h3') && document.querySelector('[role=dialog] h3').textContent.includes('Your inquiry has been saved')"), 'popup and clipboard fallback state')
  assert(await evaluate("!!document.querySelector('[role=dialog] a[href=\"https://m.me/samplephotostudio\"]')"), 'manual Messenger link remains available when popup is blocked')
  assert(await evaluate("!![...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Copy message')"), 'manual copy action remains available when clipboard permission is denied')
  assert(await evaluate("document.querySelector('[role=dialog] textarea[readonly]')?.value.includes('Fallback QA Customer')"), 'prepared message remains selectable for manual copy')
  assert(failures.length === 0, 'browser session has no uncaught JavaScript exceptions')
  console.log('WP-1.10 synthetic browser workflow: PASSED')
} catch (error) {
  console.error(error.stack || error)
  process.exitCode = 1
} finally {
  try { socket?.close() } catch {}
  try { browser.kill() } catch {}
}
