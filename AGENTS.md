# AGENTS.md — Quiz Factory

Compact, repo-specific guidance for OpenCode sessions. For stack,
repo structure, the full command/script tables, and first-time setup
flow, see [`README.md`](./README.md). For product/architecture detail,
see the specs already loaded via `opencode.jsonc`
(`doc/spec/PRD.md`, `doc/spec/ADR.md`, `doc/implementation-plan.md`).
This file covers only what an agent would otherwise guess wrong.

## Implementation state — do not hardcode it here

Do **not** maintain a "what's done so far" section in this file — it
goes stale almost immediately and misleads more than it helps. Check
the live state instead:

- `doc/implementation-plan.md` — 13-stage plan with per-stage
  checkboxes; the source of truth for what is/isn't implemented.
- README "Этапы реализации" line — quick "current stage" pointer.
- `git log` / the actual files under `apps/api/src` and `apps/web/src`.

Do not assume a layer exists just because the plan lists it; read the
directory. Notable scaffolding vs. real-code mismatches to expect:

- `apps/api` modules are filled in stage by stage — open the file, not
  the plan. Some (`topics`, `quizzes`) already serve real routes; others
  are still `TODO(Этап N)` stubs. A registered prefix alone does **not**
  mean working endpoints.
- `apps/web` `dev`/`build` scripts are placeholder `echo` until
  Этап 9 (the web dev/build server is not wired up yet). `apps/api`
  `dev`/`build`/`start` **are** real (Fastify via `tsx watch` /
  `tsc` / `node dist/server.js`).
- `packages/shared` is an empty `export {}` shell — types get added
  as endpoints land. `apps/api` uses Vitest (`src/**/*.test.ts`) —
  run `npm test` from `apps/api`.

## Repo shape — non-obvious bits

- `packages/shared` — `@quiz-factory/shared` has **no build step**:
  `main` points at `./src/index.ts`. Consumed as raw TS source by both
  apps — do not add a compile/build script, just edit `src/index.ts`.
- `apps/api` `tsconfig` uses `module: NodeNext` /
  `moduleResolution: NodeNext`; `apps/web` inherits bundler-style
  resolution (`moduleResolution: Bundler`) from `tsconfig.base.json`.
  This asymmetry is intentional.
- Most root scripts (`build`, `typecheck`, `test`) fan out with
  `--workspaces --if-present`; a workspace lacking a given script is
  skipped silently. `npm run dev` is the exception: it runs both dev
  servers in parallel via root-level `concurrently`, because
  `--workspaces` executes sequentially and the first long-running
  server would block the second.
- DB commands exist **only in `apps/api/package.json`** — must run from
  `apps/api`, not the repo root. (README documents the commands; the
  "run from `apps/api`" requirement is the gotcha.)
- Config layer `apps/api/src/config/env.ts` is the typed env accessor
  — use `env.*` in backend code instead of reading `process.env`
  directly. Defaults match `docker-compose.dev.yml` and `.env.example`.
  LLM provider is selected by `LLM_PROVIDER` (`openrouter` | `routerai`);
  `getLlmProviderConfig()` resolves key/model/base URL for the active one.
  `config/load-env.ts` also enables the OS CA store (`config/system-ca.ts`,
  Node >= 22.15) so Node trusts TLS-inspecting VPN/AV proxies.

## Drizzle / DB gotchas

- Migrations in `apps/api/drizzle/` (including `meta/_journal.json` and
  `*_snapshot.json`) are **versioned in git**. `.gitignore` explicitly
  keeps them. Do not gitignore the `drizzle/` directory.
- `drizzle/` and `opencode.jsonc` are in `.prettierignore` — don't
  format them.
- There is a **single `.env` at the repo root**. It is loaded by
  `src/config/load-env.ts`, which resolves the path from the module
  location (not cwd) — so starting the API from `apps/api` still finds
  it. Import `config/load-env.js` first in any new server-side
  entrypoint; do **not** use `import 'dotenv/config'` (it resolves
  relative to cwd and misses the root file). `drizzle.config.ts` does
  the same absolute-path resolution in `load-env.ts`; `drizzle.config.ts`
  reuses `env.databaseUrl` from `src/config/env.ts`.
- `postgres()` client uses `prepare: false` and `drizzle-kit` config
  sets `breakpoints: true` — both required for transactional DDL during
  migrations. Don't "simplify" them away.
- Default `DATABASE_URL` fallback is
  `postgresql://quiz:quiz@localhost:5432/quiz_factory` (matches the
  docker-compose dev container). Real `.env` is gitignored; copy from
  `.env.example` and fill `OPENROUTER_API_KEY`.
- API imports relative TS modules with a `.js` extension
  (e.g. `./schema.js`) because of `NodeNext` +
  `verbatimModuleSyntax`. Keep the `.js` suffix on relative TS imports
  inside `apps/api`.

## Fastify / API conventions

- `buildApp()` (in `server.ts`) returns a configured-but-not-listening
  Fastify instance — import it in tests/integration code rather than
  calling `bootstrap()`, which actually listens and owns
  graceful-shutdown.
- `bootstrap()`'s "is main entry" check uses `pathToFileURL`
  comparison (not `import.meta.url === __filename`) for Windows/tsx
  compatibility — don't "fix" it to a naive string compare.
- TypeBox (`@sinclair/typebox`) is the JSON-Schema provider via
  `@fastify/type-provider-typebox`. Define request/response schemas with
  `Type.Object(...)` in routes; types are inferred and validation is
  automatic. Don't hand-roll `ajv` schemas.
- Error responses use a single shape
  `{ error: { code, message, details? } }` from `plugins/error-handler.ts`.
  Reuse the error-handler; don't write per-route `try/catch` senders.
- Redis client (`ioredis`) sets `maxRetriesPerRequest: null` — required
  for BullMQ. Don't change it.

## TypeScript conventions

`tsconfig.base.json` is strict and enables:
`noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`,
`verbatimModuleSyntax`, `isolatedModules`. Practical effects:

- Use `import type` for type-only imports (enforced; also enforced by
  ESLint `consistent-type-imports: warn`).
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
plus `eslint-config-prettier`. Unused vars are `warn`, not `error`.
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
