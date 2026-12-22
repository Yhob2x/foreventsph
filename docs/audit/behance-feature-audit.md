# foreventsPh: Behance-inspired feature audit

| | |
|---|---|
| Date | 2026-12-22 |
| Scope | Read-only audit of `main` at `01d69a1` (one Laravel app with Inertia, ADR-0007) |
| Status | **Proposal. Nothing here is approved or built.** Every new item needs owner approval per `CLAUDE.md` rules 3 and 8. |
| Companion documents | `foreventsph-feature-recommendations.md`, `foreventsph-ux-improvement-plan.md`, `foreventsph-technical-impact.md`, `foreventsph-implementation-roadmap.md` (same folder) |

## 0. How to read this

- Facts come from the code, migrations and tests. Line numbers refer to `main` at `01d69a1`.
- Classes: **RECOMMENDED** (strong value), **OPTIONAL** (useful, not now), **NOT RECOMMENDED** (cost exceeds value), **ALREADY IMPLEMENTED** (keep or improve).
- Ratings: Business value, User value, Lead generation and Revenue potential are High, Medium, Low or None. Complexity is Low, Medium or High. Infrastructure cost names the extra storage, bandwidth or service. Priority is Critical, High, Medium or Low.
- Governing constraints applied throughout:
  - Negros only.
  - Never fabricate data.
  - Paid promotion is labeled and never changes organic order (MASTER_BLUEPRINT §2.2, BR-251).
  - No video uploads (BR-068).
  - No booking calendars, no general chat, and no external analytics without approval (BR-279).
  - Free plan: 6 photos and 3 service areas (`database/seeders/SubscriptionCatalogueSeeder.php:25-32`).
  - ADR-0005 records that **project pages were offered and not chosen**. Recommending them again is a decision change for the owner, not a routine work package.

## 1. Current system audit

### 1.1 Architecture

- **App shape:**
  - One Laravel app. React + TypeScript pages in `resources/js/pages` are rendered through Inertia, with no SSR (ADR-0007).
  - Web routes are in `routes/web.php`.
  - The same-origin JSON API is `/api/v1` (`routes/api.php`).
- **Sign-in:**
  - Fortify handles admin password and 2FA sign-in (`app/Providers/FortifyServiceProvider.php`).
  - Suppliers and customers sign in with Google only (ADR-0004, ADR-0006) through `POST /api/v1/auth/google`.
- **Roles and authorization:** roles come from Spatie permission tables (`2026_12_19_100002_create_permission_tables.php`). Page guards are `role.page:*` and `admin.2fa.page`. Private routes use `{supplier:ulid}` + `SupplierPolicy`.
- **Queue:** the database queue processes images (`app/Jobs/ProcessPortfolioImage.php`).
- **Schedule** (`bootstrap/app.php:27-28`, `routes/console.php:12`): daily evidence purge, account purge and `model:prune`.
- **Rate limits:** named limiters in `app/Providers/AppServiceProvider.php:44-93`.

| Limiter | Limit |
|---|---|
| uploads | 10/min |
| appreciations | 60/min |
| views | 120/min |
| favorites | 60/min |
| inquiries | 5/hour per IP, plus 3/day per contact per supplier |

### 1.2 Feature inventory

| Area | State | Evidence |
|---|---|---|
| Supplier sign-up and onboarding (Google → account card → category tiles) | Implemented | `resources/js/pages/supplier/welcome.tsx`, `app/Http/Controllers/Api/Auth/GoogleSignInController.php` |
| Customer accounts, topics, "For you" feed, export, delete | Implemented | `resources/js/pages/account.tsx`, `topics.tsx`, `InterestController`, `AccountController` |
| Business profile: name, tagline, description, base location, address (opt-in), email, phone, Facebook, Instagram, TikTok, website, years in business, logo, cover | Implemented | `2026_12_19_100009_create_suppliers_table.php`, `resources/js/components/supplier/*` |
| Categories (max 5, hard-coded), service areas (plan limit 3), event types | Implemented | `app/Services/Suppliers/SupplierProfileService.php:32,133,184-186` |
| Services and packages (price types, units, inclusions, guest range) | Implemented | `supplier_services`, `supplier_packages`, `resources/js/pages/supplier/services-packages.tsx` |
| Portfolio: single photos, caption, alt text, rights attestation, visibility, ↑/↓ reorder, plan quota, WebP variants (400/800/1600) | Implemented | `app/Services/Suppliers/PortfolioService.php`, `resources/js/pages/supplier/portfolio.tsx`, `ProcessPortfolioImage.php:58-70` |
| Portfolio albums (projects) | **Schema only, unused** | `portfolio_albums` table + `PortfolioAlbum` model; no controller, service, resource or UI uses it |
| External video links | **Schema only, unused** | `portfolio_items.external_video_url`, `PortfolioItemType::VideoLink`; nothing writes it (`PortfolioService.php:54` always sets `image`) |
| Verification (flexible evidence, admin review) and publication review | Implemented | `SupplierVerificationService`, `Admin/VerificationController`, `Admin/SupplierReviewController` |
| Home: Work \| Suppliers switch, Filter panel (category, location, event type, budget, verified), sort, category photo chips, endless scroll | Implemented | `resources/js/pages/home.tsx:58-59,113-121,153-166`, `components/public/filter-sidebar.tsx` |
| Supplier search (FULLTEXT on MySQL, LIKE fallback), filters, relevance/newest/price sorts | Implemented | `app/Models/Supplier.php:68-124`, `SupplierDiscoveryController.php:110-128` |
| Category and location pages | Implemented (supplier list only, older filter form) | `resources/js/pages/public/category.tsx`, `location.tsx` |
| Public profile: banner, logo, tabs Work / Services / About, Save, Message | Implemented | `resources/js/pages/public/supplier.tsx` |
| Photo viewer: More Like This, Copy link, Share (Web Share + OG preview), Appreciate, Save, Message | Implemented | `components/public/photo-viewer.tsx`, `more-like-this.tsx`, `SharePreviewController.php` |
| Favorites (save suppliers) | Implemented (suppliers only) | `favorites` table, `FavoriteController.php`, `pages/account-saved.tsx` |
| Appreciations and photo view counts (real, display only) | Implemented | `portfolio_appreciations`, `portfolio_views`, `PortfolioViewController.php:22-36` |
| Guest inquiry with consent, spam score, Messenger handoff via `m.me` and clipboard | Implemented | `SupplierInquiryController.php:23-127`, `components/public/supplier-inquiry-dialog.tsx` |
| Supplier inquiry inbox with status chain new → viewed → responded → closed and outcome | Implemented (basic) | `Supplier/InquiryController.php:71-111`, `pages/supplier/inquiries.tsx` |
| Customer inquiry history | **Missing** | No `customer_user_id` on `supplier_inquiries` (migration comment line 12); no `/me/inquiries` route |
| Supplier dashboard stats | **Missing** | `pages/supplier/overview.tsx:16` ("Counters and analytics arrive with WP-2.6") |
| Profile view tracking (BR-270), contact-click tracking (REQ-M05-05) | **Missing** | `suppliers.views_30d` exists but nothing reads or writes it |
| Admin analytics | **Missing** | No endpoint; `pages/admin/overview.tsx` links taxonomy only |
| Content reports (moderation) | **Schema only, frozen** | `content_reports` + `ContentReport` + 3 enums; no route |
| Notifications | **Missing** (only framework verify/reset mail) | `notifications` table unused; mail is `log` (KI-013) |
| Subscriptions | Catalogue + Free plan only; `EntitlementService` always returns the default plan | `EntitlementService.php:26-29` |
| Installable PWA | Implemented | `routes/web.php:84-90` |

### 1.3 Duplicate functionality

- `components/public/discovery-filters.tsx` (category and location pages, "Apply filters" button) and `components/public/filter-sidebar.tsx` (Home, applies at once) query the same taxonomies and show the same fields with different UX. Home imports only the `FilterValues` type from the first.
- The `FeedCard` `masonry` variant is unused (`feed-card.tsx:14,55-60`). Home uses `grid` 4:3.
- `components/system/api-status.tsx` is not imported anywhere.

### 1.4 Broken or inefficient workflows

| # | Finding | Evidence | Impact |
|---|---|---|---|
| F-1 | The supplier inbox empty state says inquiries appear after the customer "completes contact verification". There is no such step (OD-03). | `resources/js/pages/supplier/inquiries.tsx:59` | Misleads suppliers |
| F-2 | The inquiry dialog is a custom `role="dialog"` with no focus trap, no Escape and no initial focus. Its Close button is 40 px. | `components/public/supplier-inquiry-dialog.tsx:111,117` | WCAG 2.2 AA gap on the main conversion path |
| F-3 | No `srcset`/`sizes` anywhere, though the API ships 400/800/1600 variants and UI_UX_GUIDELINES §19 requires them. | grep: zero hits outside `components/ui/` | Phones download bigger images than needed |
| F-4 | Admin publication review shows a portfolio count, no thumbnails. Reasons are typed into `window.prompt`. | `pages/admin/publication-queue.tsx:24-26,95` | Admin approves photos it cannot see |
| F-5 | The supplier dashboard uses `me.suppliers[0]`, not the active business, and shows no numbers. | `pages/supplier/overview.tsx:24` | Wrong business for multi-business owners; no visibility feedback |
| F-6 | The inquiry inbox has no status filter or paging. One shared mutation disables every card while one updates. | `pages/supplier/inquiries.tsx:96-97` | Slows suppliers as volume grows |
| F-7 | A valid location with zero suppliers shows "Location not available". | `pages/public/location.tsx:16` | Looks like an error |
| F-8 | Portfolio upload is one file at a time. Captions are edited through `window.prompt`. | `pages/supplier/portfolio.tsx:71-98` | Slow onboarding of real work |
| F-9 | The public profile does not show `years_in_business` or event types, though the API returns both. | `pages/public/supplier.tsx`; `lib/public/discovery.ts:14,21` | Lost trust signals |
| F-10 | Profile portfolio tiles use `key={item.image_url}` instead of the item id. | `pages/public/supplier.tsx:147` | React reconciliation risk on duplicate URLs |
| F-11 | The photo cap counts hidden photos too (`portfolioItems()->count()`). | `PortfolioService.php:42` | A supplier who hides a photo cannot upload a replacement. Confirm whether this is intended. |
| F-12 | `progress/HANDOFF.md` line 20 and §5 still describe WP-2.2c and WP-2.3 as on branches; `git log` shows both on `main`. §4 says 36 migrations; there are 40. | `progress/HANDOFF.md:20,127,141-142` | Stale handoff for the next agent |

### 1.5 Features that could harm existing functionality

- **Popularity sorting on Home.** The Work tab already offers "Most appreciated" and "Most viewed" as visitor-chosen sorts (`PortfolioFeedController.php:36,63-65`). The default stays newest, which is correct. Making a popularity sort the default would break ADR-0005 §6 and favour early suppliers in a small market.
- **Projects and the 6-photo Free cap.** Albums with 6 photos in total give at most one or two thin projects. Projects must be decided together with the cap (OD-05), or they will frustrate Free suppliers.
- **Follow next to Save.** A Follow action beside Save creates two near-identical buttons on every profile. Save already exists.
- **Comments before review rules.** Comments before OD-14 would act as unmoderated reviews and invite fabricated praise or attacks.

## 2. Feature-by-feature assessment

Columns: **BV** business value, **UV** user value, **LG** lead generation, **Rev** revenue potential, **Cx** complexity, **Infra** infrastructure cost, **Pri** priority, **Class**.

### A. Supplier portfolio publishing

| Feature | BV | UV | LG | Rev | Cx | Infra | Pri | Class | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Multiple portfolio projects per supplier (event albums) | High | High | High | Medium (album/photo limits per plan) | Medium | None new (photos already stored) | High | **RECOMMENDED, needs owner decision** | `portfolio_albums` already has `title`, `description`, `event_type_id`, `location_id`, `event_month`, `cover_portfolio_item_id`, `visibility`, `sort_order`. Reverses the ADR-0005 "project pages not chosen" line, so it needs an ADR amendment. Tie it to the photo cap. |
| Project title and description | High | High | Medium | None | Low (with albums) | None | High | **RECOMMENDED** (part of albums) | Columns exist |
| Image gallery | High | High | High | — | — | — | — | **ALREADY IMPLEMENTED** | Masonry on profile, viewer, WebP variants |
| Video gallery (uploads) | Low | Medium | Low | Low | High | High (storage, transcoding, bandwidth) | — | **NOT RECOMMENDED** | BR-068 forbids uploads |
| External video links (YouTube, Vimeo, Facebook) | Medium (videographers, lights and sound) | Medium | Medium | Low | Low–Medium | None (embeds) | Medium | **OPTIONAL** | Column and enum exist; allowlist rule BR-068 |
| Event type tagging per project | High | High | High | None | Low (via `portfolio_albums.event_type_id`) | None | High | **RECOMMENDED** (part of albums) | Lets "Wedding work" filter on photos, not only on the supplier |
| Category tagging per photo or project | Medium | Medium | Medium | None | Medium | None | Low | **OPTIONAL** | Supplier categories already drive the feed; per-photo categories matter only for multi-category suppliers |
| Event location and date (optional) | Medium | Medium | Medium | None | Low | None | Medium | **RECOMMENDED** (part of albums) | `location_id`, `event_month` exist. Month only, no exact date (privacy of clients). |
| Featured portfolio projects (supplier pins its best) | Medium | Medium | Medium | Low | Low | None | Medium | **OPTIONAL** | `sort_order` already gives "first is best"; a pin adds little |
| Portfolio cover images | High | High | Medium | — | — | — | — | **ALREADY IMPLEMENTED** (business cover); album cover column exists | First photo is the cover by default (UI_UX §19) |
| Custom portfolio ordering | Medium | Medium | Low | — | — | — | — | **ALREADY IMPLEMENTED** (↑/↓) | Improve: drag-and-drop with the keyboard buttons kept |

### B. Creative discovery and search

| Feature | BV | UV | LG | Rev | Cx | Infra | Pri | Class | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Explore page | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | Merged into Home (WP-2.2b); `/explore` redirects |
| Trending suppliers | Low (now) | Low | Low | None | Medium | Low | Low | **NOT RECOMMENDED now**; revisit under OD-20 | Kabankalan has few suppliers. Trending would show noise and reward incumbents. Needs Phase 3 analytics and real volume. |
| Featured portfolios (editorial) | High | High | Medium | None (never sold) | Low | None | High | **RECOMMENDED** = planned WP-2.4 "Best of foreventsPh" | Admin picks, labeled, separate from paid Featured (WP-4.4) |
| Recently published projects | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** as photos ("Most recent" default) | With albums, add "Latest projects" |
| Category-based discovery | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | Chips + `/categories/{slug}`. Improve: Work feed on category pages. |
| Location-based discovery | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | `/locations/{slug}`, province includes towns (`Supplier.php:81-82`). Improve the empty state (F-7). |
| Search by supplier, service, event type, location | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | FULLTEXT on suppliers + services; `event`, `location` params |
| Filters and sorting | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | Unify the two filter components (§1.3) |
| Photo-level event-type filter ("show wedding photos") | High | High | High | None | Low (after albums) | None | High | **RECOMMENDED** (with albums) | Today `event` filters suppliers, so a wedding+birthday supplier's birthday photos also show under Wedding |

### C. Supplier professional profiles

| Feature | BV | UV | LG | Rev | Cx | Infra | Pri | Class | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Biography | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** (About tab) | |
| Services offered | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | Services and packages tab |
| Service areas | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | |
| Contact information | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | Supplier-chosen; address opt-in |
| Social media links | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | FB, IG, TikTok, website |
| Business information (years in business, event types served) | High | High | Medium | None | Low | None | High | **RECOMMENDED (quick win)** | Data exists, not shown (F-9) |
| Featured work on profile | Medium | Medium | Medium | None | Low | None | Medium | **OPTIONAL** (albums cover it) | |
| Availability calendar | Low | Medium | Medium | Low | High | None | — | **NOT RECOMMENDED** | Booking calendars are out of scope (FR §out-of-scope) |
| Booking-inquiry info ("typical response", "book N months ahead") | Medium | Medium | Medium | None | Low | None | Low | **OPTIONAL** | Free text only; response rate needs BR-275 sample rules first |
| Profile Share button | Medium | Medium | Medium | None | Low | None | Medium | **RECOMMENDED (quick win)** | Reuse viewer Share and `/share/suppliers/{slug}` |

### D. Social engagement

| Feature | BV | UV | LG | Rev | Cx | Infra | Pri | Class | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Favorite suppliers | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | `favorites` |
| Save portfolio projects or photos | Medium | Medium | Medium | None | Low–Medium | None | Medium | **OPTIONAL** (with collections) | Appreciate already covers "I like this"; saving photos makes sense only as shortlists |
| Follow suppliers | Low | Low | Low | Low | Medium | Mail provider (OD-16) | — | **NOT RECOMMENDED** | Duplicates Save. Value only arrives with notifications, and customers plan one event, not a stream. |
| Appreciate / like | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | Real counts, display only |
| Comments and feedback | Low | Low | Low | None | Medium | Moderation time | — | **NOT RECOMMENDED** | Acts like reviews before OD-14; moderation load; the inquiry is the right channel |
| Share portfolio projects | Medium | Medium | Medium | None | Low | None | Medium | **ALREADY IMPLEMENTED** for photos and suppliers; extend to albums | |
| Notifications for new supplier projects | Low | Low | Low | None | Medium | Mail (OD-16) | Low | **NOT RECOMMENDED now** | Needs Follow and mail; WP-2.7 focuses on inquiry notifications |

### E. Collections and inspiration boards

| Feature | BV | UV | LG | Rev | Cx | Infra | Pri | Class | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Save favorite suppliers | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | |
| Named shortlists ("Ana's debut", "Office party") | Medium | High (planning) | Medium–High | None | Medium | None | Medium | **OPTIONAL**: build after Saved is used by real customers | Wraps `favorites` with a `collection_id` instead of a parallel table |
| Organize saved portfolios | Low | Medium | Low | None | Medium | None | Low | **OPTIONAL** (same WP as shortlists, if photos can be saved) | |
| Share collections with family or a coordinator | Medium | High | Medium | None | Medium | None | Medium | **OPTIONAL** | Unlisted link with an unguessable token; public data only, never contact or event details |
| Moodboards from other users' public photos | Low | Medium | Low | None | Medium | None | — | **NOT RECOMMENDED** | Copyright and attribution risk; Behance-specific |

### F. Messaging and customer inquiries

| Feature | BV | UV | LG | Rev | Cx | Infra | Pri | Class | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Direct supplier inquiry | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | |
| Inquiry form | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | Fix F-2 (accessibility) |
| Pre-filled Messenger message | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** | `m.me?text=` (≤1500 chars) + clipboard |
| Inquiry tracking (supplier side) | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED (basic)** | Improve: status filter, per-card pending state (F-6) |
| Supplier response status | Medium | Medium | Medium | Medium (later response-rate badge) | Low | None | Medium | **RECOMMENDED** with WP-2.6 | Status chain exists; show it to the customer |
| Customer inquiry history | High | High | Medium | None | Medium | None | High | **RECOMMENDED** = WP-2.6 | Add `customer_user_id`; prefill the form for signed-in customers |
| Internal chat | Low | Medium | Low | None | High | Realtime/mail | — | **NOT RECOMMENDED** | Messenger is the channel; WP-2.6 "inquiry messages" is optional and text-only |
| Contact fallback when a supplier has no Messenger | — | — | — | — | — | — | — | Not needed | BR-001: a Facebook Page is required to be public |

### G. Analytics

| Feature | BV | UV | LG | Rev | Cx | Infra | Pri | Class | Notes |
|---|---|---|---|---|---|---|---|---|---|
| Portfolio (photo) views | — | — | — | — | — | — | — | **ALREADY IMPLEMENTED** (counts) | Show them to the supplier |
| Profile visits (BR-270) | High | Medium | Medium | High (`analytics.level`) | Low–Medium | Small table | High | **RECOMMENDED** | Reuse the `portfolio_views` hashing pattern |
| Gallery engagement (opens in viewer, appreciations) | Medium | Low | Low | Medium | Low | None | Medium | **RECOMMENDED** (from existing counters) | |
| Favorites count | — | — | — | — | — | — | — | Data exists (`saves` on supplier card) | Show on dashboard |
| Shares | Low | Low | Low | Low | Low | Small | Low | **OPTIONAL** | Count Share/Copy link clicks only; external delivery is unknowable |
| Customer inquiries count and status mix | High | Medium | High | Medium | Low | None | High | **RECOMMENDED** | `supplier_inquiries` already has it |
| Messenger-open / contact clicks (REQ-M05-05) | High | Low | High | Medium | Low | Small | High | **RECOMMENDED** | Today only the saved inquiry is known |
| Inquiry conversion rate | Medium | Low | Medium | Medium | Low | None | Low | **OPTIONAL** | Outcome is self-reported; show only with a minimum sample (BR-275) |
| Traffic sources | Medium | Low | Low | Medium | Medium | Small | Low | **OPTIONAL** | First-party referrer + `utm_source` only; no external tools without approval (BR-279) |
| Admin: most viewed suppliers, searched categories, popular locations, total inquiries, supplier engagement, best discovery pages | High (platform) | — | Indirect | Indirect | Medium | Small (search log table) | Medium | **RECOMMENDED** (staged) | Needs a search-term log; store terms only, no user id, 90-day raw retention (BR-276) |

## 3. Summary

- **Already strong:** Behance-like feed, profile, viewer, save, appreciate and Messenger inquiry. Most of Behance's useful surface is already built.
- **Highest-value gaps:**
  1. **Event albums (projects)** on the unused `portfolio_albums` table. Needs an owner decision against ADR-0005 and the 6-photo cap.
  2. **Supplier dashboard numbers**: profile views, contact clicks, inquiries, saves, appreciations.
  3. **Customer inquiry history** (WP-2.6).
  4. **Quick UX and trust fixes**: F-1 to F-10, years in business, event types, profile Share.
  5. **Editorial "Best of"** (WP-2.4, already planned).
- **Leave out:** Follow, comments, moodboards, video uploads, trending (for now), internal chat, availability calendars.
