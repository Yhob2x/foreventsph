# foreventsPh: recommended features and business justification

| | |
|---|---|
| Date | 2026-12-22 |
| Status | **Proposal for owner review.** Nothing is approved or built. |
| Source | `behance-feature-audit.md` (feature-by-feature ratings and code evidence) |

## 1. Principles behind the selection

1. **Help a customer move from "who does this in Kabankalan?" to a Messenger conversation.** A feature that does not shorten that path, or build the trust needed to take it, is not recommended.
2. **Reuse before adding.** Several Behance-like structures already exist unused (`portfolio_albums`, `external_video_url`, `content_reports`, `suppliers.views_30d`, `notifications`). Use them, and add tables only where nothing fits.
3. **Small market, honest numbers.** Kabankalan will have tens of suppliers, not thousands. Popularity rankings and "trending" lists are noisy at this size and reward whoever joined first. Counts stay real, start at 0 and never change organic order (ADR-0005 §5, MASTER_BLUEPRINT §2.2).
4. **Free suppliers stay discoverable.** Organic search, feed, category and location pages, the inquiry channel and basic stats remain free (MASTER_BLUEPRINT §2.2: direct inquiries for all plans).

## 2. Recommended features

Ordered by value to customers and suppliers, then by effort.

### R-1 Trust and UX quick wins (no new tables)

**What**
- Show `years_in_business` and event types served on the public profile.
- Add a profile **Share** button using the existing `/share/suppliers/{slug}` preview.
- Fix the inquiry dialog's focus trap, Escape and target sizes.
- Fix the misleading inbox copy.
- Add `srcset` for the 400/800/1600 variants.
- Show photo thumbnails in admin publication review.
- Add multi-file upload.
- Give valid empty locations an honest empty state.

**Why**
- Every fix touches the conversion path (profile → inquiry) or supplier onboarding.
- The data already exists.
- The inquiry dialog is the only lead channel, and it currently fails WCAG 2.2 AA focus rules.
- `srcset` cuts mobile data on the phones most Negros customers use.

**Value:** high for users and leads. Low complexity. No infrastructure cost.

### R-2 Event albums ("projects"): needs an owner decision

**What**
- A supplier can group photos into an event: title, short description, event type, town, month.
- The first photo, or a chosen one, is the cover.
- On the profile, the Work tab shows album covers, with a "Single photos" group for loose photos.
- The Home feed stays photo-based.
- A new photo-level **event type** filter ("Wedding work") uses the album's event type.

**Why**
- Customers judge event suppliers by "have they done an event like mine?". An album titled "Garden wedding, Kabankalan, Nov 2026" answers that better than 6 loose photos.
- It also unlocks real event-type discovery. Today the `event` filter matches a supplier's event types, so a supplier's birthday photos appear under Wedding.

**Reuse:** the `portfolio_albums` table already has every column needed, including `cover_portfolio_item_id`, and `portfolio_items.portfolio_album_id` already exists.

**Decisions it needs**
1. Amend ADR-0005, which recorded "project pages were offered and not chosen".
2. Revisit `portfolio.max_photos` (Free = 6) under OD-05. Options:
   - (a) Raise the Free photo cap, for example to 12.
   - (b) Keep photos at 6 and add an `albums.max` feature.
   - (c) Leave both, accepting that a Free supplier gets one or two small albums.

   Recommendation: (a). Thin portfolios hurt every customer, not only the supplier, and storage per photo is small (3 WebP variants, ~0.5 MB).

**Value:** high for business, users and leads; medium revenue (album and photo limits per plan). Medium complexity. No new infrastructure.

### R-3 Supplier performance dashboard (WP-2.8, moved earlier)

**What:** real, period-based numbers on the supplier's Dashboard tab:
- Profile views.
- Photo views.
- Viewer opens.
- Appreciations.
- Saves.
- Messenger opens (contact clicks).
- Inquiries by status.

Free (`analytics.level = basic`) gets totals for the last 30 days. Standard and advanced can later add trends, per-photo breakdowns and referrers (Phase 4).

**Why**
- Suppliers stay and pay when they see that the platform sends people to them.
- It is the only honest answer to "is foreventsPh working for me?" without promising leads.
- BR-278 applies: real data only, no benchmarks.

**Needs:** profile-view tracking (BR-270, missing) and a contact-click event (REQ-M05-05, missing). Both follow the existing `portfolio_views` hashed-visitor pattern.

**Value:** high business and revenue value (the anchor for paid analytics). Low–medium complexity. Two small tables.

### R-4 Customer inquiry history and response status (WP-2.6)

**What**
- Signed-in customers get **My inquiries** under Account: supplier, date, event type and status (sent, seen, replied, closed).
- The inquiry form is prefilled from the account.
- Guests keep today's flow.

**Why**
- Customers contact several suppliers per event. A list of whom they contacted, and who has seen it, is the core planning tool.
- It turns a one-off guest into a returning user.
- It feeds the supplier response-rate signal the blueprint ranking already expects (§7.4, BR-275).

**Needs:** a nullable `supplier_inquiries.customer_user_id`, which the migration already announces for Phase 2. The customer sees only their own rows (policy).

**Value:** high for users, medium for leads. Medium complexity. No infrastructure.

### R-5 "Best of foreventsPh" curated section (WP-2.4, already planned)

**What:** admins hand-pick portfolio photos (later albums) for a labeled section on Home. Picks are never sold.

**Why:** gives new visitors a quality first impression, and gives suppliers a reason to upload better work. Editorial, so there is no popularity bias.

**Value:** high for business and users. Low complexity. No infrastructure.

### R-6 Content reports and photo moderation

**What**
- A **Report** link in the photo viewer and on profiles. Reasons: copyright, impersonation, inappropriate, spam, fraud.
- An admin queue to dismiss or act on reports.

**Why**
- A portfolio marketplace invites copied photos, such as another studio's wedding shots.
- Customer trust depends on removing them quickly.

**Reuse:** the frozen `content_reports` table, `ContentReport` model and its 3 enums already match. Building this "unfreezes" them, as CLAUDE.md rule 8 allows for the owning WP.

**Value:** high for business. Medium complexity. No infrastructure.

### R-7 Work feed on category and location pages, and one filter component

**What**
- Category and location pages get the same Work | Suppliers switch and the same `FilterSidebar` as Home.
- Retire `discovery-filters.tsx`.

**Why**
- "Photographers in Kabankalan" should show photos first, the same as Home.
- One filter component means one behaviour to learn and maintain.

**Value:** medium for users. Low complexity. No infrastructure.

## 3. Optional features (build only after real use shows the need)

| ID | Feature | Build trigger |
|---|---|---|
| O-1 | **Named shortlists** ("Debut – March"), adding suppliers and photos, plus an unlisted share link for family or a coordinator | Saved is used by real customers (more than a handful of saves per active customer) |
| O-2 | External video links (YouTube, Vimeo, Facebook allowlist, BR-068) as portfolio items | Videographers and lights-and-sound suppliers join and ask for it |
| O-3 | First-party traffic sources (referrer + `utm_source`) for suppliers | After R-3; part of a paid analytics level |
| O-4 | Inquiry conversion (booked outcome share) on the dashboard | Minimum sample rule decided (BR-275, OD-21) |
| O-5 | Share counts | After R-3, if suppliers ask |
| O-6 | Free-text "booking info" on the profile ("book 3 months ahead") | Supplier demand |
| O-7 | Trending or most-viewed sections | OD-20 decided, Phase 3 analytics live, and enough suppliers per category that a list is meaningful |

## 4. Not recommended

| Feature | Reason |
|---|---|
| Follow suppliers | Duplicates Save. Customers plan one event, not a long-term stream. Needs notifications and mail (OD-16) to be useful at all. |
| Comments | Behave like unmoderated reviews before OD-14. Moderation cost. Risk of fabricated praise or attacks. The inquiry is the right channel. |
| Moodboards from other users' photos | Copyright and attribution risk; Behance-specific |
| Video uploads | Forbidden by BR-068; storage, transcoding and bandwidth cost |
| Internal chat | Messenger is the channel (OD-03). WP-2.6 "inquiry messages" stays optional and text-only. |
| Availability or booking calendar | Booking calendars are out of scope (FUNCTIONAL_REQUIREMENTS out-of-scope list) |
| Popularity as default order | Breaks ADR-0005 §6 and the organic-order rule |
| Notifications for new projects | Depends on Follow; low value |

## 5. Already implemented: keep and improve

| Feature | Keep | Improve |
|---|---|---|
| Home feed with Work \| Suppliers, Filter, sort, endless scroll | Yes | `srcset`; Work feed on category and location pages (R-7) |
| Behance-style profile and own-profile editor | Yes | Years in business, event types, Share (R-1); albums (R-2) |
| Photo viewer, More Like This, Copy link, Share | Yes | View count in the viewer; Report (R-6) |
| Favorites (save suppliers) | Yes | Shortlists later (O-1) |
| Appreciations and view counts | Yes | Show them to the supplier (R-3) |
| Messenger inquiry with consent and clipboard | Yes | Dialog accessibility (R-1); history (R-4) |
| Supplier inbox | Yes | Status filter, per-card pending state |
| Verification and publication review | Yes | Thumbnails and inline reasons (R-1) |
| Onboarding topics and "For you" | Yes | — |

## 6. Monetization assessment

Phase 4 starts only after the §20.4 validation gate: 30+ published suppliers in Kabankalan across 6+ categories, 100+ inquiries a month, ≥50% response rate, and 5+ suppliers willing to pay. Nothing below should be built before that gate.

| Lever | Fit | How it stays fair | Measurable by |
|---|---|---|---|
| **Featured placements** per category or location page (WP-4.4) | **Good.** Already planned. | Separate labeled slot ("Featured"), never mixed into organic results. Views and clicks from the slot are tagged and excluded from popularity signals (BR-251). Never implies verification (BR-253). | Impressions, profile views and Messenger opens from the slot (needs R-3 events with a `source` field) |
| **Promoted portfolio photos or albums** in the Home feed | Fair, after Featured works | Same label and source tagging. At most one promoted tile per N organic tiles. | Same as above |
| **More portfolio capacity** (photos, albums) | **Good.** The model already supports it (`portfolio.max_photos`, plus `albums.max` if chosen). | Free keeps a useful minimum (see R-2). Downgrade hides, never deletes (§10.4). | Upgrade rate |
| **Analytics levels** (basic free, standard and advanced paid) | **Good.** `analytics.level` is already seeded. | Free keeps 30-day totals. Paid adds trends, per-photo stats and referrers. Never invented benchmarks (BR-278). | Paid conversion among dashboard users |
| **Premium profile** (more categories or service areas, profile-wide video links) | Fair | Limits are entitlements in the DB, not code. The Verified badge is never sold. | Upgrade rate |
| **Promotional credits or tokens** | **Not now** | Adds a ledger and payment idempotency (like lead credits, deferred WP-4.5) for little gain over a monthly plan | — |

**Rules**
- Never promise inquiries or bookings in pricing copy.
- Show paid suppliers the performance of what they paid for, using the same real counters as everyone else.
- No recurring paid service is needed for any of this: MySQL counters only, no external analytics.
