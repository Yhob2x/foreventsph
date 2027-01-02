# Responsive audit

Date: 2027-01-02. 80 page views (19 public, 12 customer, 13 supplier, 36 admin and sign-in) were loaded and measured at 320, 375, 390, 430, 768, 1024, 1280 and 1440 px. Microsoft Edge with a simulated screen. No real phone was used.

## Measured results

| Check | Result |
|---|---|
| Page wider than the screen | 0 of 640 measurements. The check was tested with a planted 900 px element and found it. |
| Controls below 24×24 px | Only checkboxes and radio buttons (20 px). They sit inside larger labels, and the target-size rule of axe passes on the seven pages checked at 390 px. |
| Controls below 44 px high | None on most public pages at 390 px. The exceptions are checkboxes and a few small controls. |
| Tables on phones | Admin tables become labelled cards. Only the two tables in the market report scroll sideways. |

## By width

| Width | Result |
|---|---|
| 320 | Usable. Long service names break inside a word in the event request form ("Photograph y"). P4: the guidelines start at 360 px. [Screen](screenshots/C14-service-names-320.webp) |
| 375, 390 | No work on the first screen (V2, P2). 11 of 14 plan sections are off screen without a cut-off label (C7, P3). The business switcher is missing on the supplier's tab pages (S6, P2). |
| 430 | As 390. In the plan, a label is cut off, so the row shows that it scrolls. |
| 768 | Admin buttons cover Order and Status (A4, P3). [Categories](screenshots/A04-categories-768.webp). Public pages are good: [Home](screenshots/home-768.webp). |
| 1024 | A4 is still present. The first row of work is below the first screen at 800 px height: [Home](screenshots/home-1024.webp). |
| 1280, 1440 | Good. |

## Content order on phones
- **Supplier profile:** name, proof, facts, actions, then photos. "Message" stays at the bottom of the screen. Good.
- **Supplier inquiry:** six detail rows come before the customer's question. Wrong order (S2, P2). [Screen](screenshots/S02-inquiry-390.webp)
- **Header search icon:** from other pages it opens Home at the top instead of the search box (C2, P3). [Screen](screenshots/C02-header-search-390.webp)
- **Selected category:** it is not scrolled into view, so the customer cannot see what is chosen (C14, P3). [Screen](screenshots/C01-empty-category-390.webp)

## Keep
- The bottom bar on phones, which gives way to a page's own action bar.
- "Show results" staying in view in the filter panel.
- Save buttons staying in view in long forms.
- Cards instead of tables in admin.

## Not tested
Real phones, landscape, the on-screen keyboard, Safari, and very long business names.
