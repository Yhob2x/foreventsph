# Claude Code — foreventsPh

You are working in the **foreventsPh** project. The definitive product and development specification is [`MASTER_BLUEPRINT.mb`](./MASTER_BLUEPRINT.mb). **Read it completely before planning, coding, or running migrations.** It is UTF-8 Markdown text with a custom `.mb` extension.

## Non-negotiable project decisions

- Launch in Kabankalan City and expand across Negros Occidental only after validation.
- Owner amendments in `foreventsph/docs/adr/ADR-0001-owner-scope-amendments.md` override the blueprint where they conflict.
- Next.js/React/TypeScript on Vercel with Supabase (PostgreSQL + RLS, Auth for suppliers/admins, Storage); mobile-first PWA.
- No customer accounts: customers browse and inquire without login. "Inquire" opens a short form that opens Facebook Messenger with the message prefilled (clipboard fallback); never claim a message was sent.
- Supplier verification is proof of legitimate supplier activity only. Do not collect PhilSys or government ID data.
- No reviews or ratings, marketplace booking, payment collection, or on-platform customer-supplier chat.
- Portfolio renditions are served from Supabase Storage; Google Drive is at most a gated import source, never a public hotlink.
- Maintain independent Most Visited, Most Inquired and Trending signals; paid promotion must be labeled and must not change organic rankings.

## Approved UI/UX direction

- Follow the portfolio-first, Behance-inspired design specification in section 18 of `MASTER_BLUEPRINT.mb`. Use white `#FFFFFF` as the dominant background and Bright Olive `#829B27` as a restrained accent, with charcoal `#20231D` text.
- Prioritize portfolio photography, generous whitespace, minimal visual noise, responsive discovery, accessible interactions and mobile PWA usability. Do not copy Behance directly or create generic gradient-heavy SaaS layouts.
- The final font families and logo artwork remain subject to approval.

## SEO specialist and brand governance

- Include a **Technical SEO Specialist** in architecture reviews, public page design, implementation plans, QA and launch sign-off. Follow section 24 of `MASTER_BLUEPRINT.mb`.
- The exact public brand name is **foreventsPh** (lowercase `forevents`, uppercase `P`, lowercase `h`) across visible UI, metadata, social sharing, structured data and PWA manifest. Lowercase technical identifiers are permitted where required.
- Build indexable, server-rendered public supplier/category/location pages only when real approved content exists. Exclude private routes, drafts, unpublished suppliers and thin pages from indexing.
- Validate unique metadata, canonical URLs, sitemap, robots, social cards, structured data, performance and publish/unpublish SEO behavior. Never fabricate ratings, reviews or supplier claims.
- Do not invent a production domain, enable external analytics or deploy without approval.

## Development workflow

1. Inspect actual repository state, current work-package approval, relevant migrations and tests. Do not assume the blueprint describes implemented functionality.
2. Start with a **read-only implementation plan**. Report concrete files, changes, schema impacts, privacy/security risks, tests, acceptance criteria and rollback.
3. Only modify code within an explicitly approved work package. Preserve existing data, behavior, and owner decisions.
4. Request separate explicit owner approval before deploy, destructive DB changes, real ID/document collection, credential changes or paid/external service integration.
5. Run tests and report exact commands/results. Do not claim unrun checks passed.
6. Document decisions in `/docs/adr/` and completed work with verifiable evidence. When handing off to Codex or OpenCode, note work-package status and inspect `git status` to avoid overwrites.

## First task

Read `MASTER_BLUEPRINT.mb`, inspect project structure and existing tests, then propose the earliest approved uncompleted work package. **Do not edit files unless the owner has approved implementation.**
