# Fabricate Agent Guidelines

## Project

System-agnostic FoundryVTT crafting module supporting Foundry VTT V13 as a minimum and verified on V14 (see `module.json`); the smoke harness and the View Lab both run V14.365.
Primary stack: JavaScript ES modules, Svelte 5, Vite, `node:test`, happy-dom, Playwright, and Jekyll docs.

## Planning & Workflow

- Use the orchestrator flow first for any non-trivial task.
- Use OpenSpec as the planning system of record for non-trivial work.
- Capture the change delta in the work's GitHub issue (a managed `openspec-delta` block — proposal, design, tasks, spec deltas, roster, acceptance) before implementation starts; do not version planning files under `openspec/changes/` (that directory is gone).
See `openspec/README.md` for the block format and rules.
- Treat `openspec/specs/*/spec.md` as the canonical specification source of truth.
- The remaining planning rules and the OpenSpec workflow are in [Planning & Workflow](.agents/skills/fabricate-orchestrator/references/agentic-workflow.md#planning--workflow).

## Default Agentic Workflow

Non-trivial work runs as a `plan → plan-review → implement → review → docs` state machine, with iteration until each gate accepts.
Stages auto-spawn role-specific subagents based on the change signals below — agents do not need to be requested by name.
Subagents not matched by the routing table only run when explicitly requested.
A routing token names a role *family*.
An untiered family is its own binding in **both** providers: `.codex/agents/*.toml` for Codex and `.claude/agents/*.md` for Claude, spawned by the `subagent_type` in [Agent Roles & Bindings](#agent-roles--bindings).
A model-tiered family picks a model tier per spawn ([Model tier routing](#model-tier-routing)), then exactly one binding per active provider through the [Family table](#family-to-model-tiers).

**Workflow driver.** The top-level loop — Codex's depth-0 prompt agent or Claude's main loop — is the *workflow driver*.
It enacts the orchestrator role: it owns routing and the iteration loops and performs **all** agent spawning.
The spawnable `fabricate_orchestrator` agent is a planning helper the driver may delegate to for resolving the roster and drafting the OpenSpec delta in the issue; it returns its plan to the driver.
Spawned role agents execute their scoped role and do not nest — no role agent spawns another.

**Terms.** These names are used the same way in every harness document.

- **Lane** — one spawned role's own worktree for one stage and revision: on its own branch when the role edits, or a review snapshot when it is read-only.
- **Coordinator checkout** — the driver's worktree for the task (never the maintainer's primary clone, unless the maintainer explicitly instructs it); it holds the **integration branch** that accepted lane commits land on, and it is not a lane.
- **Review snapshot** — a fresh detached worktree pinned to the exact commit under review.
- **Assignment brief** — the driver's written instructions for one lane, with the fields in [Assignment brief](.agents/skills/fabricate-orchestrator/references/worktree-lifecycle.md#assignment-brief).
- **Always row** — the "Any non-trivial task" routing row; it applies to every non-trivial change.
- **Keyed path set** — the paths a spawn's model tier is scored on; which paths depends on the stage, per [Model tier routing](.agents/skills/fabricate-orchestrator/references/agentic-workflow.md#model-tier-routing).
- **Lane surface** — the risk class `new-module | new-export | public-api | persisted-shape | none` that ladder rules 2, 4 and 5 read; each `### Tasks` entry declares it, and after implementation it is derived per the keyed-input table in Model tier routing.
- **Disposition-only round** — a re-spawn of a reviewer that only rules on how its own earlier findings were handled, never a second full reading.
- **Exact head** — the PR branch's current remote commit; check results count only for the commit they ran on.
- **Authoritative gates** — the required local gates, run on the fully integrated coordinator checkout.
- **Authoritative check attempt** — the one full attempt of every required GitHub and external check for the exact head, which decides delivery.

Three loops run until acceptance, each capped at 3 revisions before escalating to the user.
**Each loop runs ONE full round by default.**
The verdict vocabulary is `APPROVED / NEEDS_CHANGES / BLOCKED` (and `DOCS APPROVED / DOCS NEEDS_CHANGES` in the docs loop).
The driver's procedure — proportionality, isolated worktrees, worked routing examples, the three loops, the final handoff, stop conditions and confirming work — is in [Default Agentic Workflow](.agents/skills/fabricate-orchestrator/references/agentic-workflow.md#default-agentic-workflow).

### Auto-spawn routing

Resolve the roster with this procedure — it is mechanical, not a judgment call:

1. Compute the changed-path set: the delta's affected-files list during planning, or `git diff --name-only origin/main...HEAD` during review.
2. Match every path against every row's signal below; a path-signal row matches when any changed path matches any of its globs, and a content-signal row (Foundry identifiers, competitor questions, PR investigation) matches on the diff content or request text instead.
3. Take the union of every matching row's agents — multi-select, never single-pick; the always row always applies.
4. Record the union in the issue delta's `### Resolved Roster` section, split by stage (plan-review, post-implementation review, docs loop).
5. **Prune a role whose spawn adds nothing**, by these sub-rules; the driver records each pruned role and the hunks it measured in the handoff.
   1. *Prose only*: at post-implementation review and the docs loop, a path-signal row does not spawn when the `git diff` limited to the paths that row matched is at or below the post-implementation `SMALL_MAX` and changes, in every hunk, only comments, JSDoc or docblocks, Markdown prose, a `file:line` cite or a count — no executable line, selector, assertion or requirement sentence.
   2. *Copy-only `lang/**`*: no `fabricate_domain_expert` spawns when every hunk changes only string values, no key is added, removed or renamed, and no value adds, removes or redefines a term in `DOMAIN.md`'s Ubiquitous Language.
      A request that renames or redefines domain language still fires the domain row's content signal.
   3. *Visual polish*: no docs loop runs when the change only adjusts visual properties (CSS values, tokens, spacing) with no markup, behaviour, copy or spec sentence change.
   4. *Single plan reviewer*: a delta with one task, or whose tasks are all mechanical (a rename, a cite or count update, a copy fix), gets only the always-row reviewer at plan review.
      This rule does not apply when a task declares `public-api` or `persisted-shape` or the delta changes a requirement sentence.
   5. *No lint re-check*: no reviewer raises a finding a required CI job lints (formatting, markdownlint, commitlint, ESLint, Stylelint, binding validation).

   The always row, any docs loop whose change alters behaviour, a plan-review spawn not removed by the copy-only `lang/**` or single-plan-reviewer rule, and any hunk that adds or changes a requirement sentence under `openspec/specs/**` are never pruned.

| Signal                                                                                                                            | Agent(s)                                                                                         | Stage                                    |
|-----------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------|------------------------------------------|
| Any non-trivial task                                                                                                              | `fabricate_orchestrator` (plan), `fabricate_implementer` (build), `fabricate_reviewer` (verdict) | always                                   |
| Any path matches `src/ui/**`, `styles/**`, or `**/*.svelte`                                                                       | `fabricate_ux_designer`                                                                          | plan-review + post-implementation review |
| Any path matches `src/models/**`, `src/systems/**`, `src/integrations/**`, `openspec/specs/**`, or `lang/**`, or the change renames or redefines domain language | `fabricate_domain_expert`                                                                        | plan-review + docs loop                  |
| Any path matches `tests/**` (adds, removes, or restructures tests or test infrastructure)                                         | `fabricate_quality_engineer`                                                                     | plan-review + post-implementation review |
| Any path matches `src/canvas/**` or `src/integrations/**` or touches `src/main.js` or `module.json`, or the diff adds or edits `Hooks.`, `game.`, `ui.`, `CONFIG.`, `ApplicationV2`, `DialogV2`, sheet/document APIs, or settings/flags/UUID handling | `foundry_integrator`                                                                             | plan-review + post-implementation review |
| Changes behaviour, public API surfaces, hooks, slash commands, settings, JSDoc-documented exports, or anything covered by `docs/` | `fabricate_docs_writer` + `fabricate_domain_expert` (paired loop)                                | post-implementation docs loop            |
| The request asks a competitor, market, or precedent question                                                                      | `fabricate_competitive_analyst`                                                                  | plan                                     |
| The request needs GitHub PR investigation                                                                                         | `fabricate_pr_explorer`                                                                          | as needed                                |

### Model tier routing

Six families — `fabricate_implementer`, `fabricate_reviewer`, `fabricate_domain_expert`, `fabricate_ux_designer`, `fabricate_quality_engineer`, and `foundry_integrator` — are bound at three **model tiers** ordered by capability, `small` < `medium` < `large`, so the driver routes each spawn to the cheapest model that can hold its scope.
The model pins, the keyed inputs per stage, row intersection, the `HIGH_RISK_PATHS` list, the floors, the confirmation-round override and `ESCALATE_TIER` are in [Model tier routing](.agents/skills/fabricate-orchestrator/references/agentic-workflow.md#model-tier-routing).

**Base model tier — first match wins.**

The tier applies to a **cohesive work packet**, not to each file.
A component, its tests, localization, and matching canonical spec count as one concern when the planned contract and ownership are bounded.
The always-row `fabricate_reviewer` still scores and reads the **entire integrated change**; splitting implementation packets never splits the final correctness verdict.

| # | Condition | Model tier |
|---|-----------|------------|
| 1 | Any keyed path matches `HIGH_RISK_PATHS` | `large` |
| 2 | The lane surface is `persisted-shape` or `public-api` | `large` |
| 3 | The size exceeds the stage's `MEDIUM_MAX` | `large` |
| 4 | The lane surface is `new-module` or `new-export` | `medium` |
| 5 | Exactly one keyed path, a size at or below `SMALL_MAX`, and lane surface `none` | `small` |
| 6 | Otherwise, including when inputs are unavailable | `medium` |

| Stage | `SMALL_MAX` | `MEDIUM_MAX` |
|-------|-------------|--------------|
| plan-review | 3 delta tasks | 12 delta tasks |
| implementation | 1 owned delta task | 8 owned delta tasks |
| post-implementation, docs | 50 added + deleted lines | 800 added + deleted lines |

## Build & Test

- `npm test` — required validation gate for implementation changes.
- `npm run build` — required build gate for implementation changes.
- `npm run lint` + `npm run lint:svelte` + `npm run lint:svelte:warnings` + `npm run lint:css` + `npm run format:check` + `npm run lint:md` — required; together they are the `lint` CI job.
- `npm run lint:md` (markdownlint, config in `.markdownlint-cli2.jsonc`) gates every authored Markdown file and enforces **one sentence per line** — run it before finalising any change that touches Markdown.
Run `npm run lint:md:fix` to auto-split prose, re-running until the count stops dropping (a long paragraph splits one boundary per pass), and wrap a multi-sentence table cell's table in a `<!-- markdownlint-disable markdownlint-sentences-per-line -->` / `<!-- markdownlint-enable markdownlint-sentences-per-line -->` region, since a cell cannot break across lines.
- UI-changing PRs (files under `src/ui/`, `styles/`, or any `*.svelte`/`*.css`) must carry screenshot evidence for the relevant changed views before the PR is marked ready for review, normally published into the PR body by the CI `capture` job on each push; a `lang/` change requires screenshots only when the same PR also changes one of those render files.
  A Primitive Lab file (`tests/view-lab/primitives.html`, or anything under `tests/view-lab/primitives/`) is not a render file whatever its extension, because no application window draws it; a local `npm run lab:check` verifies it.
If capture is genuinely impossible, only a maintainer may apply the `screenshots-exempt` label (agents must never apply it).
- The prerequisites and the rest of each gate, with the release utilities, are in `CONTRIBUTING.md`: [Toolchain prerequisites](CONTRIBUTING.md#toolchain-prerequisites), [Linting & formatting](CONTRIBUTING.md#linting--formatting), [The View Lab](CONTRIBUTING.md#the-view-lab-window-captures-without-a-foundry-container), [Foundry integration (smoke) tests](CONTRIBUTING.md#foundry-integration-smoke-tests), [UI PR screenshot evidence](CONTRIBUTING.md#ui-pr-screenshot-evidence) and [Release Workflow](CONTRIBUTING.md#release-workflow).

## Code Conventions

- The runtime codebase is JavaScript, but typed surfaces must stay explicit; avoid `any` without justification where types are used.
- The module- and object-shape rules are in [JavaScript Adaptation](.agents/skills/javascript-structural-design/SKILL.md#javascript-adaptation); where each kind of code lives, the normalizer chokepoint, the confirm carve-outs, and the i18n and source-pin rules are in [Architecture Pointers](.agents/docs/foundry-and-architecture.md#architecture-pointers).
- Svelte is the only UI templating system.
Do not add or reintroduce Handlebars templates.
- `src/ui/presenters/` holds the modules that render a chat card or build a read-side row model for a UI surface.
Unlike `src/ui/model/`, these may have importers outside `src/ui/` — the crafting, gathering and bulk-salvage engines, and `src/main.js`, which drives four of them behind the `game.fabricate` facade.
Several own a canonical disclosure rule (teaser redaction, blind-run secrecy, summary audience), so a change here can be a requirement change rather than a cosmetic one.
- `styles/fabricate.css` is loaded **globally** into the Foundry document (via `module.json`'s `styles` field; in dev also through the `src/main.js` import), so it shares the page with every other module and system sheet.
It is the module sheet's entry and holds only `@import` rules for the sibling `styles/fabricate-*.css` partials, in cascade order, which `scripts/lib/stylesheetSource.js` reads as one file, so every rule about this file binds each partial it imports.
Every selector in this file MUST be namespaced under a `.fabricate*` root class (e.g. `.fabricate-app`, `.fabricate`, `.fabricate-manager`) — the only exception is `:root` for custom-property definitions.
A bare generic selector like `.badge` or `.btn-icon` will bleed into other sheets.
`tests/styles-namespacing.test.js` enforces this under `npm test` and fails on any unscoped selector.
Note this is independent of the Svelte `<style>` blocks in `src/ui/svelte/`, which compile to hashed, component-scoped classes and do not bleed.
- No literal colours in product code. `tests/components/theme-colour-contract.test.js` (under `npm test`) forbids colour literals — `#hex`, `rgb()/rgba()`, `hsl()/hsla()`, bare `white`/`black` — anywhere under `src/ui/` or `styles/` outside the approved `:root`/theme blocks, **including JS fallback constants** (a `'#888888'` default in a `.js` util fails the gate).
Use a theme token (`var(--fab-…)`); when a util can't resolve a colour, return `''` and let CSS supply a themed default.
A region/document's *own* runtime colour is fine inline via `style=` (it isn't a source literal).
- **A UI control's constraint is never an invariant — the invariant belongs at the normalizer.**
- Localized strings belong in `lang/`; UI code should use the Foundry bridge/localization helpers instead of hard-coded copy.
- Manager confirmation prompts (discard unsaved, destructive actions) MUST go through `services.confirmDialog` → `foundry.applications.api.DialogV2.confirm`.
Never use `globalThis.confirm()`, not even as a fallback.
See [Manager confirm-discard guard](.agents/docs/foundry-and-architecture.md#manager-confirm-discard-guard).
- **Comments state contracts, not history.**
A comment survives only if it states an invariant, a non-obvious ordering or concurrency rule, a persisted-shape or public-API contract, or the test or spec requirement that pins one — in one to three lines.
- History — rejected alternatives, review rounds, what the code used to do — lives in the issue and the pull request.
Code, comments, tests and test titles never cite an issue or pull request, and never reference another source by line number (`file:line`, `proto:NNNN`, "line N").
Name the symbol, test or spec requirement instead; a line number is stale the moment the file is edited.
The exception is a comment another rule in this file, a canonical spec, or a test cites by name: that comment is part of a contract, and it is edited with its citation or not at all.
- No ALL-CAPS emphasis and no Markdown headings inside a docblock.
- **Tests never assert exact text.**
An exact-text assertion compares an output, document or source file against a literal holding words (prose, a heading, a code or CSS snippet) by equality, substring or pattern; identifiers, keys, codes, numbers, paths and URLs compared as whole values are not text.
- Assert shipped copy by its localization key and arguments with `localized(key, data)` from `tests/helpers/localizedCopy.js`, never by its wording.
- Assert an error or refusal by its code or type, never by its message.
- Compare data the test supplied with the test's own input value, never a retyped literal.
- Assert structural behaviour by structure, state or role.
- Static-analysis gates that scan source for forbidden values, and key-existence checks, are not text assertions.
Golden fixtures hold keys and structure, not wording.
- A JSDoc tag earns its line by carrying a type a reader cannot infer, or a description that adds something the type and the name do not; a tag supplying neither is deleted.
Nothing in this repository consumes JSDoc — no `jsdoc`, no `typedoc`, no `checkJs`, no JSDoc ESLint plugin — so a tag that restates the signature costs its lines and returns nothing.
- Svelte component headers follow the template in [`.agents/component-header-template.md`](.agents/component-header-template.md).
- These rules apply to every line a change touches and to every new file in full.
A change does not rewrite comments in files it is not otherwise editing, unless condensing them is the change and its issue names it as such.

### Observed failure mode: bloat

Review rejects each of these shapes; each already has a rule:

- Comments that argue a case, retell history, or shout in ALL-CAPS, answered by the comment rules above and measured per directory by `tests/comment-share-ratchet.test.js`.
- Adding to the nearest large file or function instead of extracting a unit, answered by `tests/file-size-ratchet.test.js`.
- Pinning how code is written with a `Source.includes(` assertion, answered by `tests/source-pin-ratchet.test.js`.
- Redeclaring a shared helper locally, answered by `tests/scalar-helper-duplicates.test.js` and `tests/category-shim-bindings.test.js`.
- An issue delta, assignment brief, or handover that runs to tens of kilobytes, answered by stating the decision rather than how it was reached.
- A file or component header longer than [`.agents/component-header-template.md`](.agents/component-header-template.md).
- An end-user page under `docs/` that inventories what the screen contains instead of what the reader can do, answered by [Writing for users](.agents/skills/fabricate-docs-writer/references/writing-for-users.md).

The first three gates are ratchets, and every ratchet holds one rule: no new offender and no rise against the base commit.
A ratchet computes that baseline at test time, from `RATCHET_BASE` when it is set and otherwise from the merge base with `origin/main`, so no ledger, baseline or pinned total is checked in, and a shrink needs no edit: it passes and is reported as a `shrank` line.
A legitimate exception carries a `ratchet-exempt(<family>): <reason>` marker at the site, in the file's own comment form, and a marker with an empty reason fails.
Where a family's markers sit at single sites, a marker excuses only an offender new against the base, so marking one the base already had makes no room for another.
The look-alike and token-role gates of the `design-system` family are the exception: a reasoned marker there also excuses a carried site, which then leaves the count.
A PR whose stated purpose is condensation, extraction or pin conversion shows its reduction as `shrank` lines, and a reviewer treats one that reports none as `NEEDS_CHANGES`.
The helper-duplicate gates are fixed rules with no exception, and the last three shapes have no gate and are caught in review.

## FoundryVTT Notes and Architecture Pointers

See [`.agents/docs/foundry-and-architecture.md`](.agents/docs/foundry-and-architecture.md).
Read it before writing code that calls a Foundry API, hooks into its lifecycle, or touches the manager shell, the gathering data model, or the design system's own internals (its tokens, the module sheet, a primitive component's source or a design-system gate); UI work that only consumes primitives starts at the [primitive index](.agents/skills/fabricate-ux-designer/references/primitive-index.md).

- A new named member of the design-system library adds a catalogue row under `tests/view-lab/primitives/catalogue/`, or an `AWAITING_SPECIMEN` line with its reason in `tests/design-system-lab-coverage.test.js`.
The coverage gate enforces this, and `AWAITING_SPECIMEN` only shrinks.
- `npm run lab` opens the Primitive Lab, and `npm run lab:check` mounts every catalogued row and fails on any console, page or request error.
A specimen sits in a `plinth`, never a `stage`, because `stage` is the workflow's keyed dimension.

## Markdown & Prose Conventions

These rules apply to every agent (Claude and Codex) and to how all Markdown is authored.

- Committed Markdown documents — every in-repo `*.md` (e.g. `openspec/specs/`, `docs/`, `DOMAIN.md`, `README`s, `AGENTS.md`, `CLAUDE.md`) — use semantic line breaks: one complete sentence per line.
Start each sentence on its own line; never hard-wrap a single sentence across multiple lines at a fixed column.
Headings and list items stay one per line as usual, and a multi-sentence list item still puts each sentence on its own line.
A multi-sentence table cell keeps its sentences in the one cell, inside the markdownlint disable region described in Build & Test.
Nothing re-wraps Markdown (Prettier skips it), so author it this way by hand.
- Versioned docs and specs state behaviour only, in the present tense: never issue or PR numbers, rulings, dates or history, because GitHub tracks the work.
- A Markdown line holds no more than one semicolon: the one-sentence-per-line rule splits only at `.`, `!` and `?`, so give each independent clause its own sentence, or make the series a list.
- How GitHub issue, PR, and comment bodies are wrapped is in [Commit conventions](CONTRIBUTING.md#commit-conventions), and when an existing document is reflowed is in [Markdown linting (markdownlint)](CONTRIBUTING.md#markdown-linting-markdownlint).

## Git Conventions

- All implementation, documentation, and workflow-file changes must happen on a non-`main` integration or lane branch.
- Branch verification, lane commits, review-feedback lanes and review snapshots are in [Git Conventions](.agents/skills/fabricate-orchestrator/references/agentic-workflow.md#git-conventions).
- Follow the final-delivery procedure in `.agents/skills/fabricate-orchestrator/references/worktree-lifecycle.md`; readiness changes do not create check evidence.
- Commits and PR titles use Conventional Commits; for `feat`, `fix`, and `perf` the format is `<type>(#<issue>): <short description>` when a GitHub issue exists.
- PR descriptions must use H2 sections in this order: `Description`, `Benefit(s)`, `Changes in this PR`, `Testing`, and `Screenshots (if applicable)`.
- PR descriptions must include a GitHub closing keyword for the issue the PR resolves: put `Closes #<issue>` (or `Fixes #<issue>` / `Resolves #<issue>`) on its own line in the `Description` section so merging the PR auto-closes the issue.
- Never commit directly to `main` or `release`.
- Never rebase or force-push a branch semantic-release has tagged (`release` or a hotfix line): the release automation stores release state in git tags and git notes, and a rewrite loses it.
- Never squash-merge a prerelease line into `release`: squashing collapses the Conventional Commit types the version computation reads and mis-computes the stable version.
- Never merge `release` or `main` into a hotfix line — a fix leaves a hotfix line by cherry-pick only.
- Carve-out: the release automation's `forward-port` merge from `release` into `main` is not agent work; agents do not perform or reproduce it.
- Validate commit messages with `npx commitlint --from <merge-base> --to HEAD` before pushing **and after any history rewrite** — the `lint-commits` CI job lints every commit on the PR, not just the tip, so a stale subject deep in the branch fails it.
- The closing-keyword and screenshot-section detail, the commitlint traps, rewording, and merge-commit titles are in [Commit conventions](CONTRIBUTING.md#commit-conventions) and [UI PR screenshot evidence](CONTRIBUTING.md#ui-pr-screenshot-evidence).
- Prefer one logical change per commit; align commit boundaries with reviewable user-facing changes.
Bundling is acceptable when changes overlap on the same files such that hunk-splitting would be fragile, but separate commits are the default.

## Agent Roles & Bindings

Each role is defined **once** in its shared `.agents/skills/<role>/SKILL.md` (the canonical persona and Codex repository-discovery location).
Both provider agents are **thin bindings** that point at that skill — change behavior in the skill, not in the bindings.
The shared-skill rule, how the workflow spawns these roles, and how the driver picks one of a family's three bindings are in [Agent Roles & Bindings](.agents/skills/fabricate-orchestrator/references/agentic-workflow.md#agent-roles--bindings).
Each row below is one **binding**, so a model-tiered family occupies three rows that share one canonical skill and differ only by model pin.

| Routing token                     | Canonical skill (persona)                               | Codex binding                                          | Claude `subagent_type`           |
|-----------------------------------|---------------------------------------------------------|--------------------------------------------------------|----------------------------------|
| `fabricate_orchestrator`          | `.agents/skills/fabricate-orchestrator/SKILL.md`        | `.codex/agents/fabricate-orchestrator.toml`            | `fabricate-orchestrator`         |
| `fabricate_implementer_small`     | `.agents/skills/fabricate-implementer/SKILL.md`         | `.codex/agents/fabricate-implementer-small.toml`       | `fabricate-implementer-small`    |
| `fabricate_implementer_medium`    | `.agents/skills/fabricate-implementer/SKILL.md`         | `.codex/agents/fabricate-implementer-medium.toml`      | `fabricate-implementer-medium`   |
| `fabricate_implementer_large`     | `.agents/skills/fabricate-implementer/SKILL.md`         | `.codex/agents/fabricate-implementer-large.toml`       | `fabricate-implementer-large`    |
| `fabricate_reviewer_small`        | `.agents/skills/fabricate-reviewer/SKILL.md`            | `.codex/agents/fabricate-reviewer-small.toml`          | `fabricate-reviewer-small`       |
| `fabricate_reviewer_medium`       | `.agents/skills/fabricate-reviewer/SKILL.md`            | `.codex/agents/fabricate-reviewer-medium.toml`         | `fabricate-reviewer-medium`      |
| `fabricate_reviewer_large`        | `.agents/skills/fabricate-reviewer/SKILL.md`            | `.codex/agents/fabricate-reviewer-large.toml`          | `fabricate-reviewer-large`       |
| `fabricate_domain_expert_small`   | `.agents/skills/fabricate-domain-expert/SKILL.md`       | `.codex/agents/fabricate-domain-expert-small.toml`     | `fabricate-domain-expert-small`  |
| `fabricate_domain_expert_medium`  | `.agents/skills/fabricate-domain-expert/SKILL.md`       | `.codex/agents/fabricate-domain-expert-medium.toml`    | `fabricate-domain-expert-medium` |
| `fabricate_domain_expert_large`   | `.agents/skills/fabricate-domain-expert/SKILL.md`       | `.codex/agents/fabricate-domain-expert-large.toml`     | `fabricate-domain-expert-large`  |
| `fabricate_docs_writer`           | `.agents/skills/fabricate-docs-writer/SKILL.md`         | `.codex/agents/fabricate-docs-writer.toml`             | `fabricate-docs-writer`          |
| `fabricate_ux_designer_small`     | `.agents/skills/fabricate-ux-designer/SKILL.md`         | `.codex/agents/fabricate-ux-designer-small.toml`       | `fabricate-ux-designer-small`    |
| `fabricate_ux_designer_medium`    | `.agents/skills/fabricate-ux-designer/SKILL.md`         | `.codex/agents/fabricate-ux-designer-medium.toml`      | `fabricate-ux-designer-medium`   |
| `fabricate_ux_designer_large`     | `.agents/skills/fabricate-ux-designer/SKILL.md`         | `.codex/agents/fabricate-ux-designer-large.toml`       | `fabricate-ux-designer-large`    |
| `fabricate_quality_engineer_small`  | `.agents/skills/fabricate-quality-engineer/SKILL.md`  | `.codex/agents/fabricate-quality-engineer-small.toml`  | `fabricate-quality-engineer-small`  |
| `fabricate_quality_engineer_medium` | `.agents/skills/fabricate-quality-engineer/SKILL.md`  | `.codex/agents/fabricate-quality-engineer-medium.toml` | `fabricate-quality-engineer-medium` |
| `fabricate_quality_engineer_large`  | `.agents/skills/fabricate-quality-engineer/SKILL.md`  | `.codex/agents/fabricate-quality-engineer-large.toml`  | `fabricate-quality-engineer-large`  |
| `foundry_integrator_small`        | `.agents/skills/foundry-integrator/SKILL.md`            | `.codex/agents/foundry-integrator-small.toml`          | `foundry-integrator-small`       |
| `foundry_integrator_medium`       | `.agents/skills/foundry-integrator/SKILL.md`            | `.codex/agents/foundry-integrator-medium.toml`         | `foundry-integrator-medium`      |
| `foundry_integrator_large`        | `.agents/skills/foundry-integrator/SKILL.md`            | `.codex/agents/foundry-integrator-large.toml`          | `foundry-integrator-large`       |
| `fabricate_competitive_analyst`   | `.agents/skills/fabricate-competitive-analyst/SKILL.md` | `.codex/agents/fabricate-competitive-analyst.toml`     | `fabricate-competitive-analyst`  |
| `fabricate_pr_explorer`           | — (no shared skill; read-only mapping)                  | `.codex/agents/fabricate-pr-explorer.toml`             | `Explore` (built-in)             |

### Family to model tiers

The routing table names families and the bindings table names bindings; this table joins them.

| Family                        | Model-tiered routing tokens                                                                                       |
|-------------------------------|-------------------------------------------------------------------------------------------------------------------|
| `fabricate_implementer`       | `fabricate_implementer_small`, `fabricate_implementer_medium`, `fabricate_implementer_large`                       |
| `fabricate_reviewer`          | `fabricate_reviewer_small`, `fabricate_reviewer_medium`, `fabricate_reviewer_large`                                |
| `fabricate_domain_expert`     | `fabricate_domain_expert_small`, `fabricate_domain_expert_medium`, `fabricate_domain_expert_large`                 |
| `fabricate_ux_designer`       | `fabricate_ux_designer_small`, `fabricate_ux_designer_medium`, `fabricate_ux_designer_large`                       |
| `fabricate_quality_engineer`  | `fabricate_quality_engineer_small`, `fabricate_quality_engineer_medium`, `fabricate_quality_engineer_large`        |
| `foundry_integrator`          | `foundry_integrator_small`, `foundry_integrator_medium`, `foundry_integrator_large`                                |

The four untiered roles — `fabricate_orchestrator`, `fabricate_docs_writer`, `fabricate_competitive_analyst`, and `fabricate_pr_explorer` — are absent from this table because their routing token is already their binding token.

### Shared skills with no persona binding

These are discoverable by Codex as repository skills and loaded on demand by roles that reference them; they are not auto-spawned as agents:

- `.agents/skills/javascript-structural-design/SKILL.md`
- `.agents/skills/review-implementing/SKILL.md`

## What Agents Must Not Do

- Merge a PR.
Maintainers merge, never while a review round is open, through `scripts/merge-pr-safely.mjs`.
- Post review verdicts or other workflow notes as GitHub issue or PR comments.
Plan-review, implementation-review, and docs-loop reviewers return their verdicts to the driver, which acts on them and summarizes outcomes to the user.
- Delete test files.
- Change `module.json` id or module name.
- Add npm dependencies without a plan entry that explains why they are needed.
- Add a component under `src/ui/svelte/components/` without adding its specimen to `openspec/specs/design-system/library.html` and its row to `scripts/lib/designSystemPrimitives.json` in the same change.
Equally, do not hand-roll markup for a control the primitive set already owns, and do not introduce a second component that owns half a meaning an existing primitive owns — extend that primitive instead.
- Patch dead UI / config / code branches as a workaround.
When a control has nothing useful to configure or a code path has no remaining purpose, propose wholesale removal first.
- Add static cloud credentials (e.g. AWS access keys) to CI.
Automation/agent workflows authenticate to cloud via OIDC role assumption (`aws-actions/configure-aws-credentials` + `id-token: write`) using a dedicated least-privilege role scoped to the task — never the release/production role. `pull_request_target` jobs must check out only the base ref and never execute PR-head code.
See the "Screenshot publishing infrastructure" section in `CONTRIBUTING.md` for the screenshot-publishing role/policy example.
