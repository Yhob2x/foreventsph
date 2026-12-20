# foreventsPh frontend — agent instructions

This is the **React + TypeScript + Vite SPA** of foreventsPh (event supplier discovery and lead-generation marketplace for Kabankalan City, then Negros-wide). The Laravel API is a separate app in `../foreventsph-api` (same repository, ADR-0003); never import across the two folders.

**Before planning or editing, read** (`../docs/` when inside the `foreventsph` workspace): `UI_UX_GUIDELINES.md` (governs every visual and UX decision), `API_DOCUMENTATION.md`, plus `../MASTER_BLUEPRINT.md` (workspace root), and `../CLAUDE.md` for workflow and approval rules.

## Rules for this repository
- Use design tokens only (`src/index.css`): Behance-style look (ADR-0005): white canvas, charcoal text, blue `#0057FF` accent (`bg-brand`/`bg-primary`, `text-brand-strong` for text), Source Sans 3, pill buttons. Copy Behance patterns, never its name, logo, assets or text. No hard-coded hex values or heavy shadows.
- Exact brand spelling **foreventsPh** in all UI text, titles and metadata.
- All HTTP goes through `@/lib/api` (credentials + XSRF, normalized `ApiError`). Parse responses with Zod. Server state with TanStack Query, forms with React Hook Form + Zod, filters in URL params.
- Never put secrets in `VITE_*` variables. Never rely on the UI for authorization.
- Mobile-first (360px+), WCAG 2.2 AA, 44px touch targets, visible focus, honest copy (no "Book now" or booking claims).
- shadcn/ui components go in `src/components/ui` (`npx shadcn@latest add <name>`). Icons come from Dafyn (`import { SearchIcon } from 'dafyn'`), not Lucide: swap any `lucide-react` import a shadcn component brings in.
- Every change: `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` must pass. Report exact results.
