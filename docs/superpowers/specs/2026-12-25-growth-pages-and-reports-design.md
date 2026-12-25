# Town pages and guides, market report, more Negros towns (WP-5.2, WP-5.4, WP-5.5)

The owner asked for these three packages in this order, without a round of questions. The choices below were made while building and can be changed.

## Rule for all three

Nothing is invented. A page or figure without real content behind it stays hidden, is kept out of search engines, or says that there is not enough data.

## WP-5.2 Town pages and event guides

- **Service in a town:** `/locations/{town}/{category}`, for example photography in City of Kabankalan. It is the category page with the town fixed as well. Only open towns and active categories; anything else is a 404.
- **Search engines:** such a page is indexed and in the sitemap from 3 public businesses (setting `landing_min_businesses`; this answers Q-07 for pages). A town page needs 1. Below that the page works, but carries `noindex`.
- **Town page:** links to each service that has a business there, with the count.
- **Guides:** an administrator writes them (`/admin/guides`). Table `event_guides`: title, summary, text, and an optional event type, category and town. A guide is a draft until it is published. The text is plain: an empty line starts a paragraph, `## ` a heading, `- ` a list item. No HTML.
- **Public:** `/guides` and `/guides/{slug}`. A guide ends with real suppliers that match its category, town and event type. The Guides link shows only while a guide is published. No guide comes with the system.

Rejected: a general page editor (more than guides need), and generated texts for each town (thin pages, and nobody checked them).

## WP-5.4 Market report

- `/admin/market`, last 30 or 90 days, for people who may see platform analytics.
- **This period next to the one before.** The earlier figure is left out when recording does not reach back that far. Search records are kept for 90 days, so 90 days of searches have no earlier period.
- **From request to contact:** requests made in the period, then how many were matched, got an offer, had an offer accepted, and shared contact details.
- **Supply next to demand,** for each category and each town: public businesses now, and searches, inquiries and event requests in the period.
- CSV download for people who may export data, recorded in the audit log. Counts only, no customer data.

Rejected: charts of trends. There are too few real visitors for a line to mean anything yet.

## WP-5.5 More Negros towns

- The Locations page shows the gate of MASTER_BLUEPRINT §20.4 with real figures for Kabankalan: 30 public businesses, 6 categories, 100 inquiries in each of the last 3 full months, and a response rate of 50% in each of them. Business counts are not recorded per month, so the page shows today's figure and says so. Costs and moderation capacity are not recorded; the administrator confirms them.
- Closed towns are listed by how often visitors typed their name in the search in the last 90 days.
- Opening a city or municipality asks for a written reason and, for as long as the gate is not met, an extra confirmation. Both are in the audit log. The owner still decides the order (OD-19); no town is opened by this work.
- Public texts name the town while one is open, and say Negros once there are more.
