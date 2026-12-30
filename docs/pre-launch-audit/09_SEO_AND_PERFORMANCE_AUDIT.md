# 09. SEO and performance audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

**Result:** the server is fast enough for the first 500 suppliers. Two things need work: the first photo is slow on a weak phone connection, and the page text is not in the HTML that search engines receive first.

## Server response times

Measured on a local copy with synthetic suppliers, each with 20 photos: 13 requests per page, one after another, on MySQL 8.0.46. Values are the middle result (p50) and the 95th percentile (p95) in milliseconds.

| Page or call | 20 suppliers | 50 | 100 | 500 (10,000 photos) |
|---|---|---|---|---|
| Home page | 184 / 192 | 167 / 182 | 183 / 185 | 183 / 190 |
| Supplier page | 234 / 266 | 220 / 230 | 229 / 259 | 217 / 253 |
| Work feed | 196 / 219 | 200 / 218 | 216 / 220 | 334 / 353 |
| Supplier list | 201 / 218 | 202 / 250 | 218 / 289 | 216 / 219 |
| Search | 218 / 243 | 216 / 218 | 234 / 251 | 269 / 284 |
| Filter | 182 / 189 | 184 / 190 | 200 / 203 | 219 / 261 |
| Categories | 167 / 170 | 167 / 168 | 165 / 181 | 167 / 174 |
| Rankings | 167 / 183 | 165 / 181 | 166 / 171 | 167 / 215 |
| Sitemap | 197 / 205 | 403 / 442 | 1,153 / 1,168 | 236 / 250 |

How to read this:

- About 165 ms of every number is the fixed cost of the PHP development server on Windows. A production server should be faster.
- The work feed is the only call that grows clearly. It is computed again for each page and not cached. This is fine at 500 suppliers.
- The slow sitemap at 50 and 100 did not continue at 500. It was measured seconds after a bulk insert, so outdated database statistics are the likely cause. This was not proved.
- **No load test with many visitors at once was run.** The development server answers one request at a time, so the result would say nothing about production. Capacity is UNVERIFIED until a staging server exists.

## Phone experience

Simulated phone: 1.6 Mbit/s, 150 ms delay, processor slowed four times, empty cache, three visits per page, with compression as the deployment guide configures it.

| Page | First content | Main content (LCP) | Movement (CLS) | Script |
|---|---|---|---|---|
| Home, work feed | 1.3 to 1.5 s | 4.9 to 5.3 s | 0.000 | 279 KB |
| Supplier list | 0.9 to 1.0 s | 2.6 to 2.8 s | 0.000 | 279 KB |
| Supplier profile | 1.0 to 1.1 s | 5.2 to 5.4 s | 0.011 | 273 KB |
| Category | 1.0 to 1.1 s | 3.8 to 4.1 s | 0.000 | 279 KB |

Good values are 2.5 seconds or less for LCP and 0.1 or less for CLS. The test photos contain noise and compress badly, so real photos may load sooner. Without compression the same pages took 6 to 9 seconds, so compression on the server is essential.

## Search engines

| Check | Result |
|---|---|
| Title, description, canonical, sharing tags in the HTML | Pass |
| Structured data for a supplier | Pass, `LocalBusiness`; no invented rating |
| Sitemap and robots | Pass; blocked until launch, as intended |
| Unknown page | Real 404 |
| Page text in the HTML | Missing (M-06) |
| Title after the page has loaded | Changes to a weaker one (M-07) |

## Findings

### M-06. Search engines receive a page without text or links

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | People searching for suppliers; the business itself |
| Page or component | All public pages; Inertia without server rendering (ADR-0007) |
| Evidence | The HTML of `/`, category, town and supplier pages has correct head tags and an empty body until JavaScript runs |
| Reproduction | Turn JavaScript off, or view the source of a supplier page |
| Expected | Heading, main text and links are in the HTML |
| Actual | Google can run JavaScript, but later and less reliably. Many other crawlers and AI assistants do not |
| Recommended solution | Print a simple version of the main facts (name, category, town, description, links) inside the page root for public pages; React replaces it. Full server rendering would also work but adds a Node service to run |
| Launch impact | Does not block a beta. Do it before relying on search traffic |
| Complexity | Medium. Changes an accepted decision, so the owner must agree |

### M-07. The browser replaces good titles with weaker ones

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | People searching |
| Page or component | `resources/js/hooks/use-public-seo.ts` |
| Evidence | The server sends "X \| Event supplier in Town \| foreventsPh". After loading it becomes "X \| foreventsPh". The description and sharing title are replaced too |
| Reproduction | Compare the page source with the tab title on a supplier page |
| Expected | One title |
| Actual | Google reads the page after JavaScript and may use the weaker title |
| Recommended solution | Use the title and description the server already prepared |
| Launch impact | Fix before search engines are allowed in |
| Complexity | Small |

### M-14. The main photo is slow on a weak phone connection

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Customers on mobile data, who are likely the majority |
| Page or component | Home and supplier profile |
| Evidence | Main content after about 5 seconds in the simulation above. The first photo competes with about 280 KB of compressed script, and the profile shows a 1,600 px image |
| Reproduction | Browser tools with the settings above |
| Expected | 2.5 seconds or less |
| Actual | 4.9 to 5.4 seconds |
| Recommended solution | Load the 800 px photo first on phones, check that the first photo starts before the scripts, and load rarely used code later. Measure again with real photos on staging |
| Launch impact | Not a blocker; affects how many visitors stay |
| Complexity | Medium |

## Build size

The main shared script is 489 KB (148 KB compressed). The largest file, the HEIC photo converter at 3.2 MB, loads only when someone uploads a HEIC photo.
