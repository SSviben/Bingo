# CLAUDE.md

HealthBingo is a health-challenge **bingo** product. Organizers create challenges; participants
complete health-related bingo tasks, log measures (e.g. weigh-ins), track progress, and earn
points/badges on a leaderboard. The product ships as four apps in one monorepo.

## Monorepo Orientation

This repo is an **npm-workspaces + Turborepo** monorepo.

```
healthbingo/
├─ apps/
│  ├─ backend/   @healthbingo/backend — Express + TypeScript + Sequelize REST API
│  ├─ admin/     @healthbingo/admin   — Vite + React 18 + shadcn/ui dashboard
│  ├─ web/       @healthbingo/web     — Astro marketing/landing site
│  └─ mobile/    HealthBingo          — React Native 0.78 (React 19) app
├─ packages/     shared workspace packages (see docs/modules/packages.md):
│  ├─ domain/        @healthbingo/domain — domain types/enums + domain constants (awards, plans, IAP IDs) (built)
│  ├─ tsconfig/      @healthbingo/tsconfig — base/node/react TS presets
│  ├─ eslint-config/ @healthbingo/eslint-config — ./node (legacy) + ./react (flat)
│  └─ utils/         @healthbingo/utils  — framework-agnostic helpers (built)
├─ docs/         canonical project knowledge base (the Document Map below)
├─ turbo.json    task graph (build / dev / lint / check)
└─ package.json  workspace root
```

> **`apps/mobile` is intentionally NOT a workspace member.** React Native needs a flat,
> isolated `node_modules` and pins React 19 (admin uses React 18). It has its own
> `package-lock.json` and is installed/run separately. Root convenience scripts:
> `npm run mobile:install`, `npm run mobile:start`, `npm run mobile:android`,
> `npm run mobile:ios`. Do **not** add `apps/mobile` to the `workspaces` array.
> Store releases are manual-only and also run from the root:
> `npm run mobile:release:{testflight,play-internal,appstore,play-production}` — see
> `docs/deployment.md`.

Run everything else from the root: `npm install` (installs backend/admin/web),
then `npm run dev` / `npm run build` / `npm run lint` / `npm run check` (Turbo-orchestrated).

**Verify a change** with the affected app's typecheck: `npm run check` fans out to all three
workspace apps — backend (`tsc --noEmit`), web (`astro check`), and admin (`tsc -b`); **mobile is
separate** — `cd apps/mobile && npx tsc --noEmit` (a few known baseline errors — see
`docs/known-issues.md`).

## Document Map

All project knowledge lives in the `docs/` folder. Below is the full registry.
Before any work, identify which documents apply to your task and read them first.

| Document | Purpose | When to Read |
|---|---|---|
| `docs/architecture.md` | System design, the four apps, data flow, dependency graph | Always for new features, refactoring, any work touching multiple apps |
| `docs/conventions.md` | Coding standards, naming rules, patterns, file structure per app | Always — every session that touches code |
| `docs/data-model.md` | Sequelize models, fields, relationships, migrations | When any backend data layer is touched |
| `docs/api.md` | REST endpoint contracts, auth rules, route map | When any API is added, changed, or consumed (backend, admin, mobile) |
| `docs/modules/backend.md` | Backend responsibilities, services, jobs, interfaces | When working inside or depending on the backend |
| `docs/modules/admin.md` | Admin dashboard pages, routing, data access | When working inside or depending on the admin app |
| `docs/modules/web.md` | Marketing site pages, content collections | When working inside or depending on the web app |
| `docs/modules/mobile.md` | Mobile screens, navigators, services, native config | When working inside or depending on the mobile app |
| `docs/modules/packages.md` | Shared `packages/*` — what each is, how apps consume them | When changing shared types/configs/utils or adding a package |
| `docs/features/*.md` | Feature-level specs — behavior, edge cases, implementation files | When updating, debugging, or verifying a specific feature |
| `docs/deployment.md` | CI/CD pipeline, env↔branch mapping, host setup (Heroku/Cloudflare/stores), required secrets | When changing CI, deploy config, or shipping any app |
| `docs/firebase-setup.md` | Step-by-step Firebase project setup (stage + prod): client-facing creation/invite guide + developer post-invite checklist | When provisioning Firebase, wiring FCM/RTDB, or setting `FIREBASE_*` config vars |
| `docs/testing.md` | Test strategy, coverage, tooling | Before writing or reviewing tests |
| `docs/known-issues.md` | Active bugs, technical debt, flagged risks | Always — check before starting, update when you find new issues |
| `docs/changelog.md` | What changed, when, and why — one entry per code-touching session | Append at end of every session |
| `docs/decisions/` | Architecture Decision Records (ADRs) | When you need context on a past decision or are making a significant new one |
| `docs/wip/*.md` | In-progress work handed off mid-session (transient — **delete when the task is complete**) | When picking up an incomplete task |

If a document you need does not exist yet, that is your problem to solve before writing code.
Create it with what you know. Mark unknowns explicitly as `[UNKNOWN — needs verification]`.

---

## The Three Workflows

Read the workflow for your task type completely before starting.

---

### WORKFLOW 1 — New Feature Implementation

**Goal:** Ship a new, well-defined capability with zero speculation.

#### Step 1 — Understand the request
Restate the feature in one sentence. If you cannot, ask for clarification.
Do not proceed until the goal is unambiguous.

#### Step 2 — Read documents
Read in this order:
- `docs/architecture.md` — where does this feature live (which app/apps)?
- `docs/conventions.md` — what patterns must you follow?
- `docs/data-model.md` — does this feature need new or changed data?
- `docs/api.md` — does this feature expose or consume an API?
- Relevant `docs/modules/*.md` — which apps are touched or depended on?
- `docs/testing.md` — what test coverage is required?

If reading reveals ambiguity or conflict, stop and surface it before writing any code.

#### Step 3 — Define success criteria
Write down, in plain language, what done looks like. Be specific and verifiable.
Do not proceed until success criteria are written.

#### Step 4 — Plan
Write a short implementation plan: which files will be created, which will be modified, in what order.
Flag any risky areas. Flag any unknowns. Do not hide tradeoffs — name them explicitly.

#### Step 5 — Implement
Write the minimum code that satisfies the success criteria. Nothing speculative.
Follow `docs/conventions.md` exactly.
If you hit something unexpected, stop. Re-read the relevant document. If the document is wrong or missing, fix the document first.
Do not change code outside the scope of this feature.

#### Step 6 — Verify
Loop against your success criteria. Each criterion must be verifiably met before this step is done.
Run tests. If tests fail, fix code — do not weaken the test.

#### Step 7 — Update documents (mandatory)
Apply the **Document Maintenance Rules** (changelog, Document Map, README, …), plus the
feature-specific docs:
- Create `docs/features/<feature-name>.md` — behavior, edge cases, implementation files, at the
  file-level depth required by **Documentation Depth**.
- Update `docs/api.md`, `docs/data-model.md`, and the relevant `docs/modules/*.md` for any API,
  schema, or module-behavior change.

---

### WORKFLOW 2 — Feature Update / Bug Fix

**Goal:** Change existing behavior correctly, with the smallest possible footprint.

**Principles (non-negotiable):**
- Do not assume. Do not hide confusion. Surface tradeoffs.
- Minimum code that solves the problem. Nothing speculative.
- Touch only what you must. Clean up only your own mess.
- Define success criteria. Loop until verified.

#### Step 1 — Understand what exists
Read:
- `docs/features/<feature-name>.md` — what is the current intended behavior?
- `docs/known-issues.md` — is this a known issue? Is there context you need?
- `docs/conventions.md` — patterns to follow.
- Any `docs/modules/*.md` relevant to the area being changed.
- `docs/api.md` or `docs/data-model.md` if those layers are touched.

If the feature doc does not exist, create it from reading the code before changing anything.

#### Step 2 — Define the delta
Write precisely:
- What is the current behavior?
- What should the behavior be after this change?
- What must not change?

If you cannot write all three clearly, do not proceed — ask for clarification.

#### Step 3 — Identify impact surface
List every file that will change. List every other area that depends on those files.
In a monorepo, a backend API change can ripple into both `apps/admin` and `apps/mobile` —
check both consumers. If the impact surface is larger than expected, surface that concern before proceeding.

#### Step 4 — Implement
Change only what is necessary to produce the correct behavior.
Do not refactor unrelated code in this session. Note it for a future refactor session.
Do not add features not in scope.

#### Step 5 — Verify
Loop against your defined delta. Confirm changed behavior works. Confirm unchanged behavior still works.
Run existing tests. Add or update tests to cover the changed behavior.

#### Step 6 — Update documents (mandatory)
Apply the **Document Maintenance Rules** (changelog, Document Map, README, …), plus:
- Update `docs/features/<feature-name>.md` and any `docs/api.md` / `docs/data-model.md` /
  `docs/modules/*.md` you touched.
- If a known issue was resolved, remove or update it in `docs/known-issues.md`.

---

### WORKFLOW 3 — Refactoring

**Goal:** Improve code quality and sync all documents with the current reality of the code. Leave the project more honest than you found it.

**Why docs exist (the purpose that governs every sync):** `docs/` exists so that an AI (or a human)
can understand the **current project and its current status** from the docs alone. Every sync decision
serves that goal.

**The three doc-sync rules — apply them every time you sync code and docs:**
1. **Add what's missing.** If the code implements something that the docs don't describe, write it into
   the right doc (at the file-level depth in **Documentation Depth**). Undocumented code is invisible to
   the next session.
2. **Update what's stale.** If a doc describes old code — behavior, file names, counts, versions, flags
   that no longer match the source — correct it to the current reality. Verify counts/paths against the
   code, don't trust the existing prose.
3. **Remove what doesn't help.** If a doc (or a passage) no longer helps an AI understand the current
   situation — it describes deleted code, duplicates another doc, or is pure noise — cut it. Keep the
   canonical-document deprecation rule (never silently delete a whole canonical doc; deprecate with a
   pointer), but trim stale passages freely.

**What refactoring is:**
- Removing dead code (unused functions, variables, imports, routes)
- Removing duplication (extract shared logic — for cross-app duplication the home is `packages/*`;
  see `docs/modules/packages.md`)
- Improving naming (names should match what things actually do)
- Simplifying logic (remove unnecessary complexity)
- Syncing documents to reality (the most important part)
- Fixing structure (wrong module boundaries, misplaced files)

**What refactoring is not:**
- Adding new behavior
- Changing external contracts without explicit intent
- Speculative cleanup of code you do not understand

#### Step 1 — Full project audit
Read everything. In order:
1. `README.md`
2. `CLAUDE.md`
3. `docs/architecture.md`
4. `docs/conventions.md`
5. `docs/data-model.md`
6. `docs/api.md`
7. All `docs/modules/*.md`
8. All `docs/features/*.md`
9. `docs/known-issues.md`
10. `docs/decisions/`
11. The relevant source code

As you read, build two lists:
- **Document vs. code mismatches** — where docs describe something different from what code does
- **Code quality issues** — dead code, duplication, naming problems, structural issues

#### Step 2 — Prioritize
Fix document-to-code sync issues first. They are the most dangerous because they mislead future sessions.
Then tackle code issues by risk: low-risk, isolated changes first.

#### Step 3 — Fix document sync issues
For each mismatch:
- Determine ground truth: does the code or the document reflect the intended behavior?
- If the code is correct, update the document.
- If the document is correct, the code has a bug — treat it as a feature update (Workflow 2).
- If neither is clearly correct, flag it in `docs/known-issues.md` with full context.

#### Step 4 — Refactor code
Work through your prioritized list. Each change must be independently verifiable — run tests/builds after each logical unit.
Do not batch unrelated changes together.
If a refactor changes any public interface or behavior, treat that part as Workflow 2.

#### Step 5 — Update all documents (mandatory)
Sync `architecture.md`, `modules/*.md`, `features/*.md`, `api.md`, `data-model.md`, `conventions.md`,
`known-issues.md`; append to `changelog.md`; update `README.md` and the `CLAUDE.md` Document Map as needed.

---

## Code Quality Standards

These standards apply to every workflow. The goal is well-structured, high-quality, non-duplicated code.

### File size budgets
- **UI code files** (React/React Native components, Astro pages, view layer): **300 lines maximum** in the general case.
- **Logic code files** (services, controllers, hooks, utils, models, helpers): **200 lines maximum** in the general case.
- **Special case override:** a file may exceed its budget only when the content is irreducible — for example, a single AI prompt that is itself longer than 200 lines belongs in its own dedicated file even though it crosses the limit. Use the special case sparingly; prefer the general budget wherever the code can reasonably be split.
- When a file approaches its budget, split it by responsibility (extract sub-components, hooks, or helpers) rather than padding the limit.

### No duplication
- Before adding code, search for an existing implementation. Reuse it instead of copying.
- Extract shared logic to the right home: within an app keep it local; for cross-app duplication the home is `packages/*` (see `docs/modules/packages.md`).
- Removing duplication is the single most important quality goal — analyze all related code and files before writing, and consolidate.

### Comments
- **Do not write explanatory comments inside code files.** Code-level explanation belongs in the relevant `docs/` file, not inline.
- If a comment is genuinely necessary in a code file, use a **single-line comment only**. Never use multi-line/block comments.

---

## Documentation Depth

`docs/` is the canonical knowledge base, and it must describe the code at the file level. For each source file the relevant `docs/modules/*.md` or `docs/features/*.md` entry must explain:

- **Imports** — what each file pulls in and why (which dependency, which shared package, which sibling module).
- **Variables** — the meaningful module-level and state variables, what they hold, and their lifecycle.
- **Functions** — every exported and significant internal function: its purpose, inputs, outputs, and side effects.
- **Code logic (emphasize this)** — the actual flow and reasoning the code follows. This is where the explanation that would otherwise be inline comments must live. Prioritize describing the logic over listing signatures.

Keep these descriptions in sync with the code on every change — this is the substitute for in-code comments, so it is not optional.

---

## Document Maintenance Rules

These rules apply to every session, every workflow.

- **Never leave docs stale.** If you changed code, you changed docs. No exceptions.
- **`changelog.md` gets an entry every session** that modifies code or documents.
- **`CLAUDE.md` Document Map is the table of contents.** If you create a new doc, add it. If you delete one, remove it.
- **`README.md` reflects the current user-facing state of the project.** Update it when anything user-visible changes.
- **Mark unknowns explicitly.** Use `[UNKNOWN — needs verification]` rather than guessing.
- **Do not delete canonical documents.** Deprecate them with a note at the top and a pointer to the replacement.
- **`docs/wip/*.md` are transient — delete them when done.** A WIP file is a mid-task handoff note, not canonical knowledge. As soon as its task is complete, **delete the WIP file** (its outcomes must already be folded into the canonical docs + `changelog.md`). Never leave a completed or stale WIP file behind; if the `docs/wip/` folder is empty, that is the correct state.

---

## Session Discipline

**At the start of every session:**
1. Read this file completely.
2. Identify your task type (Workflow 1, 2, or 3).
3. Follow the workflow exactly.

**At the end of every session:**
- Documents are updated.
- Tests/builds pass.
- `docs/changelog.md` has a new entry.
- `CLAUDE.md` and `README.md` are current.
- Any `docs/wip/*.md` whose task is now finished is **deleted** (its results folded into the canonical docs).

**If you run out of context before finishing:**
- Write down exactly where you stopped in `docs/known-issues.md` or in a new `docs/wip/<task-name>.md`.
  A WIP file is a **temporary handoff**: whoever completes the task **deletes it** once the work lands
  in the canonical docs.

---

## When You Are Blocked

| Situation | Action |
|---|---|
| A document is missing | Create it with what you know, mark unknowns, proceed. |
| A document contradicts the code | Follow Workflow 3 (document sync) before continuing. |
| A requirement is ambiguous | Stop, write out the ambiguity explicitly, surface it, do not guess. |
| The impact surface is larger than expected | Stop, document what you found, do not proceed without clarity. |

> Confusion that is written down can be resolved. Confusion that is hidden becomes bugs.
