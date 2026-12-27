# Behance product research

2026-12-27. Purpose: learn which Behance patterns help foreventsPh. Patterns only: never its name, logo, assets, text or code (ADR-0005).

## How far this research reaches

- Every attempt to open a Behance page (www.behance.net and help.behance.net) returned `403`, and no browser was available. We did not work around that.
- The facts below come from **search-engine extracts of Behance's own help articles and blog**. The full pages were not read, so a detail may be missing or newer than the extract. Article numbers open at `https://help.behance.net/hc/en-us/articles/<number>`.
- The visual reference stays the owner's screenshots of 2026-12-20, mapped in `docs/UI_UX_GUIDELINES.md` §9 and §11.1. An earlier feature list is in `docs/audit/behance-feature-audit.md`.
- **Not verified:** the mobile app, notification settings, empty, loading and error states, and how curators choose work. Nothing is claimed about them here.

## What Behance does, and what we do with it

| Area | Behance | foreventsPh | Decision |
|---|---|---|---|
| Home feed | "For You": work of people you follow, plus recommendations learned from views and appreciations, and the fields chosen at sign-up. It can be switched off (204484454, 204484424) | "For you" from the event interests a customer chose. No machine learning, no tracking profile | Keep ours: explainable and private |
| Search | Matches title, tags, creative field and creator name, not descriptions. All words first, then appreciations and freshness (204483864) | Names, services, categories, details, spelling help and local words; order in BR-091 | Keep ours. Appreciations do not move organic order here |
| Filters and sorts | Field, tools, color, location, combined with AND. Sorts: Recommended, Curated, Most Appreciated, Most Viewed, Most Discussed, Most Recent (204483624) | Category, town, event, budget, guests, details, verified | **Added:** event date. An event has a date; a design project does not |
| Publishing | Content, Continue, settings. Cover, title and one field are required; tags optional; Save is a draft, Publish is live at once (204483684, 204483524) | Steps with a check mark, saved at each Next | **Added:** optional automatic publishing of complete first profiles; reminder when a draft is left |
| Services | Starting price, description, timeline, revisions, past work; about 25 services; free to list; Inquire opens the inbox (13758658902939, 13758916669211) | Services and packages with price types, inclusions, exclusions and extras; inquiry then Messenger | **Added:** Copy, so a second package does not start empty |
| Availability | "Edit Availability" shows on the profile and the Hire page (1260804035970, 8832406918811) | Nothing before | **Added:** dates the supplier cannot take, and pausing the profile |
| Payment | Proposals and payment inside Behance (13758895554587) | None | Not copied: out of scope (BR-085) |
| Reports | Report button with a reason; the owner sees a notice and may appeal once per project; no judging of contract disputes (360036949214, 204485034, 57198059764763) | Reports, reasons shown to the supplier, review requests | Already covered |
| Paid plan | Pro does not change search or feed order. One boost credit a month, a week long, after approval (23707936129947, 34565098499867) | Pro never changes organic order; featured weeks are labeled | Same principle; text on the paid row corrected |
| Curation | "Curated" is chosen by the Behance team | "Best of foreventsPh", chosen by admins | Already covered |

## Deliberately not copied

Payments and contracts, public follower and view competition, "Most Discussed", tools and color filters, project team invitations by anyone, and machine-learned recommendations. Each needs data, scale or trust checks that a new local marketplace does not have.
