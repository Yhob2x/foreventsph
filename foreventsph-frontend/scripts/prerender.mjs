import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { loadEnv } from 'vite'

const outputDir = join(process.cwd(), 'dist')
const viteEnv = loadEnv('production', process.cwd(), 'VITE_')
const apiBase = (process.env.PRERENDER_API_BASE_URL || process.env.VITE_API_BASE_URL || viteEnv.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '')
const publicOrigin = (process.env.VITE_PUBLIC_SITE_URL || viteEnv.VITE_PUBLIC_SITE_URL || '').replace(/\/$/, '')
const indexTemplate = await readFile(join(outputDir, 'index.html'), 'utf8')
const generated = []
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const canonicalPath = path => path === '/' ? '/' : `${path.replace(/\/$/, '')}/`
const absolute = path => publicOrigin ? new URL(canonicalPath(path), publicOrigin).toString() : null

async function api(path) {
  const response = await fetch(`${apiBase}${path}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(`API ${response.status} for ${path}`)
  return response.json()
}

function documentFor({ path, title, description, content }) {
  const canonical = absolute(path)
  const tags = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}" />` : '',
    canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}" />` : '',
  ].filter(Boolean).join('\n    ')
  return indexTemplate
    .replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description"[^>]*\/>/, tags)
    .replace('<div id="root"></div>', `<div id="root">${content}</div>`)
}

async function savePage(path, data) {
  const relative = path === '/' ? 'index.html' : join(path.replace(/^\/+|\/+$/g, ''), 'index.html')
  const target = join(outputDir, relative)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, documentFor({ path, ...data }), 'utf8')
  generated.push(path)
}

const shell = (heading, description, body = '') => `<main><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(description)}</p>${body}</main>`
const supplierLinks = suppliers => suppliers.map(supplier => {
  const detail = `/suppliers/${encodeURIComponent(supplier.slug)}/`
  const category = supplier.categories?.[0]?.name
  const location = supplier.base_location?.name || supplier.service_areas?.[0]?.name
  const image = supplier.cover_url || supplier.logo_url
  return `<article><a href="${escapeHtml(detail)}">${image ? `<img src="${escapeHtml(image)}" alt="" loading="lazy" />` : ''}<h2>${escapeHtml(supplier.name)}</h2></a><p>${escapeHtml([category, location].filter(Boolean).join(' · ') || 'Event supplier')}</p></article>`
}).join('')

let categories = []
let locations = []
let suppliers = []
let categoryCount = 0
let locationCount = 0
try {
  const [categoryResponse, locationResponse, supplierFirst] = await Promise.all([
    api('/categories'), api('/locations'), api('/suppliers?sort=newest&per_page=50&page=1'),
  ])
  categories = categoryResponse.data || []
  locations = locationResponse.data || []
  suppliers = [...(supplierFirst.data || [])]
  const lastPage = Math.min(Number(supplierFirst.meta?.last_page || 1), 100)
  for (let page = 2; page <= lastPage; page++) {
    const result = await api(`/suppliers?sort=newest&per_page=50&page=${page}`)
    suppliers.push(...(result.data || []))
  }
} catch (error) {
  console.warn(`Public API unavailable during prerender. Only generic public pages can be generated. ${error.message}`)
}

const categoryPages = []
for (const category of categories.filter(item => item.published_supplier_count > 0)) {
  const result = await api(`/categories/${encodeURIComponent(category.slug)}/suppliers?per_page=12`)
  if (!result.meta?.total) continue
  const path = `/categories/${category.slug}`
  await savePage(path, {
    title: `${category.name} event suppliers | foreventsPh`,
    description: `Browse published ${category.name.toLowerCase()} suppliers and portfolios in Kabankalan City.`,
    content: shell(`${category.name} suppliers`, `Explore ${result.meta.total} published supplier listing(s) in this category.`, `<section>${supplierLinks(result.data || [])}</section><p><a href="/explore">Browse all suppliers</a></p>`),
  })
  categoryPages.push(`<li><a href="${escapeHtml(path)}/">${escapeHtml(category.name)}</a></li>`)
  categoryCount++
}

const locationPages = []
for (const location of locations) {
  const result = await api(`/locations/${encodeURIComponent(location.slug)}/suppliers?per_page=12`)
  if (!result.meta?.total) continue
  const path = `/locations/${location.slug}`
  await savePage(path, {
    title: `Event suppliers in ${location.name} | foreventsPh`,
    description: `Browse published event suppliers serving ${location.name}.`,
    content: shell(`Event suppliers in ${location.name}`, `Explore ${result.meta.total} published supplier listing(s) serving this location.`, `<section>${supplierLinks(result.data || [])}</section><p><a href="/explore">Browse all suppliers</a></p>`),
  })
  locationPages.push(`<li><a href="${escapeHtml(path)}/">${escapeHtml(location.name)}</a></li>`)
  locationCount++
}

for (const summary of suppliers) {
  const response = await api(`/suppliers/${encodeURIComponent(summary.slug)}`)
  const supplier = response.data
  if (!supplier?.slug) continue
  const description = supplier.tagline || supplier.description || `View ${supplier.name}'s public services, packages and portfolio.`
  const categoriesText = (supplier.categories || []).map(item => item.name).join(', ')
  const locationText = supplier.base_location?.name || (supplier.service_areas || []).map(item => item.name).join(', ')
  const images = (supplier.portfolio || []).slice(0, 12).map(item => `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.alt_text || item.caption || supplier.name)}" loading="lazy" />`).join('')
  const packageItems = (supplier.packages || []).map(item => `<li>${escapeHtml(item.name)}${item.price_from != null ? ` — PHP ${escapeHtml(item.price_from)}` : ''}</li>`).join('')
  const content = shell(supplier.name, description, `<p>${escapeHtml([categoriesText, locationText].filter(Boolean).join(' · '))}</p><h2>Portfolio</h2><div>${images || '<p>Portfolio images are not available.</p>'}</div><h2>Packages</h2><ul>${packageItems || '<li>No public packages listed.</li>'}</ul><p><a href="/explore">Explore more suppliers</a></p>`)
  await savePage(`/suppliers/${supplier.slug}`, {
    title: `${supplier.name} | Event supplier in Kabankalan City | foreventsPh`,
    description,
    content,
  })
}

await savePage('/', {
  title: 'foreventsPh | Event suppliers in Kabankalan City',
  description: 'Discover event suppliers, portfolios, services and packages in Kabankalan City, Negros Occidental.',
  content: shell('Find the people behind your best celebrations.', 'Explore event suppliers, discover their work, and compare services around Kabankalan City.',
    `<p><a href="/explore">Explore suppliers</a></p><section><h2>Recently published</h2>${supplierLinks(suppliers.slice(0, 4))}</section><section><h2>Browse categories</h2><ul>${categoryPages.join('')}</ul></section><section><h2>Browse locations</h2><ul>${locationPages.join('')}</ul></section>`),
})

await savePage('/explore', {
  title: 'Explore event suppliers | foreventsPh',
  description: 'Search published event suppliers by service, location, budget and verification status.',
  content: shell('Explore event suppliers', 'Search and compare published event supplier profiles.',
    `<section>${supplierLinks(suppliers.slice(0, 12))}</section><p>Use the interactive filters to narrow your search.</p>`),
})

await savePage('/about', {
  title: 'About | foreventsPh',
  description: 'foreventsPh helps people planning events find local event suppliers in Kabankalan City, see their work and contact them directly.',
  content: shell('About foreventsPh', 'Discover trusted event suppliers. Showcase your work. Connect with customers.',
    '<p>foreventsPh does not take bookings or payments.</p><p><a href="/explore">Explore suppliers</a> · <a href="/supplier/register">List your business</a></p>'),
})

console.log(`Prerendered ${generated.length} routes from the public API. Categories: ${categoryCount}; locations: ${locationCount}; supplier profiles: ${suppliers.length}.`)
console.log(generated.join('\n'))
