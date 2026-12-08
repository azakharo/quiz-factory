# AGENTS.md — Quiz Factory

Compact, repo-specific guidance for OpenCode sessions. For stack,
repo structure, the full command/script tables, and first-time setup
flow, see [`README.md`](./README.md). For product/architecture detail,
see the specs already loaded via `opencode.jsonc`
(`doc/spec/PRD.md`, `doc/spec/ADR.md`, `doc/implementation-plan.md`).
This file covers only what an agent would otherwise guess wrong.

## Current implementation state

Этап 0 and Этап 1 of `doc/implementation-plan.md` are complete; Этап 2+
is not started. Consequences an agent must expect:

- `apps/api/src/server.ts` is a stub (`export {}`). `npm run dev` and
  `npm run build` in `apps/api` and `apps/web` are placeholder `echo`
  scripts — do not assume they start real servers (README flags this
  too, but it's easy to miss).
- DB schema (`apps/api/src/db/schema.ts`), the first migration
  (`apps/api/drizzle/0000_*.sql`), `client.ts`, `migrate.ts`, and
  `seed.ts` are real and working. Fastify routes, BullMQ workers, LLM
  client, and frontend code do not exist yet.
- There is **no test runner configured** and no tests. Don't assume
  `npm test` exists.

## Repo shape — non-obvious bits

- `packages/shared` — `@quiz-factory/shared` has **no build step**:
  `main` points at `./src/index.ts`. Consumed as raw TS source by both
  apps — do not add a compile/build script, just edit `src/index.ts`.
- `apps/api` `tsconfig` uses `module: NodeNext` /
  `moduleResolution: NodeNext`; `apps/web` inherits bundler-style
  resolution (`moduleResolution: Bundler`) from `tsconfig.base.json`.
  This asymmetry is intentional.
- Root scripts fan out with `--workspaces --if-present`; a workspace
  lacking a given script is skipped silently.
- DB commands exist **only in `apps/api/package.json`** — must run from
  `apps/api`, not the repo root. (README documents the commands; the
  "run from `apps/api`" requirement is the gotcha.)

## Drizzle / DB gotchas

- Migrations in `apps/api/drizzle/` (including `meta/_journal.json` and
  `*_snapshot.json`) are **versioned in git**. `.gitignore` explicitly
  keeps them. Do not gitignore the `drizzle/` directory.
- `drizzle/` and `opencode.jsonc` are in `.prettierignore` — don't
  format them.
- `drizzle.config.ts` and `src/db/client.ts` load env with
  `import 'dotenv/config'` at the top. Env is **not** auto-loaded by
  Node; that import is what loads `.env`. Keep it first.
- `postgres()` client uses `prepare: false` and `drizzle-kit` config
  sets `breakpoints: true` — both required for transactional DDL during
  migrations. Don't "simplify" them away.
- Default `DATABASE_URL` fallback is
  `postgresql://quiz:quiz@localhost:5432/quiz_factory` (matches the
  docker-compose dev container). Real `.env` is gitignored; copy from
  `.env.example` and fill `OPENROUTER_API_KEY`.
- API imports `./schema.js` (note the `.js` extension) because of
  `NodeNext` + `verbatimModuleSyntax`. Keep the `.js` suffix on
  relative TS imports inside `apps/api`.

## TypeScript conventions

`tsconfig.base.json` is strict and enables:
`noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`,
`verbatimModuleSyntax`, `isolatedModules`. Practical effects:

- Use `import type` for type-only imports (enforced).
- Array/record indexing returns `T | undefined` — narrow it.
- `noUnusedLocals`/`noUnusedParameters` are errors; prefix intentionally
  unused params with `_` (eslint allows `^_`).
- `any` is disallowed by project convention (see
  `typescript_rules.md`). Use `unknown` + narrowing or proper types.

`typecheck` (`npm run typecheck`) is the source of truth for type
errors; `tsc` in each workspace is independent (no project references
between packages).

## Formatting / linting

Prettier: single quotes, semicolons, `trailingComma: "all"`,
`printWidth: 100`, `tabWidth: 2`, `endOfLine: "lf"`. ESLint uses flat
config (`eslint.config.mjs`), extends `typescript-eslint` recommended
+ `eslint-config-prettier`. Unused vars are `warn`, not `error`.
`.editorconfig` enforces LF + 2-space; `[*.md]` keeps trailing
whitespace (don't strip it from markdown).

## Source-of-truth docs (already in opencode instructions)

- `doc/spec/PRD.md` — product requirements, acceptance criteria.
- `doc/spec/ADR.md` — architecture decisions: data sources, Trend Score
  formula, BullMQ pipeline, Data Lineage / `is_verified` protection,
  dual adaptation loop, DB entity overview.
- `doc/implementation-plan.md` — 13-stage plan, module/feature maps,
  risk mitigations. Track progress against the stage checklist here.

Do not duplicate their content into `AGENTS.md`.

## Notes

- No CodeGraph index in this repo. Use Read/Grep/Glob for code
  navigation.
- `opencode.jsonc` disables the `explore` and `general` agents — don't
  rely on them.
- Date/time work in frontend uses `date-fns`; UI works with native
  `Date`, conversion to/from string happens only at the API boundary
  (see `react_rules.md`).
- React components: named exports, `React.FC<Props>`, PascalCase
  filenames (see `react_rules.md`).
- npm dependencies are installed with fixed versions
  (`npm i -S -E <pkg>`); existing `package.json` entries follow this.
