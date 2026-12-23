# UI planning reference

The orchestrator skill points here for the items a UI delta carries and the coordination rules for UI work.

## Delta items for UI work

For UI work, the delta carries:

- a `Reference surfaces / reuse inventory` naming every supplied prototype, screenshot, defect matrix, named shipped sibling or CSS record, the per-control/state authority and expected deviations, analogous shipped surfaces, selected primitives/contracts, and justified non-reuse
- for a screen with a design prototype, a `Capability trace`: one row per capability the prototype shows a user (what they can do and the interaction model that does it, read from the rendered page and not only its control list), naming the task that ships it and the primitive that draws it, with the primitive marked `existing`, `extend`, `new core` or `composite`
- screenshot acceptance criteria
- representative coverage
- pointer hit-test needs
- a UX review gate
- the View Lab case ids the change's files map to (`mapChangedFilesToCases` in `scripts/lib/viewLabCases.js`), which the `capture` CI job renders and publishes automatically
- the design-library units the change selects (a catalogue row, fixture, component path, or `library.html` entry or unit; `selectLibraryTargets` in `scripts/lib/primitiveLabSelection.js`), which CI publishes under the Library heading of the managed screenshot block; they are supplementary, not a gate
- whether any affected view is OUTSIDE the registry and therefore needs the smoke producer, which runs:
   1. `npm run screenshots:ui:plan -- --base origin/main`
   2. the scoped `npm run test:foundry:screenshots`
   3. `npm run screenshots:ui -- --base origin/main --pr <number>`
   4. `npm run screenshots:ui:publish -- --pr <number>`
- expected S3-hosted screenshot image embeds in the PR description
- whether smoke data needs Foundry/dnd5e non-SVG raster imagery
- when an issue-specific maintainer instruction replaces automated screenshot production: the affected views, the manual-test candidate handoff, the pending maintainer visual gate, and the unchanged requirement for qualifying embedded evidence or a maintainer-applied `screenshots-exempt` label

## Coordination rules for UI work

- For tasks centered on `src/ui/`, `styles/`, or UX behavior, make the plan prefer the local Vite dev server first, then the View Lab for reproducible full-window frames, and reserve `npm run test:foundry` for runtime-sensitive validation or a view the case registry does not cover.
- For UI work, do not let “screenshot captured” stand as acceptance.
Define what screenshots must prove: first visible state, image/content fidelity, clipping, spacing, alignment, scroll containment, visible controls, and relevant window sizes.
- For a screen with a design prototype, the delta carries the reachable-state matrix of `.agents/skills/fabricate-ux-designer/references/prototype-parity-measurement.md` — every reachable state paired with the View Lab case that reaches it, the mounted test that acts on it, and its parity-spec screen — and names the harness run and the before, after and control captures as post-implementation steps the driver performs from the integrated coordinator checkout before the review round.
A state with no case is closed in the plan by registering one; a divergence from the prototype that the design-system library does not require is escalated before implementation, never recorded after it.
- Fill the capability trace from the rendered prototype, screen by screen, not from an inventory of its controls: a composite surface such as a manager, an inspector or a table with in-row bars is one capability row and needs its own primitive decision.
An `existing` primitive qualifies only when it offers the same interaction model, per the authority split in `.agents/skills/fabricate-ux-designer/references/design-canvas.md`; otherwise the row is `extend`, `new core` or `composite` with a build task.
Plan review checks every capability on the prototype pages and frames the driver supplies against the trace; a missing row or a substitute primitive is a `NEEDS_CHANGES` finding, and no supplied pages is a `NEEDS_CHANGES` naming them.
- The matrix and the trace apply to a companion module's screens too; there the subject is that module's own render lab and parity tooling, and the core View Lab and capture columns name them instead.
- Require the UX reference comparison and reuse inventory before approving a non-trivial UI plan; authority is per control and state, not per whole artifact.
- Keep screen-specific UI behavior in canonical specs (or, while still being planned, the issue's `openspec-delta` block).
Skills and agents should point to those documents instead of carrying detailed product contracts.
- For UI-changing PRs, plan screenshot evidence that is due before the PR is marked ready for review.
**The default producer is the View Lab, and for a registry-covered view you usually plan NO capture work at all**: the `capture` CI job maps the PR's changed files to cases and publishes the affected frames into the PR body on every push.
A design-library change needs no manual screenshot step; do not capture library frames locally to a side branch.
Plan a local run only where harvested chrome exists and you need frames before pushing or want to inspect a state directly: `node scripts/view-lab-screenshots.mjs apps <comma-separated-case-ids>` writes into `ui-screenshot-artifact/apps/`, browsable by screen in `ui-screenshot-artifact/apps/index.html`.
Targeting is per changed file.
A change to the lab's own fixture world, mount page, capture driver or registry selects **surface coverage** by design — one frame of every route and tab the lab renders — not every publishable case.
Do NOT plan the smoke as the routine producer.
It needs Docker and a licensed container and cannot run in CI.
Reserve it for a view the registry does not cover, or for a question about real Foundry runtime behaviour: `npm run test:foundry:screenshots` captures the changed-file-affected views (from `mapChangedFilesToViews`, via `npm run screenshots:ui:targets`) as full real-Foundry app windows; `full` stays the occasional outer-loop suite.
Those smoke screenshots are collected under `tmp/pr-screenshots/<number>/`, uploaded and embedded by `npm run screenshots:ui:publish -- --pr <number>` (which uploads to S3 and produces `![pr-<number> ...]` markdown in a managed PR-body block), then cleaned with `npm run screenshots:ui:clean -- --pr <number>`.
The live smoke remains the FIDELITY AUTHORITY: where a lab frame and a smoke frame of the same view disagree, the smoke is right and the lab is defective.
The `check-screenshots` gate has no `SCREENSHOTS_NEEDED:` bypass; when capture is genuinely impossible, only a maintainer may apply the `screenshots-exempt` label.
An explicit issue-specific maintainer instruction may replace the automated producer, but it leaves agent visual approval pending and does not satisfy or waive the evidence gate.
- For smoke screenshot data, require Foundry VTT core or dnd5e non-SVG raster image paths when previews need imagery; do not invent SVG preview art.
- For Manager V2 feature routes, plan placeholder promotion explicitly: remove disabled placeholder data, add feature-gated nav, route normalization, breadcrumbs/copy, focused route component, inspector state, localization/CSS, and mounted/source-contract tests.
- For an unclickable Manager V2 feature nav item, check placeholder/deferred-view rendering and feature gates before planning event-handler or pointer-overlay work.
- For card grids, overlays, disabled states, menus, and icon-button workflows, plan real browser pointer hit-tests whenever the change adds or repositions such a control; the plan may skip them only when the rendered DOM and CSS stacking of the control are unchanged, and must say so.
- For image-driven UI, plan at least one representative fixture that exercises the linked image path, not only fallback artwork.
