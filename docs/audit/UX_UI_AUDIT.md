# UX and UI audit

2026-12-23. Based on screenshots of real screens at 1440 and 360 px. Behance is the quality reference for its patterns only. Numbers refer to `AUDIT_REPORT.md`.

## Kept

White canvas, one blue accent, photos first, one header, profile column with tabs, few cards and no shadows on content. First-time visitors see what the site is, a search field, categories and real work without scrolling on desktop.

## Supplier types

One synthetic supplier per category, with details, a service and a package.

| Category | Opens on | Specific information | Result |
|---|---|---|---|
| Photography, Videography | Work | Specialty, style, drone | Good |
| Catering, Cakes & Desserts | Menus & packages | Cuisine, service style, guests, price per head (catering) | Heading fixed (47) |
| Venues | Work | Setting, facilities, venue type, guests | Hint added (49) |
| Event Styling & Florists, Hair & Makeup | Work | Specialty; theme or look on albums | Good |
| Event Coordinators | Work | Scope, team size | Good |
| Sounds & Lights, Rentals, Souvenirs | Catalog | Item type, quantity, power, minimum order, days to make | Empty boxes removed (54) |
| Hosts & Entertainment | Work | Act type, language | Good |

Fields come from the database and admins can edit them. No category needs its own page or code.

## Found and fixed

Phone dialog (44), review page guidance (45), upload page (51), direct links to a field (52), empty space in cards (55), error references (56), example text (57).

Second round: error position and phone lead details (73), unsaved text (74), honest load errors (75), visible keyboard focus, 44 px fields and close buttons, Clear filters keeps the category or place you are on, and wording (78).

## Accessibility

axe-core on the changed screens (review page, edit dialog, photos, audit log, supplier list), both sizes: no findings except the admin home link, whose spoken name contains the visible text and more. Left as it is.

## Decided

Suppliers now take turns in the Home feed (58), see `AUDIT_REPORT.md`.
