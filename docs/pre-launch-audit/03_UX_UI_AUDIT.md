# 03. UX and UI audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

> **Update, 30 December 2026 (WP-9.32):** L-26 is fixed. The original finding stays below as it was written. See [document 14](14_REMEDIATION_REPORT.md).

**Result:** the interface is clear, consistent and works on small phones. Problems are small and local.

## Method

A script opened 45 pages (public, customer, supplier and admin) at eight widths: 320, 375, 390, 430, 768, 1024, 1366 and 1920 px. On each page it looked for sideways scrolling, small touch targets, console errors and WCAG A and AA violations (axe, at 390 and 1920 px). A selection of the screenshots was then looked at by eye. Keyboard use was tested on the supplier profile and its inquiry window. The pages held synthetic data with plain coloured pictures, so photo quality could not be judged.

## Results

| Check | Result |
|---|---|
| Pages completed | 45 of 45 |
| Sideways scrolling | 1 page, at 320 px only (L-23) |
| Automatic WCAG violations | One rule, on admin pages only (L-22) |
| Public, customer and supplier pages | No automatic violation |
| Keyboard: order, visible focus, "Skip to content" | Pass on the page tested |
| Inquiry window: focus stays inside, Escape closes it, focus returns | Pass: 0 of 30 Tab presses left the window |
| Screen reader, real phones, 200% text size | Not tested (UNVERIFIED) |

## By area

| Area | Assessment |
|---|---|
| First impression | Purpose, place, search and real work are visible on the first phone screen |
| Navigation | Short main menu. Phone tabs scroll sideways, and the selected tab scrolls into view |
| Supplier profile | Trust text, tagline, category, town and work in a sensible order; the Message button stays on screen |
| Forms | Short, visible labels, clear errors, optional parts marked |
| Empty, loading and error states | Present and helpful; a failed request offers "Try again" |
| Design consistency | One button style, one accent colour, one type family |
| Admin | Dense but readable on a computer, usable on a phone |

## Findings

| ID | Severity | Affected user | Finding and evidence | Expected | Recommended solution | Complexity |
|---|---|---|---|---|---|---|
| L-26 | Low | Customers on slow connections | "Ask for offers" from an event plan can be sent before its event type and town lists have loaded. The browser then says "Please select an item in the list" although the plan already contains both, and nothing is sent. Found while tracing browser test E2E-20: the click arrived, both lists were empty, and no request left the browser. A second try works | The filled-in form can be sent, or the button waits | Keep the loading state, or disable the button, until both lists have arrived (`account-event-request-new.tsx`) | Small |
| L-20 | Low | Phone users | The consent checkbox in the inquiry form is 16 px. Its label can also be tapped, so the rule passes, but the box is hard to see and hit | 20 to 24 px, as on other pages | Use the larger size | Small |

L-05, L-21, L-22 and L-23 are visual or wording findings too. They are described in documents 11, 06 and 05.

## What to keep

The profile layout, the short inquiry form, the plain explanations of "Verified", and the empty states. None of them needs a redesign.
