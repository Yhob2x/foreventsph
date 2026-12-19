# foreventsPh frontend

React single-page application for **foreventsPh**, an event supplier discovery and lead-generation marketplace (Kabankalan City first, then Negros-wide). It talks to the separate `foreventsph-api` Laravel REST API.

## Stack
React 19 · TypeScript (strict) · Vite 8 · Tailwind CSS 4 · shadcn/ui (Radix) · React Router · TanStack Query · Axios · React Hook Form · Zod · Lucide · Vitest + Testing Library · oxlint

## Setup (local)
```bash
cp .env.example .env.local   # VITE_API_BASE_URL=http://localhost:8000/api/v1
npm install
npm run dev                  # http://localhost:5173 (the API must run on :8000)
```
Environment variables prefixed `VITE_` are **public** (bundled into the browser). Never put secrets in them.

## Commands
| Task | Command |
|---|---|
| Dev server | `npm run dev` |
| Tests | `npm test` (watch: `npm run test:watch`) |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Production build | `npm run build` → `dist/` |
| Add a shadcn component | `npx shadcn@latest add <name>` |

## Structure
```
src/
├── app/          router, query client
├── pages/        route-level components
├── features/     domain modules (api.ts, components, hooks, schemas)
├── components/   ui/ (shadcn), layout/, brand/
├── lib/          env, API client, utilities
└── test/         test setup and helpers
```
Design rules: `../docs/UI_UX_GUIDELINES.md`.

## Branches
`main` · `feature/*` · `fix/*` · `hotfix/*`. Pull requests need lint, typecheck, tests and build passing.
