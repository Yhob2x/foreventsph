# foreventsPh — Design System (`UI_UX_GUIDELINES.md`)

| | |
|---|---|
| Version | 1.0.0 · 2026-12-19 |
| Status | **Foundation baseline — awaiting owner review** |
| Governs | Every frontend visual standard, layout, reusable component and UX behavior in `foreventsph-frontend` |
| Implementation | Tokens live in `foreventsph-frontend/src/index.css` (Tailwind v4 `@theme`, shadcn/ui CSS variables). Components live in `src/components/ui` (shadcn) and `src/components/*` (foreventsPh) |
| Rule | Page-specific styling that departs from this document needs a documented exception (§20.3) |

Decision tags: **[C]** confirmed by owner · **[R]** recommended · **[TBD]** open (see MASTER_BLUEPRINT §21).
**Implemented in Phase 0:** color tokens, radius, focus ring, reduced-motion rule, provisional font, `Button`, `BrandWordmark` (`brand-wordmark.tsx`), `PublicLayout` (`public-layout.tsx`), home placeholder, 404 page. Everything else here is the standard new work must follow.

---

## 1. Brand direction and visual identity

- **Personality:** trustworthy, warm, local, professional. A curated showcase of real event work, not a crowded classifieds directory and not a generic SaaS landing page [C].
- **Portfolio-first [C]:** supplier photography is the hero. The interface recedes: white space, quiet lines, few colors.
- **Inspiration, not imitation [C]:** creative-portfolio platforms (Behance-like editorial grids) inform the *principles* (image-led discovery, generous whitespace, editorial hierarchy). Never copy their layouts, assets or branding.
- **Brand name [C]:** `foreventsPh`. The wordmark renders `forevents` in charcoal and `Ph` in accessible olive (`--brand-strong`). Final logo artwork [TBD OD-13]; until then use the text wordmark (`<BrandWordmark />`) and the provisional favicon.
- **Avoid [C]:** gradients, glassmorphism, heavy shadows, decorative blobs, oversized rounded cards, saturated competing colors, stock-photo heroes, fake statistics or testimonials, decorative elements without a function.
- **Composition guideline:** about 80% white, 15% neutrals, 5% olive.

## 2. Color palette and semantic tokens

### 2.1 Core palette (all contrast ratios computed against WCAG 2.2)
| Token (CSS var → Tailwind) | HEX | Use | Contrast |
|---|---|---|---|
| `--background` → `bg-background` | `#FFFFFF` | Page canvas | — |
| `--foreground` → `text-foreground` | `#20231D` | Primary text, headings | 15.91:1 on white |
| `--muted` → `bg-muted` | `#F8F9F5` | Secondary surfaces, sidebars, input wells | — |
| `--muted-foreground` → `text-muted-foreground` | `#646961` | Secondary text, helper text, metadata | 5.62:1 on white · ≥ 4.5:1 on muted |
| `--border` → `border-border` | `#E8EBE4` | Dividers, card outlines | decorative |
| `--input` → `border-input` | `#D9DDD3` | Form control borders | paired with label + focus ring |
| `--brand` → `bg-brand` / `text-brand` | `#829B27` | Bright Olive: icons, active indicators, small fills, focus ring | 3.15:1 on white: **non-text only** |
| `--brand-hover` → `bg-brand-hover` | `#657A1E` | Hover/pressed olive fills | 4.82:1 white text on it |
| `--brand-strong` → `text-brand-strong` | `#56691A` | Olive **text**, links, wordmark "Ph" | 6.12:1 on white |
| `--brand-subtle` / `--accent` → `bg-brand-subtle` / `bg-accent` | `#F1F4E8` | Selected rows, hover washes, active nav background | — |

### 2.2 Status colors
| Token | HEX | Use | Contrast on white |
|---|---|---|---|
| `--destructive` | `#B42318` | Errors, destructive actions | 6.57:1 |
| `--success` | `#2F6B3B` | Success messages, "Verified" text | 6.39:1 |
| `--warning` | `#A15C07` | Warnings, pending states | 5.19:1 |
| `--info` | `#2B5C8A` | Neutral information | ≥ 4.5:1 |

### 2.3 Semantic mapping rules
- **Primary action** (`variant="default"`) = charcoal background with white text, for maximum contrast and calm.
- **Brand action** (rare: the single hero CTA on a page, e.g. "Send inquiry") = `bg-brand text-foreground hover:bg-brand-hover hover:text-white`. Charcoal on Bright Olive is 5.05:1.
- Never use `#829B27` for text or body links. Use `text-brand-strong`.
- Color is never the only signal: pair every status with an icon or text label.

### 2.4 Theming
Light theme only [R]. Dark mode is deferred: the portfolio-first white canvas is a confirmed brand decision. The token structure allows adding `.dark` later without touching components.

## 3. Typography

- **Family:** `Geist Variable` (self-hosted via `@fontsource-variable/geist`). **Provisional** until OD-13; a change means editing `--font-sans` only. An editorial serif may later be approved for display headings.
- **Fallback:** `ui-sans-serif, system-ui, sans-serif`.
- **Scale (Tailwind classes):**

| Role | Mobile | ≥ md | Weight | Tracking | Example use |
|---|---|---|---|---|---|
| Display | `text-3xl` (30px) | `text-5xl` (48px) | 600 | `tracking-tight` | Home hero headline |
| H1 | `text-3xl` | `text-4xl` (36px) | 600 | `tracking-tight` | Page titles |
| H2 | `text-2xl` (24px) | `text-2xl` | 600 | `tracking-tight` | Section titles |
| H3 | `text-lg` (18px) | `text-xl` (20px) | 600 | normal | Card/supplier names |
| Body L | `text-base` (16px) | `text-lg` (18px) | 400 | normal | Lead paragraphs |
| Body | `text-base` (16px) | `text-base` | 400 | normal | Default text, inputs (≥16px avoids iOS zoom) |
| Small | `text-sm` (14px) | `text-sm` | 400/500 | normal | Metadata, helper text, table cells |
| Caption | `text-xs` (12px) | `text-xs` | 500 | `tracking-wide` | Badges, overlines (sparingly) |

- Line length for reading: `max-w-prose` (~65ch). Use `text-balance` on headings and `text-pretty` on paragraphs.
- Numbers in tables use `tabular-nums`. Prices are formatted `₱30,000` via `Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 })`.
- No arbitrary font sizes (`text-[17px]`) without a documented exception.

## 4. Spacing system and layout grid

- Base unit 4px (Tailwind spacing scale). Common steps: `1` 4, `2` 8, `3` 12, `4` 16, `6` 24, `8` 32, `12` 48, `16` 64, `24` 96.
- **Section rhythm:** `py-12 sm:py-16` for page sections, `py-20 lg:py-24` for major public bands.
- **Component internals:** cards `p-4 sm:p-5`; panels `p-5 sm:p-6`; form field gap `gap-2` (label→control), `gap-5` (between fields).
- **Grid:** CSS grid with `gap-4 sm:gap-6`.
  - Supplier/portfolio grid: 1 col (< 640), 2 (≥ 640), 3 (≥ 1024), 4 (≥ 1280).
  - Dashboard: 12-column grid inside content area; forms max 2 columns.

## 5. Containers and breakpoints

| Name | Min width | Notes |
|---|---|---|
| base | 0 | Design starts at **360px** |
| `sm` | 640px | Large phones / small tablets |
| `md` | 768px | Tablets |
| `lg` | 1024px | Laptops, sidebar appears |
| `xl` | 1280px | Desktops |
| `2xl` | 1536px | Wide screens; content does not stretch further |

- **Page container:** `mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8` (1280px max). Implemented in `PublicLayout`.
- **Reading container:** `max-w-3xl` (articles, legal pages, forms).
- **Dashboard content:** fluid within sidebar layout, `max-w-6xl` for forms.
- QA widths: 360, 390, 768, 1024, 1440, plus 200% zoom.

## 6. Radius, borders, shadows and elevation

- `--radius: 0.75rem` (12px). Derived: `rounded-sm` ~7px, `rounded-md` ~10px, `rounded-lg` 12px, `rounded-xl` ~17px.
  - Buttons and inputs: `rounded-lg`. Panels and cards: `rounded-xl`. Images inside cards: `rounded-lg`. Pills and badges: `rounded-full`.
- Borders: 1px `border-border` is the default separation method. Prefer dividers and whitespace to boxes.
- Shadows: **none** on resting cards. `shadow-sm` only for floating layers (dropdowns, popovers, sticky mobile CTA bar), `shadow-lg` only for dialogs.
- Elevation (z-index): content 0 · sticky header 30 · mobile bottom bar 30 · dropdown/popover 40 · dialog/sheet 50 · toast 60.

## 7. Core components

All built on shadcn/ui (Radix primitives, `radix-nova` style) and restyled only through tokens. Add with `npx shadcn@latest add <name>`. Do not fork the internals unless needed, and document why.

| Component | Rules |
|---|---|
| **Button** | Variants: `default` (charcoal), `outline`, `secondary`, `ghost`, `destructive`, `link`, plus `brand` [R, add when first needed]. Sizes: use `lg` (36px) on desktop forms and toolbars; **mobile primary actions need a ≥ 44px tap target**: add `h-11` or wrap in a 44px hit area. One primary action per view. Labels are explicit verbs ("Send inquiry", "Save changes"), never "Submit"/"OK". Icon-only buttons require `aria-label`. Loading: disable, show spinner icon plus text ("Saving…"). |
| **Input / Textarea** | Always a visible `<Label>`, never placeholder-only. Height `h-11` mobile / `h-10` desktop, `text-base`. Helper text below in `text-sm text-muted-foreground`. Error: `aria-invalid`, red border, message below with icon, linked via `aria-describedby`. |
| **Select / Combobox** | Native-feeling select for short lists (≤ 7). Searchable combobox (Command + Popover) for categories and locations. On mobile, long pickers open in a bottom Sheet. |
| **Checkbox / Radio / Switch** | 20px controls inside a ≥ 44px label hit area. Consent checkboxes are never pre-checked. |
| **Badge** | Small status label (`text-xs`, `rounded-full`). Variants: neutral, verified (success text + check icon), pending (warning), featured (outline olive with "Featured" text). Max one or two badges per card. |
| **Card** | For dashboard summaries and supplier cards. Public supplier cards are image-first with no box shadow (see §9). Never nest cards inside cards. |
| **Dialog** | Confirmations and short forms only. Focus trapped, `Esc` closes, focus returns to trigger. Destructive confirmations state the consequence ("Delete 3 photos? This can't be undone."). |
| **Sheet** | Mobile filters, mobile navigation, long pickers. Side `bottom` on mobile, `right` on desktop. |
| **Table** | Admin and supplier dashboards. Sticky header, zebra none, row hover `bg-accent`, `tabular-nums`. Below `md`, transform rows to stacked cards. Always paginated. |
| **Tabs** | Switching views of the same object (supplier profile: Portfolio / Packages / About). URL-synced when the content is shareable. |
| **Dropdown menu** | Secondary actions (⋯ menu). Never hide the primary action in a menu. |
| **Toast** (sonner) | Non-blocking confirmation of completed actions. Errors that need action are shown inline, not only as toasts. |
| **Skeleton** | Only where layout is known (cards, table rows). Match final dimensions to avoid layout shift. |
| **Avatar / Logo** | Supplier logo: square, `rounded-lg`, fallback to initials on `bg-muted`. |

## 8. Navigation patterns and responsive menus

- **Public header (implemented shell):** wordmark left; primary links (Explore, Categories, Event request [Phase 2], For suppliers) center or right on ≥ `lg`; account entry right. Height 64px, bottom border, no shadow. On mobile: wordmark + search icon + menu button opening a Sheet.
- **Mobile bottom bar [R]:** Home · Explore · Saved · Account (customer). Supplier and admin use their own navigation. Respect safe-area insets (`pb-[env(safe-area-inset-bottom)]`).
- **Dashboards (supplier/admin):** left sidebar (≥ `lg`, 256px, `bg-sidebar`), collapsible to icons; top bar with business switcher (supplier) or global search (admin); on mobile the sidebar becomes a Sheet.
- **Breadcrumbs** on deep pages (Category → Supplier; Dashboard → Portfolio → Album).
- **Active state:** `bg-accent` plus `text-foreground` plus a 2px olive indicator. Never color alone.
- **Skip link** to `#main` on every layout (implemented).

## 9. Public marketplace layout and components

| Page | Structure |
|---|---|
| Home | Short editorial hero (headline + one-line value proposition) → **What + Where search** (category/keyword + location, event type optional) → compact category row (icon + label chips or small image tiles) → portfolio-led supplier sections (e.g. "Recently added in Kabankalan"), each with an honest data source → "For suppliers" band → footer. No metric cards, no fake numbers. |
| Directory / search | Sticky filter bar (desktop: left column 280px; mobile: "Filters" button → bottom Sheet with "Show N results") → result count + sort → supplier grid → pagination. All filters live in URL params. |
| Category / Location page | H1 with real context ("Photographers serving Kabankalan City") → short helpful intro (only when real content exists) → grid → related categories/locations. No page is generated when it has zero suppliers. |
| Supplier profile `/suppliers/{slug}` | Cover image (16:6 desktop, 4:3 mobile) → identity row (logo, name, verified badge, categories, base location, service areas) → primary CTA **Message Supplier** when a Messenger destination can be derived from the Facebook Page URL → Tabs: **Portfolio** (default) · Packages · About → contact & social section. |
| Portfolio gallery | Uniform-ratio responsive grid (4:3 crops via `object-cover`). A masonry layout is allowed only if reading order and keyboard order are preserved. Click opens a lightbox Dialog with arrow keys, swipe and `Esc`, plus caption and alt text. |
| Inquiry form | Dialog on desktop, full-screen Sheet on mobile. Short: name, contact, event type, date, location, guests, budget (optional), message, consent. Success state confirms the inquiry was saved, says Messenger is opening, and instructs the customer to paste the copied message and tap Send; never imply automatic sending (§16). |

**SupplierCard [R]:** image (4:3, `rounded-lg`) → name (H3, truncate to 1 line) → category · location (`text-sm text-muted-foreground`) → optional "From ₱X" → at most one badge (Verified or Featured). No descriptions, stats or multiple badges. The whole card is one link, with secondary actions (save) as separate buttons that have their own labels.

## 10. Customer dashboard (Phase 2)

Layout: public header + account sub-navigation (tabs on mobile, left list on desktop): **Overview · Event requests · Inquiries · Proposals · Saved suppliers · Settings**.
- Event request cards show status badge, date and the requested services as chips.
- Proposal comparison: one column per proposal (max 3 visible, horizontal scroll on mobile). Rows: supplier, total, inclusions, validity, actions. "Accept" is not called "Book" (§16).
- Empty states explain the next action ("You haven't saved any suppliers yet — Explore suppliers").

## 11. Supplier dashboard (Phases 1–3)

Sidebar: **Overview · Business profile · Portfolio · Services & packages · Inquiries · Leads · Proposals · Analytics · Subscription · Settings**.
- Overview: profile completeness checklist (actionable), publication/verification status banner, new inquiries and leads counts, recent activity. Numbers are real, or the card is hidden.
- Portfolio manager: upload dropzone (with the limit visible: "8 of 12 photos used"), drag-to-reorder grid with a keyboard alternative (move up/down buttons), caption and visibility per item, storage indicator. Items over the plan limit show a "Hidden by plan" badge.
- Inbox pattern (inquiries and leads): list on the left with status filters, detail on the right (stacked on mobile). Status shown as text badges.
- Forms: sectioned with headings, autosave not used; explicit "Save changes" with dirty-state warning on leave.

## 12. Admin dashboard

Same shell as supplier (sidebar), denser tables. Sections: Overview · Verification queue · Suppliers · Portfolio moderation · Event requests · Leads · Categories · Locations · Event types · Plans · Subscriptions · Payments · Reports · Audit log · Settings.
- Every decision dialog requires a reason (textarea, min length) and shows who and what is affected.
- Destructive or bulk actions need typed confirmation for irreversible operations.
- Personal data is masked by default in lists (e.g. `j***@gmail.com`) and revealed per record with an audited action [R].

## 13. Mobile and tablet behavior

- Mobile-first CSS: write base styles for 360px, then enhance with `sm:`/`md:`/`lg:`.
- Touch targets ≥ 44×44px. Minimum 8px between adjacent targets.
- Inputs `text-base` (16px) to prevent iOS zoom. Use `inputMode` and `autocomplete` attributes (`tel`, `email`, `name`).
- Filters and long forms use bottom Sheets with a sticky action footer.
- Images: `sizes`-aware responsive sources (thumb/card/large WebP variants from the API).
- Use `min-h-dvh` (implemented) instead of `100vh`. Respect safe-area insets on sticky bars.
- Tablet (`md`): 2–3 column grids, sidebar still collapsed until `lg`.

## 14. States: loading, empty, error, success, disabled, hover

| State | Standard |
|---|---|
| Loading | Skeletons for known layouts, inline spinner plus text for actions (implemented in `ApiStatus`). Never a blank page. Announce via `role="status"` / `aria-live="polite"`. |
| Empty | Icon (Lucide, muted) + one-sentence explanation + one primary next action. Distinguish "no data yet" from "no results for these filters" (offer "Clear filters"). |
| Error | Plain-language message, what the user can do, retry button. Network errors use the API client's normalized message. Show `requestId` in a small "Error reference" line for support. Field errors are inline. |
| Success | Inline confirmation or toast. Honest wording (§16). |
| Disabled | `opacity-50`, `cursor-not-allowed`, plus an explanation nearby when not obvious ("Upgrade to add more photos"). |
| Hover (pointer only) | Subtle: background wash `bg-accent` or image scale ≤ 1.02 over 200ms. No hover-only information. |
| Focus | 2px olive outline, 2px offset (global `:focus-visible`, implemented). |
| Offline | Banner "You're offline. Some content may be outdated." (Phase 5 PWA). |

Motion: 150–250ms ease-out transitions. `prefers-reduced-motion` disables animations globally (implemented).

## 15. Accessibility and keyboard navigation (WCAG 2.2 AA)

- Semantic landmarks: `header` / `main#main` / `footer`, one `h1` per page, logical heading order (implemented in shell).
- Every interactive element is reachable and operable by keyboard. Visible focus. No keyboard traps (dialogs trap intentionally and release on close).
- Text contrast ≥ 4.5:1 (≥ 3:1 for large text and UI components). Tokens in §2 are pre-validated.
- Images: meaningful `alt` text (suppliers are prompted for captions and alt text). Decorative images use `alt=""`. Do not name event attendees unless permitted.
- Forms: labels, `aria-describedby` for help and errors, error summary on submit for long forms, focus moves to the first invalid field.
- Live regions for async status (implemented in `ApiStatus`).
- Drag-and-drop always has a keyboard alternative.
- `lang="en-PH"` on the document (implemented). Filipino/Hiligaynon localization [TBD].
- Tests: Testing Library queries by role (implemented pattern). axe checks and manual keyboard/screen-reader passes per release (see `TESTING_STRATEGY.md`).

## 16. UX writing, labels, helper text and validation messages

- **Voice:** friendly, clear, local, concise. Speak to the user ("your event"). Use sentence case for all UI text.
- **Brand:** always `foreventsPh`.
- **Honesty rules [C]/[R]:**
  - Never "Book now", "Booked" or "Confirmed booking". Use "Send inquiry", "Request a proposal", "Accept proposal".
  - After an inquiry: "Your inquiry was sent to {Supplier}. They can contact you using the details you provided." Never claim a reply or a booking.
  - Prices: "From ₱X" or "Starting at ₱X", plus "Final price depends on your event details."
  - Verified badge tooltip: "foreventsPh reviewed proof that this business actively provides event services. This is not a guarantee of service quality."
  - Paid placements are labeled "Featured".
- **Labels:** nouns for fields ("Event date"), verbs for buttons ("Save changes").
- **Helper text:** explain why we ask ("We only share your number with suppliers you contact.").
- **Validation messages:** say what is wrong and how to fix it.

| Case | Message |
|---|---|
| Required | "Enter your event date." |
| Email | "Enter an email address like name@example.com." |
| PH mobile | "Enter a mobile number like 0917 123 4567." |
| Too long | "Keep this under 500 characters." |
| File type | "Upload a JPG, PNG or WebP image." |
| File size | "This photo is larger than 10 MB. Choose a smaller file." |
| Plan limit | "You've used all 6 photos on the Free plan. Remove a photo or upgrade." |

- Dates: `20 Dec 2026` (`en-PH`), times `3:00 PM`. Currency ₱ with thousands separators.

## 17. Component naming conventions and React implementation standards

- **Files:** kebab-case for every file (`api-status.tsx`, `use-page-title.ts`); components exported in PascalCase (one exported component per file); hooks named `useThing` in `use-thing.ts`. Tests live in `tests/frontend/`, not next to the source.
- **Folders (implemented):**
  - `src/app.tsx` (entry) and `src/routes.tsx` (route tree); `src/providers/` (query client and other app-wide providers).
  - `src/layouts/`: page shells (`public-layout.tsx`).
  - `src/pages/`: route-level components (thin: compose components).
  - `src/components/ui/`: shadcn primitives (generated, minimally edited).
  - `src/components/layout/` and `src/components/<domain>/` (e.g. `system/`): shared foreventsPh components.
  - `src/hooks/`, `src/types/`.
  - `src/lib/`: `api.ts`, `env.ts`, `utils.ts`, and `lib/<domain>/` for HTTP calls + Zod response schemas.
  - `tests/frontend/{behavior,fixtures,support}/` and `tests/e2e/`.
- **Imports:** use the `@/` alias, never deep relative paths across features.
- **Data:** server state only through TanStack Query (`queryKey` arrays `['domain', 'entity', params]`). Forms use React Hook Form + `zodResolver`. URL params hold filter state. No global store until a real need is documented.
- **API:** all HTTP goes through `@/lib/api` (credentials, XSRF, normalized `ApiError`). Responses are parsed with Zod at the boundary.
- **Styling:** Tailwind utilities with tokens only (`bg-background`, `text-muted-foreground`, `text-brand-strong`). No hard-coded hex values in components. Compose classes with `cn()`. Variants with `cva`.
- **Accessibility first:** start from semantic HTML. Radix primitives for complex widgets.
- **TypeScript strict** (enabled). No `any` without a comment explaining why.
- **Lint:** oxlint must be clean before commit.
- **Proposed component inventory:** `SiteHeader`, `MobileNav`, `MobileBottomBar`, `HeroSearch`, `CategoryChip`, `LocationCombobox`, `SupplierCard`, `SupplierGrid`, `VerifiedBadge`, `FeaturedBadge`, `PortfolioGrid`, `Lightbox`, `PackageCard`, `InquiryDialog`, `FilterSheet`, `EmptyState`, `ErrorState`, `StatusBadge`, `DashboardShell`, `DataTable`, `StatCard` (dashboards only), `PlanLimitMeter`, `UploadDropzone`, `ProposalComparison`, `ReasonDialog`.

## 18. Page hierarchy, information architecture and navigation rules

```
Public                              Customer (/account)        Supplier (/supplier)          Admin (/admin)
/                                   /account                   /supplier/register            /admin
/suppliers            (directory)   /account/requests          /supplier/login               /admin/verifications
/suppliers/:slug      (profile)     /account/requests/:id      /supplier                     /admin/suppliers
/categories/:slug                   /account/inquiries         /supplier/profile             /admin/moderation
/locations/:slug                    /account/proposals         /supplier/portfolio           /admin/event-requests
/search?q=&category=&location=      /account/saved             /supplier/packages            /admin/leads
/event-request        (Phase 2)     /account/settings          /supplier/inquiries           /admin/taxonomy/*
/guides, /guides/:slug (Phase 5)                               /supplier/leads               /admin/plans
/about /contact /terms /privacy     /login /register           /supplier/proposals           /admin/subscriptions
                                    /forgot-password           /supplier/analytics           /admin/payments
                                                               /supplier/subscription        /admin/reports
                                                               /supplier/settings            /admin/audit-log
                                                                                             /admin/settings
```
Rules: maximum three clicks from home to any supplier. Every page has a single clear purpose and H1. Private routes are never linked from public pages except via sign-in. Public URLs are human-readable slugs. Private resources use ULIDs. Route paths are final once public, so changes need redirects.

## 19. Image handling, portfolio presentation and optimization

- Source images come only from the API's processed variants (`thumb` 400w, `card` 800w, `large` 1600w WebP). Never hotlink third-party images.
- Always set `width`/`height` or `aspect-ratio` to prevent layout shift. `object-cover` crops in grids, full image (`object-contain`) in the lightbox.
- `loading="lazy"` and `decoding="async"` below the fold. The above-the-fold hero/cover uses `fetchpriority="high"` and no lazy loading.
- `srcset` + `sizes`, e.g. grid: `sizes="(min-width:1280px) 25vw, (min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"`.
- Placeholder: `bg-muted` block while loading. Broken image: neutral placeholder with an icon, and the page still renders.
- Portfolio presentation: the supplier chooses the order. The first image is the cover by default. Captions are optional, alt text is prompted. No watermarks or overlays on public images except a small "Featured" badge where applicable.
- Uploader UX: client-side pre-checks (type, size) for fast feedback, but the server is authoritative. Show per-file progress and server processing status.

## 20. Design quality checklist

### 20.1 Before a UI work item is accepted
- [ ] Uses tokens only; no hard-coded colors, arbitrary sizes or new shadows.
- [ ] Checked at 360, 390, 768, 1024 and 1440px and at 200% zoom; no horizontal scroll.
- [ ] Keyboard-only pass: reachable, visible focus, logical order, `Esc` closes overlays.
- [ ] Screen-reader sanity: landmarks, headings, labels, live regions.
- [ ] Contrast verified for any new color pairing.
- [ ] Loading, empty, error, success and disabled states designed and implemented.
- [ ] Copy follows §16 (brand casing, honest claims, helpful errors).
- [ ] Images have dimensions, alt text and responsive sources.
- [ ] Touch targets ≥ 44px on mobile.
- [ ] No fake data, testimonials, ratings or statistics; placeholders are clearly development-only.
- [ ] Tests updated (role-based queries).

### 20.2 Anti-patterns that fail review
Generic SaaS gradients · stacked oversized rounded cards · decorative metric cards on public pages · multiple badges per card · olive-heavy backgrounds · placeholder-only form labels · hover-only actions · infinite spinners without text · claims of bookings or replies the system can't know.

### 20.3 Exceptions
Document any justified deviation here: component, reason, approver, date.

| Component | Deviation | Reason | Approved by | Date |
|---|---|---|---|---|
| — | — | — | — | — |

### Version history
| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-19 | Initial design system for the Laravel + React/Vite architecture; tokens implemented in `src/index.css` |
