# foreventsPh: multi-category supplier and portfolio architecture

| | |
|---|---|
| Date | 2026-12-22 |
| Status | Audit and proposal, approved by the owner (CAT-1…CAT-4, 2026-12-23). **Built:** §8 rows 2–3 in WP-2.10; rows 1, 4, 5 and 6 in WP-2.12 (2026-12-23; `rentals` with gowns and attire as a specialty, supplier-scope details, guests and `attr` filters, presentation: default tab, highlights, card line). Row 7 (album tags, specs, `pairs`), the catalog grid and the menu list on the Services tab, and the §5.6 consent copy in WP-2.13 (2026-12-23; owner check pending). It amends the album design (WP-2.10) in `foreventsph-technical-impact.md` §2 where noted. |
| Principle | foreventsPh is a multi-category event-supplier marketplace, not a photography site. Every supplier shows what they actually sell, in a form that helps a customer decide and send an inquiry. |
| Constraints kept | One Laravel app, MySQL/MariaDB (ADR-0007). No search engine (§7.3). No video uploads (BR-068). No fabricated data. Categories are admin-configurable (MASTER_BLUEPRINT §1.5). Schema is added only in the WP that uses it (CLAUDE.md rule 8). Negros only. |

## 1. Existing supplier category audit

### 1.1 What exists

**`supplier_categories`** (`2026_12_19_100004`): flat list.

| Column | Notes |
|---|---|
| `name`, `slug` (unique), `description` | |
| `icon_key` | |
| `is_active` | |
| `sort_order` | |

- No parent and no category-specific fields.
- Admins manage it at `/admin/taxonomy/categories` (`Admin/CategoryController`).

**`supplier_category_assignments`**: many-to-many supplier ↔ category, with `is_primary` and `sort_order`. A supplier may have up to **5** categories. The limit is hard-coded as `MAX_CATEGORIES` in `app/Services/Suppliers/SupplierProfileService.php:32`, not as an entitlement. The first pick is the main category (onboarding, UI_UX §11.2).

**`event_types`**: a separate dimension (Wedding, Birthday, Debut, Christening, Anniversary, Corporate, Other), linked to suppliers through `supplier_event_types`.

**Services** (`supplier_services`) belong to one category:

| Column | Notes |
|---|---|
| `price_from`, `price_to` | |
| `price_unit` | `PriceUnit`: per_event, per_hour, per_day, per_head, per_item |
| `description` | |

**Packages** (`supplier_packages`) belong to an optional category and an optional service:

| Column | Notes |
|---|---|
| `price_type` | `PackagePriceType`: fixed, starting_at, range, on_request |
| `min_guests`, `max_guests` | |
| `inclusions` | JSON list |

**Portfolio:** single photos (`portfolio_items`) that belong to the supplier, not to a category. Albums exist in the schema but are unused (`portfolio_albums`, with `event_type_id`, `location_id`, `event_month`, `cover_portfolio_item_id`). Video links exist in the schema but are unused (`portfolio_items.external_video_url`, `PortfolioItemType::VideoLink`).

**Search:**
- FULLTEXT on `suppliers(name, tagline, description)` and `supplier_services(name, description)`.
- Filters: category, location (a province includes its towns), event type, max price (`suppliers.min_package_price`), verified (`app/Models/Supplier.php:68-124`).
- No category-specific filters, and no guest-count filter, although `max_guests` exists on packages.

### 1.2 Seeded categories versus the requested list

The ten seeded categories (`database/seeders/SupplierCategorySeeder.php`) match MASTER_BLUEPRINT §1.5. The local DB has the same ten, all active.

| Requested | Existing slug | Verdict |
|---|---|---|
| Photography and Videography | `photography`, `videography` | **Keep separate.** In Negros they are often different businesses, and a combined studio picks both (multi-category). |
| Catering and Food Services | `catering` (+ `cakes-desserts`) | Keep. Cakes stay separate: different customer decision and price range. |
| Event Venues and Accommodation | `venues` | Keep. Accommodation becomes a venue *facility* ("rooms for guests"), not a category. foreventsPh is not a lodging directory. |
| Event Styling and Decoration | `event-styling-florists` | Keep |
| Sounds, Lights, Technical Production | `sounds-lights` | Keep. Production (LED wall, stage, effects) is a specialty within it. |
| Makeup and Beauty | `hair-makeup` | Keep |
| Event Equipment and Rentals | **missing** | **Add** `rentals` ("Rentals & Equipment": tables, chairs, tents, tableware, gowns and attire, photo booths) |
| Transportation and Logistics | **missing** | **Add** `transport` ("Bridal Cars & Transport") when the first real supplier applies |
| Entertainment and Performers | `hosts-entertainment` | Keep |
| Event Planning and Coordination | `event-coordinators` | Keep |
| Printing, Souvenirs, Giveaways | **missing** | **Added 2026-12-23** (owner named souvenir suppliers) as `souvenirs` ("Souvenirs & Giveaways"); invitations and printed items are item types in it |
| Other Event-Related Services | — | **Do not add.** A catch-all category empties discovery: nobody filters by "Other". Admins add a named category when a real supplier needs one. |

Adding a category needs no code: admins use the taxonomy page. Two small code touches remain:
- Map a new `icon_key` in `resources/js/components/supplier/category-icon.tsx`. Unknown keys fall back to a tag icon.
- Fix the stale seeder comment ("icon_key names a Lucide icon"); icons are Dafyn now.

**Owner question (CAT-1):** should gowns and attire rental be its own category? It is a common separate business in Negros. The alternative is a specialty under Rentals.

## 2. Proposed category hierarchy

**Recommendation: keep categories flat. Add specialties (one level of tags per category) instead of subcategories.**

| Option | For | Against |
|---|---|---|
| Parent/child categories (`parent_id`) | Familiar | Deeper URLs and empty sub-pages in a small market; a supplier must choose a leaf; onboarding gets longer; breaks the "first pick = main" rule |
| **Flat categories + per-category specialties** (recommended) | One page per category with enough suppliers; specialties work as filters and profile chips; admin-configurable; no URL change | Specialties are not their own landing pages. That is fine until a specialty has real volume (Phase 5 SEO). |

Resulting structure, with examples of specialties (admin-editable seeds, not code):

| Category | Specialties (examples) |
|---|---|
| Photography | Wedding/prenup, Debut and portrait, Kids and family, Corporate events, Drone |
| Videography | Same-day edit, Highlights film, Documentary, Livestream, Drone |
| Catering | Buffet, Plated, Packed meals, Lechon, Grazing table |
| Venues | Function hall, Garden, Beach or resort, Restaurant, Church-adjacent hall |
| Event Styling & Florists | Stage and backdrop, Floral, Balloon, Kiddie theme, Ceiling and draping |
| Sounds & Lights | Sound system, Lighting, LED wall, Stage and truss, Effects (smoke, sparkler) |
| Hair & Makeup | Bridal, Debut, Airbrush, Hair styling, Groom and entourage |
| Hosts & Entertainment | Host or emcee, Band, DJ, Dancers, Magician or clown, Mascot |
| Event Coordinators | Full planning, On-the-day coordination, Kids parties |
| Cakes & Desserts | Wedding cake, Kids cake, Cupcakes, Dessert table |
| Rentals & Equipment (new) | Tables and chairs, Tents, Tableware, Gowns and attire, Photo booth |

## 3. Category-specific portfolio requirements

What a customer needs to decide, and which existing structure covers it.

| Category | Customer decides by | Portfolio form | Key facts | Existing fit | New need |
|---|---|---|---|---|---|
| Photography | Style, past coverage of similar events | Albums per event, large images | Style, deliverables, drone | Albums (WP-2.10), packages | Specialties; style attribute |
| Videography | Motion work | Video links + stills | Deliverables (SDE, highlights), turnaround | `external_video_url` (unused) | **Video links** (O-2), promoted for this category |
| Catering | Food, menu, price per head, capacity | Food galleries, **menus as packages** | Cuisine, service style, guests min–max, per-head price | Packages: `inclusions` = menu lines, `min/max_guests`, `price_unit = per_head` (services) | Cuisine and service-style attributes; **guest filter** |
| Venues | Capacity, indoor/outdoor, facilities, location | Galleries per area or set-up | Capacity, indoor/outdoor, parking, aircon, rooms, kitchen, seating layouts | Packages (hall + guests), `show_address` | Facilities attribute; guest filter; address shown by default for venues |
| Styling | Themes, set-ups | Albums per event, tagged by theme | Themes, inclusions | Albums, packages | Album **theme tags** |
| Sounds & Lights | Equipment, scale | Albums per installation + equipment list | Equipment list, event scale (pax), power needs | Services as catalog lines (`price_unit` per_day/per_item) | Specs on services; service photo; video links |
| Rentals | Catalog, quantity, price | **Catalog** of items with photos | Item, quantity available, unit price, delivery and set-up | Services (`per_item`, `per_day`) | Service photo; quantity and specs fields |
| Hair & Makeup | Looks, before/after | Albums, optional **before/after pairs** | Bridal or debut, airbrush, travel to venue | Albums, packages | Pair layout; client consent (§5.6) |
| Entertainment | Performance | Video links + photos | Act type, languages, set length | Packages | Video links; **language** attribute (Hiligaynon, Cebuano, Filipino, English) |
| Coordinators | Past events, scope | Albums | Full or on-the-day, team size | Albums, packages | Specialties |
| Cakes | Designs, flavours | Gallery | Tiers, flavours, lead time | Packages | Specialties |
| Transport | Vehicle | Gallery per vehicle | Vehicle type, seats | Services | Specs on services |
| Souvenirs | Product samples, MOQ | Catalog | Minimum order, lead time | Services | Specs on services |

Conclusion: three pieces of shared machinery cover every row: **albums**, **services as catalog lines** and **packages**. Only a small typed-attribute layer and two presentation variants (catalog, before/after) are new.

## 4. Shared portfolio architecture

One engine, configured per category by data. No category-specific modules.

```
Supplier ──< category assignments (primary + up to 4)
   │
   ├──< portfolio_albums ("projects": event, set-up, menu shoot, vehicle…)
   │       ├── event_type, location, month          (exists)
   │       ├── supplier_category_id                 (new, nullable: which offer this shows)
   │       ├── supplier_service_id                  (new, nullable: catalog line it illustrates)
   │       ├── layout: gallery | pairs              (new, default gallery)
   │       └──< album attribute values (theme, style)  (new, filterable tags)
   │
   ├──< portfolio_items (photo | video link)        (exists; video links enabled)
   │
   ├──< supplier_services (catalog lines)           (exists)
   │       └── specs JSON (quantity, size, power…)  (new, display only)
   │
   ├──< supplier_packages (menus, bundles, venue halls)  (exists: inclusions, guests, price type)
   │       └── specs JSON                           (new, display only)
   │
   └──< supplier attribute values (specialties, cuisine, facilities, languages…)  (new, filterable)

supplier_categories
   ├── presentation: gallery | menu | venue | catalog | performer   (new: profile emphasis)
   └──< category_attributes (definitions, admin-editable)            (new)
           └──< category_attribute_options                           (new)
```

**Rules**
1. **Albums are the portfolio unit for every category.** A wedding coverage, a buffet set-up, a venue's garden area, a stage installation, a rental set (tables and tents) or a bridal car are all albums. Loose photos stay allowed.
2. **Catalog = services.** Rentals and equipment use `supplier_services` with `price_unit` per_item or per_day, and an album (linked by `supplier_service_id`) for photos. There is no separate catalog table.
3. **Menus = packages.** Catering menus are packages whose `inclusions` list the dishes, with `min_guests`/`max_guests` and price. There is no separate menu table.
4. **Typed attributes, defined in data.** Category attributes are rows (key, label, type, options, scope, filterable), so admins can add "Cuisine" options without a deploy. The frontend renders them generically.
5. **Two scopes are stored relationally (filterable):** supplier and album. **Two are stored as JSON (display only):** service and package. This keeps filters indexable and avoids a full EAV system for display-only specs.
6. **Presentation is chosen by data, built in code.** `supplier_categories.presentation` picks one of five fixed, code-defined profile emphases. The supplier's **primary** category decides it.

## 5. Database and relationship recommendations

All changes are additive. Each table is created in the WP that first reads or writes it.

### 5.1 Category configuration (WP-2.12)

**`supplier_categories`:** add `presentation` (varchar 32, default `gallery`). Allowed values come from a new PHP enum `CategoryPresentation`: gallery, menu, venue, catalog, performer. Seed values:

| Category | Presentation |
|---|---|
| catering, cakes-desserts | menu |
| venues | venue |
| sounds-lights, rentals | catalog |
| hosts-entertainment | performer |
| all others | gallery |

**`category_attributes`**

| Column | Type / notes |
|---|---|
| `id` | |
| `supplier_category_id` | FK, cascade |
| `key` | varchar 64, unique per category |
| `label` | varchar 100 |
| `scope` | enum `CategoryAttributeScope`: supplier, album, service, package |
| `value_type` | enum: single, multi, integer, boolean |
| `unit` | varchar 16, nullable (`pax`, `pcs`) |
| `is_filterable` | bool; only scope supplier or album may be true |
| `sort_order` | |
| `is_active` | |
| timestamps | |

Unique `(supplier_category_id, key)`.

**`category_attribute_options`**

| Column | Type / notes |
|---|---|
| `id` | |
| `category_attribute_id` | FK, cascade |
| `key` | varchar 64, stable slug |
| `label` | varchar 100 |
| `sort_order` | |
| `is_active` | |
| timestamps | |

Unique `(category_attribute_id, key)`. Options are never hard-deleted once used; deactivate them instead.

### 5.2 Supplier-level values (WP-2.12)

**`supplier_attribute_values`**

| Column | Type / notes |
|---|---|
| `id` | |
| `supplier_id` | FK, cascade |
| `category_attribute_id` | FK, cascade |
| `category_attribute_option_id` | nullable FK, cascade; for single and multi values: one row per selected option |
| `int_value` | nullable int |
| `bool_value` | nullable bool |
| timestamps | |

- Unique `(supplier_id, category_attribute_id, category_attribute_option_id)`.
- Indexes `(category_attribute_option_id, supplier_id)` and `(category_attribute_id, int_value)`.
- The service layer checks that the attribute's category is one of the supplier's assigned categories. When a category is removed from a supplier, its values are deleted in the same transaction.

### 5.3 Album additions (fold into WP-2.10)

**`portfolio_albums`:** add these columns.
- `supplier_category_id`: nullable FK, null on delete. It must be one of the supplier's categories, so a multi-category studio can say "this is Videography work".
- `supplier_service_id`: nullable FK, null on delete.
- `layout`: varchar 16, default `gallery`, allowed `gallery`/`pairs`.

**`portfolio_album_attribute_values`** (only when album-scope attributes are first used, WP-2.12)
- Same shape as §5.2, with `portfolio_album_id` in place of `supplier_id`.
- Option-backed only: themes and styles are tags.

### 5.4 Service and package specs (WP-2.13)

**`supplier_services.specs`** and **`supplier_packages.specs`**: JSON, nullable.
- Validated by the Form Request against the active `category_attributes` of scope `service`/`package` for that row's category: known keys only, correct types, option keys exist.
- Display only, never filtered.
- Reason: rental quantity, a speaker's wattage or a vehicle's seats are many small facts, read on one page. They do not need joins.

**Service photo:** no new column. A service shows the cover of an album linked through `portfolio_albums.supplier_service_id`.

### 5.5 Video links (O-2, promoted)

- Enable `item_type = video_link` with `external_video_url`.
- Allowlist YouTube, Vimeo and Facebook (BR-068), normalized to an embed id.
- A video link counts toward `portfolio.max_photos`. Renaming the feature label to "Portfolio items" is an owner decision under OD-05.
- No third-party thumbnail hotlinking (UI_UX §19). Use a branded placeholder tile with a play icon, or fetch and store the thumbnail through the queue. Fetching is an external call, so it needs owner approval.

### 5.6 Privacy and trust

- **Before/after makeup photos and venue guests show real people.** The rights attestation (`portfolio_items.rights_attested_at`) wording should state that the supplier has the client's consent to publish. That is an OD-11 legal item, and a copy change only.
- **Attributes are supplier-declared.** Label them "as stated by the supplier"; the Verified badge does not cover them (BR-021). Never seed attribute values for real suppliers.
- **Venue addresses:** for `presentation = venue`, prompt the supplier to turn on `show_address` (the address is the product). Never force it.

### 5.7 What not to build

- Separate tables per category (`catering_menus`, `venue_halls`, `rental_items`).
- A generic EAV for every field.
- Subcategory trees.
- Per-category profile pages in code.
- A separate catalog module.

## 6. Category-specific search and filtering

**Generic filters (exist):** category, location, event type, budget, verified.

**New generic filter: guests.** `guests=N` matches suppliers with an active package whose `max_guests >= N`, or `max_guests IS NULL` with `min_guests <= N`. Suppliers without guest data are kept but sorted after matches, the same as the blueprint's budget rule (§7.3). It shows only for menu and venue presentations (catering, venues, cakes) and for coordinators. Index: `supplier_packages(supplier_id, is_active, max_guests)`.

**Category filters:** these appear in `FilterSidebar` only when exactly one category is selected (chip, category page or filter). Each category has at most 3 filterable attributes, so the panel stays short.

| Category | Filters |
|---|---|
| Photography | Specialty, Style (candid, traditional, cinematic), Drone |
| Videography | Specialty (SDE, highlights, livestream), Drone |
| Catering | Guests, Cuisine, Service style |
| Venues | Guests, Setting (indoor, outdoor, garden, beach), Facilities |
| Styling | Specialty, Theme (album tags) |
| Sounds & Lights | Specialty (sound, lights, LED wall), Event scale |
| Rentals | Specialty (item type) |
| Hair & Makeup | Specialty |
| Hosts & Entertainment | Act type, Language |
| Coordinators | Scope (full, on-the-day), Guests |

**Query**
- The URL param is `attr=cuisine:filipino,setting:garden`, which keeps §7.5 shareable URLs.
- Each pair becomes an `EXISTS` subquery on `supplier_attribute_values` joined to the option key. Options within one attribute are OR; different attributes are AND.
- On the Work feed, album-scope tags filter photos: a photo matches when its album carries the tag. Supplier-scope attributes filter by supplier, as all feed filters do today.
- Validation: unknown keys are ignored with a 422 field message, never an SQL error. At most 6 pairs.

**Search text:** keep FULLTEXT as is. Option labels are filters, not keywords. Only if real searches show people typing "lechon" with no hits (from the `search_logs` table in the technical-impact doc §8) should specialty labels be added to a searchable column.

**Ranking:** attributes never change relevance order. They only narrow the set (organic rule, MASTER_BLUEPRINT §7.4).

## 7. UX/UI presentation recommendations

Same header, profile shell, tabs, cards, filter panel and viewer everywhere (UI_UX §9). Only the emphasis changes, driven by the supplier's primary category's `presentation`:

| Presentation | Default tab | Info-column highlights (chips) | Work tab | Services tab |
|---|---|---|---|---|
| gallery (photo, video, styling, makeup, coordinators) | Work | Specialties, style, years in business | Album covers, then loose photos; video tiles with a play icon | Packages |
| menu (catering, cakes) | **Services** ("Menus & packages") | Cuisine, service style, "Serves 50–300 guests" (from packages) | Food albums | Packages first, inclusions shown as the menu list, price per head |
| venue | Work | "Up to 300 guests", setting, facilities, address and map link when shown | Albums per area or set-up | Halls and packages with capacity |
| catalog (sounds & lights, rentals) | **Services** ("Catalog") | Specialties, delivery and set-up | Installation albums | Catalog grid: service cards with album cover, unit price, quantity, specs |
| performer (hosts & entertainment) | Work | Act type, languages | Video tiles first, then photos | Packages (set length) |

**Other UX rules**
- **Supplier cards:** the photo strip stays for all categories. The second line shows the main category plus one highlight ("Catering · Serves up to 300"), never more than one, so cards stay comparable.
- **Category pages:** Work | Suppliers as built in WP-2.3a. Menu and catalog categories open on **Suppliers** by default, because the decision is not purely visual. Photo-led categories open on Work.
- **Editor:**
  - The "Edit profile info" dialog gets a **"Details for {category}"** section per assigned category. It renders `category_attributes` generically: chips for single and multi values, a number input with unit, a switch for boolean.
  - Service and package forms show the spec fields for their category.
  - The profile checklist adds "Add details for {main category}" only when the category has active attributes.
- **Before/after:** an album with `layout = pairs` shows items in pairs (odd = before, even = after), with a labeled divider. The viewer shows the pair side by side on desktop and stacked on mobile.
- **Filters:** category filters appear under a "{Category} details" heading in the panel, collapsed by default on phones. Do not show them with no category or with several.

## 8. Implementation complexity and priorities

> **Status (2026-12-23):** rows 1–6 built (WP-2.10, WP-2.12); row 7 built in WP-2.13 (album tags, service/package specs, service cover, `pairs`), owner check pending. Seeded album tags: Event Styling `theme` (filter), Hair & Makeup `look`; specs: Rentals `quantity`, `size`; Sounds & Lights `coverage`, `power-requirement`; Catering package `courses`.

| Priority | Item | WP | Complexity | Depends on |
|---|---|---|---|---|
| 1 | Add missing categories (`rentals`, and `transport` / `souvenirs-printing` when real suppliers apply) through the admin taxonomy page; add their icons; fix the seeder comment | Admin action + tiny code change in WP-2.10 | Low | Owner (CAT-1) |
| 2 | **Albums for every category**: add `supplier_category_id`, `supplier_service_id` and `layout` (gallery only at first) to the WP-2.10 spec; album category picker; album linked to a service shows as that service's photo | WP-2.10 (amended) | Medium | AUD-1 (approved) |
| 3 | **Video links** (YouTube, Vimeo, Facebook) as portfolio items with a placeholder tile | WP-2.10b (or inside WP-2.10 if small) | Low–Medium | Owner decision on counting toward the cap (§5.5) |
| 4 | **Guests filter** from existing package data | WP-2.12 (first part) | Low | — |
| 5 | **Category attributes engine**: `presentation` column, `category_attributes`, `category_attribute_options`, `supplier_attribute_values`; admin page to manage definitions; seed definitions (not values); editor section; profile highlight chips; `attr=` filter for supplier scope | WP-2.12 | **Medium–High** | Items 2 and 4 |
| 6 | **Presentation variants**: default tab, menu and catalog emphasis on the Services tab, card highlight line | WP-2.12 (second part) or WP-2.13 | Medium | Item 5 |
| 7 | Service and package `specs` JSON with generic fields; album theme tags (album-scope values); before/after `pairs` layout | WP-2.13 | Medium | Item 5 |
| — | Subcategory hierarchy, per-category tables, catch-all "Other" | — | — | Not recommended |

**Sequencing against the running plan**
- WP-2.4 is in progress and unaffected.
- WP-2.8 (dashboard) is unaffected.
- **WP-2.10 albums** adds the three album columns now. That avoids a second migration on the same table later.
- WP-2.6 and WP-2.11 are unaffected.
- WP-2.12 and WP-2.13 are new. They come after WP-2.11 unless the owner moves them earlier.

**Owner decisions**
- **CAT-1:** gowns and attire as its own category, or a Rentals specialty?
- **CAT-2:** approve WP-2.12 and WP-2.13, and their order against WP-2.6 and WP-2.11.
- **CAT-3:** do video links count toward the portfolio cap?
- **CAT-4:** specialty and attribute seed lists (§2, §6). These are owner-editable seeds; the examples above are proposals, not facts about suppliers.
