# Shivansh Personal Income Tax Calculator 2026

A personal Indian income tax planning tool for FY 2024-25 / AY 2025-26. Calculates Old vs New regime tax liability in real-time and provides dynamic tax planning tips.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/tax-calculator run dev` — run the frontend (port 25654)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite, Tailwind CSS, Lucide React, shadcn/ui
- API: Express 5
- Storage: Local JSON file (`artifacts/api-server/data/tax_rules.json`)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth)
- `artifacts/api-server/data/tax_rules.json` — **The Brain**: all tax slabs, cess, surcharge, deduction limits
- `artifacts/api-server/src/lib/taxEngine.ts` — Dual regime tax calculation engine
- `artifacts/api-server/src/routes/tax.ts` — Tax rules CRUD + calculation routes
- `artifacts/api-server/src/routes/knowledge.ts` — Knowledge Center file upload route
- `artifacts/tax-calculator/src/pages/dashboard.tsx` — Main 3-column app layout
- `artifacts/tax-calculator/src/components/knowledge-modal.tsx` — Knowledge Center modal
- `artifacts/tax-calculator/src/lib/format.ts` — Indian number formatting utilities

## Architecture decisions

- **Local JSON as the database**: `tax_rules.json` is the single source of truth for all tax rules. Routes read it at request time (no caching) so file edits are immediately reflected.
- **File path resolution**: The API server uses `fileURLToPath(import.meta.url)` + `path.resolve(__dirname, "../data/tax_rules.json")`. Since esbuild outputs to `dist/`, the data folder must be at `artifacts/api-server/data/`.
- **No multipart/form-data in OpenAPI spec**: The file upload uses base64-encoded JSON to avoid Zod codegen issues with `File`/`Blob` types in Node context.
- **Dual regime engine**: `taxEngine.ts` computes old and new regime independently from the same `TaxInput`, applying HRA exemption, home loan deductions, and Chapter VI-A caps entirely from `tax_rules.json` values.
- **300ms debounce**: The frontend debounces `useCalculateTax` mutations on every form state change to avoid flooding the API.

## Product

- Five income heads: Salary (with HRA exemption calc), House Property, Capital Gains, Business/Profession, Other Sources
- Chapter VI-A deductions: 80C, 80D, 80CCD(1B), 80G, 80E, 80TTA/80TTB
- Real-time Old vs New regime comparison table with highlighted winner
- Dynamic tax planning sidebar with contextual tips
- Knowledge Center: upload PDF/TXT documents, simulate parsing, approve & merge rule updates

## User preferences

_Populate as you build._

## Gotchas

- The `tax_rules.json` path depends on the esbuild output location. If the server package structure changes, update the `path.resolve` in `tax.ts`.
- Always re-run `pnpm --filter @workspace/api-spec run codegen` after any OpenAPI spec change before touching frontend or backend code.
- `react-dropzone` must remain in `artifacts/tax-calculator/package.json` devDependencies.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
