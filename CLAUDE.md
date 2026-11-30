# CLAUDE.md

HealthBingo is a health-challenge **bingo** product. Organizers create challenges; participants
complete health-related bingo tasks, log measures (e.g. weigh-ins), track progress, and earn
points/badges on a leaderboard. The product ships as four apps in one monorepo.

## Monorepo Orientation

```
healthbingo/
├─ apps/
│  ├─ backend/   @healthbingo/backend — Express + TypeScript + Sequelize REST API
│  ├─ admin/     @healthbingo/admin   — Vite + React 18 + shadcn/ui dashboard
│  ├─ web/       @healthbingo/web     — Astro marketing/landing site
│  └─ mobile/    HealthBingo          — React Native 0.78 (React 19) app
├─ packages/     shared workspace packages (see docs/modules/packages.md):
│  ├─ domain/        @healthbingo/domain — domain types/enums + constants (awards, plans, IAP IDs) (built)
│  ├─ tsconfig/      @healthbingo/tsconfig — base/node/react TS presets
│  ├─ eslint-config/ @healthbingo/eslint-config — ./node (legacy) + ./react (flat)
│  └─ utils/         @healthbingo/utils  — framework-agnostic helpers (built)
├─ docs/         canonical project knowledge base (the Document Map below)
├─ turbo.json    task graph (build / dev / lint / check)
└─ package.json  workspace root
```

> **`apps/mobile` is intentionally NOT a workspace member.** React Native needs a flat, isolated
> `node_modules` and pins React 19 (admin uses React 18). It has its own `package-lock.json`, installed
> and run separately via `npm run mobile:{install,start,android,ios}`. Do **not** add it to the
> `workspaces` array. Store releases are manual-only, also from the root:
> `npm run mobile:release:{testflight,play-internal,appstore,play-production}` — see `docs/deployment.md`.

An **npm-workspaces + Turborepo** repo — everything else runs from the root: `npm install`
(backend/admin/web), then `npm run dev` / `build` / `lint` / `check` (Turbo-orchestrated). **Verify a
change** with the affected app's typecheck: `npm run check` fans out to backend (`tsc --noEmit`), web
(`astro check`), admin (`tsc -b`). **Mobile is separate:** `cd apps/mobile && npx tsc --noEmit` — it
is **clean, and CI enforces it**; any error you see there is yours.

## Document Map

All project knowledge lives in `docs/`. Identify which documents apply and read them before working.

| Document | Purpose | Read when |
|---|---|---|
| `conventions.md` | Coding standards, naming, patterns, per-app file structure | **Always** — every session touching code |
| `known-issues.md` | **Open** bugs, tech debt, flagged risks | **Always** — check before starting |
| `architecture.md` | System design, the four apps, data flow, dependency graph | Features, refactors, anything spanning apps |
| `data-model.md` | Sequelize models, fields, relationships, migrations | Any backend data-layer change |
| `api.md` | REST endpoint contracts, auth rules, route map | Any API added, changed, or consumed |
| `modules/{backend,admin,web,mobile}.md` | Per-app responsibilities, services, pages, screens, native config | Working in or depending on that app |
| `modules/packages.md` | Shared `packages/*` and how apps consume them | Changing shared types/configs/utils |
| `features/*.md` | Feature specs — behavior, edge cases, implementation files | Updating, debugging, verifying a feature |
| `deployment.md` | CI/CD, env↔branch mapping, host setup, secrets, Fastlane rules | Changing CI/deploy config, or shipping |
| `firebase-setup.md` | Firebase provisioning (stage + prod), client guide + dev checklist | Provisioning Firebase, FCM/RTDB, `FIREBASE_*` |
| `testing.md` | Test strategy, coverage, tooling | Before writing or reviewing tests |
| `changelog.md` | What changed and why | Append at the end of every session |
| `decisions/` | Architecture Decision Records | Need past-decision context, or making a big one |
| `wip/*.md` | Mid-session handoff notes (transient — **delete when done**) | Picking up an incomplete task |

A document you need but that doesn't exist is your problem to solve **before** writing code. Create it
with what you know; mark gaps as `[UNKNOWN — needs verification]`.

## The Core Loop

Every task follows these steps. Identify the task type first — **new feature**, **update/bug fix**, or
**refactor** — then apply its delta below. **Non-negotiable throughout:** do not assume, do not hide
confusion, surface tradeoffs explicitly, write the minimum code that solves the problem (nothing
speculative), and touch only what you must.

1. **Understand.** Restate the task in one sentence. If you cannot, ask. Do not proceed while the goal
   is ambiguous.
2. **Read the docs** that apply. If reading reveals ambiguity or a doc↔code conflict, stop and surface
   it before writing code.
3. **Define success criteria** — specific and verifiable, in plain language. Do not proceed without them.
4. **Plan.** Which files get created, which modified, in what order. Name risks, unknowns, and tradeoffs.
5. **Implement.** Follow `conventions.md` exactly. If something unexpected appears, stop and re-read the
   relevant doc; if the doc is wrong or missing, **fix the doc first**. Do not change code outside
   scope — note unrelated cleanups for a future session.
6. **Verify.** Loop against the success criteria until each is verifiably met: confirm what should have
   changed did, and what should not change still works. Run tests and builds. If a test fails, fix the
   code — **never weaken the test**.
7. **Update documents.** Mandatory — see **Document Maintenance Rules** and **Document Compression**.

## Task-Type Deltas

**New feature.** Read in order: `architecture.md` (which app/apps?) → `conventions.md` →
`data-model.md` (new/changed data?) → `api.md` (exposes or consumes an API?) → relevant
`modules/*.md` → `testing.md`. Create `docs/features/<feature-name>.md` at the depth required by
**Documentation Depth**, and update `api.md` / `data-model.md` / `modules/*.md` for any contract or
schema change.

**Update / bug fix.** Read `features/<feature-name>.md` first — what is the *intended* behavior? — then
`known-issues.md`, `conventions.md`, the relevant `modules/*.md`, and `api.md` / `data-model.md` if
those layers are touched. **If the feature doc doesn't exist, write it from the code before changing
anything.** Then **define the delta** — the current behavior, what it should become, and **what must not
change**; if you cannot write all three clearly, ask first. And **identify the impact surface**: every
file that changes plus everything depending on them. A backend API change ripples into **both**
`apps/admin` and `apps/mobile` — check both consumers. Update the feature doc, and **delete** any
`known-issues.md` entry this resolves (see **Document Compression**).

**Refactor.** Improve code quality and sync docs with the code's current reality; leave the project more
honest than you found it. **Is:** removing dead code · removing duplication (cross-app duplication
belongs in `packages/*`) · naming that matches what things do · simplifying logic · fixing module
boundaries · **syncing docs to reality (the most important part)**. **Is not:** adding behavior ·
changing external contracts without explicit intent · cleanup of code you do not understand.
1. **Audit.** Read `README.md`, this file, `architecture.md`, `conventions.md`, `data-model.md`,
   `api.md`, all `modules/*.md`, all `features/*.md`, `known-issues.md`, `decisions/`, and the relevant
   source, building two lists: **doc↔code mismatches** and **code quality issues**.
2. **Prioritize** doc↔code sync first — stale docs mislead every future session — then code by risk,
   lowest first.
3. **Resolve each mismatch** by ground truth: code correct → update the doc; doc correct → the code has
   a bug, treat that part as an update/bug fix; neither clearly correct → flag it in `known-issues.md`
   with full context. While syncing, **add what's missing** (undocumented code is invisible to the next
   session), **update what's stale** (verify counts, paths, versions, and flags against the source —
   never trust existing prose), and **remove what doesn't help** (passages describing deleted code,
   duplicating another doc, or adding noise).
4. **Refactor** in independently verifiable units — run tests/builds after each, and do not batch
   unrelated changes. If a change alters a public interface or behavior, treat that part as an update.

## Code Quality Standards

**File size budgets.** UI files (React/React Native components, Astro pages, view layer): **300 lines
max**. Logic files (services, controllers, hooks, utils, models, helpers): **200 lines max**. Split by
responsibility as a file approaches its budget rather than padding the limit. Override sparingly, only
for irreducible content — e.g. a single AI prompt longer than 200 lines belongs in its own file.

**No duplication.** Search for an existing implementation before adding code; reuse instead of copying.
Keep shared logic local when only one app needs it; cross-app duplication belongs in `packages/*`.
This is the single most important quality goal — analyze all related files before writing.

**Comments.** Do **not** write explanatory comments in code files — that explanation belongs in
`docs/`. If one is genuinely necessary, use a **single-line** comment. Never block comments.

## Documentation Depth

`docs/` must describe the code at the file level. For each source file, the relevant `modules/*.md` or
`features/*.md` entry explains: **imports** (what it pulls in and why — which dependency, shared
package, or sibling module) · **variables** (meaningful module-level and state variables: what they
hold, their lifecycle) · **functions** (every exported and significant internal one: purpose, inputs,
outputs, side effects) · and **code logic — emphasize this** (the actual flow and reasoning; this is
where the explanation that would otherwise be an inline comment must live, so prioritize logic over
listing signatures). This is the substitute for in-code comments, so keeping it in sync on every change
is not optional.

## Document Maintenance Rules

- **Never leave docs stale.** If you changed code, you changed docs. No exceptions.
- **`changelog.md` gets an entry every session** that modifies code or documents — unless the canonical
  docs and the commit message already carry everything durable, in which case skip it rather than pad.
- **The Document Map is the table of contents.** Create a doc → add it. Delete one → remove it.
- **`README.md` reflects the current user-facing state.** Update it when anything user-visible changes.
- **Mark unknowns** as `[UNKNOWN — needs verification]` rather than guessing.
- **Docs describe only what exists.** When code is removed or replaced, delete its document and every
  passage about it — no deprecation notes, no "was removed" or "used to" text. First move any fact that
  is still true (data left in the database, a rule, a footgun) into the doc that owns the current code.
- **`docs/wip/*.md` are transient** — a mid-task handoff, not knowledge. Delete one as soon as its task
  completes and its outcomes are folded into the canonical docs + changelog. An empty `docs/wip/` is
  the correct state.

## Document Compression

`docs/` exists so a session can understand the **current project and its status** from the docs alone.
Volume that doesn't serve that is a tax on every future session. Docs split into two classes with
opposite rules.

**Reference docs** — `architecture`, `conventions`, `api`, `data-model`, `modules/*`, `features/*`,
`deployment`, `firebase-setup`, `testing`, `decisions/*` — **scale with the code** and have no line cap.
Never shrink them to save space; the only valid cuts are duplication and description of code that no
longer exists. Their required depth is **Documentation Depth** above.

**History docs** grow monotonically while their value decays, so they are **capped**:

| File | Cap | Rule |
|---|---|---|
| `known-issues.md` | 200 lines | **Open items only.** Delete an entry when resolved — never archive it here. Keep item numbers stable so older references resolve; suffix splits (`12a`, `12b`) instead of renumbering. |
| `changelog.md` | 500 lines | Entries are **3–8 lines**. Retention is by **usefulness, not age**: an entry stays only while it would still change what a session does — it records a *rejected* alternative, links causes across issues, or covers uncommitted work. Once its durable content lives in a canonical doc, delete it; `git log` holds the narrative. |
| `CLAUDE.md` | 250 lines | Loaded every session unconditionally — the only unavoidable doc cost in the repo. |

**One fact, one home.** Never write the same investigation into two documents — this is the biggest
single cause of doc bloat. The changelog records *that* something changed and why it mattered; the
canonical doc records *what is now true*. If you are about to paste the same table or paragraph into
both, the canonical doc wins and the changelog gets a one-line pointer.

**Promote before deleting.** Before cutting a resolved issue or an old entry, ask what in it is still
**durable** — a rule, a footgun, an operational fact, a non-obvious mechanism — and move that into the
canonical doc that owns it (`deployment.md`, `api.md`, `conventions.md`, …) **first**, then delete the
narrative. A lesson must never be lost because it lived in a resolved entry.

**Running a pass** is a refactor task, triggered when a history file exceeds its cap or more than ~1/3 of
`known-issues.md` is resolved entries. Afterwards verify cross-references —
`grep -rn "known-issues" docs/` — every `#n` must still point at an item that exists.

## Session Discipline

**Start:** read this file completely · identify the task type · follow the Core Loop.
**End:** docs updated · tests/builds pass · `changelog.md` has a new entry · `CLAUDE.md` and
`README.md` current · any finished `docs/wip/*.md` deleted.
**Out of context mid-task:** record exactly where you stopped in `known-issues.md` or a new
`docs/wip/<task-name>.md`. Whoever finishes the task **deletes** that file once the work lands in the
canonical docs.
**Blocked** — missing doc, ambiguous requirement, oversized impact surface, doc contradicting code — all
resolve the same way: stop, write down exactly what you found, surface it, do not guess past it.

> Confusion that is written down can be resolved. Confusion that is hidden becomes bugs.
