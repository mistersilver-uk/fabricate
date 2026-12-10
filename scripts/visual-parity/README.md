# Visual parity harness

A development-time instrument for asking a question no other gate in this repository can ask:
**does this screen RENDER like its design prototype?**

It is deliberately **not** part of `npm test` and never gates CI.
A prototype lives on the maintainer's Claude Design canvas rather than in the repository (`.agents/skills/fabricate-ux-designer/references/design-canvas.md`), so the region map, the selectors, the measured values and the screen names all live outside the tree.
What is committed is the screen-agnostic machinery here, so the next prototype costs a spec rather than a rewrite.

## Why it exists

Reviews ask whether a control exists and behaves.
Nothing asked whether it renders correctly, and nothing could: a reviewer's authority table passes rows on presence and behaviour, and two frame sets captured at different viewport widths are distorted before anyone looks at them.
That gap is how a whole studio shipped with the wrong card treatment, the wrong type scale and 36px of dead space nobody had chosen.

## Running it

```sh
node scripts/visual-parity/extract.mjs --spec <spec.mjs> --out <fixture.json>
node scripts/visual-parity/compare.mjs --spec <spec.mjs> --fixture <fixture.json> [--screen <name>] [--json <file>]
node scripts/visual-parity/compare.mjs --spec <spec.mjs> --assert-locators
node scripts/visual-parity/inventory.mjs --spec <spec.mjs> [--screen <name>] [--dump] [--json <file>]
```

`extract` drives the prototype in real Chromium and records `getComputedStyle` per named region.
`compare` boots the **real app**, drives it to each screen and reports every computed-style difference, exiting non-zero on any.
`inventory` is the **structural** pass: it walks the prototype's own element tree and fails on every landmark the subject has no counterpart for, against that same real app.
`compare --assert-locators` is the **standing guard over the locator map** — see below.

Run **both** halves.
They answer different questions, and neither can answer the other's.
Both boot ONE live subject through the same machinery (`lib/subject.js`, `lib/view-lab.js`), so there is no second implementation of "render the app and drive it to a screen" for one of them to fall behind.

Put the spec, the fixture and the canvas pages in the prototype directory `design-canvas.md` names: the session scratchpad in a cloud session, the gitignored root `tmp/` in a local one.
Never commit them.

## Measuring Fabricate inside Foundry

The View Lab cannot see Foundry's core CSS, the game system's sheet, window chrome, font loading or a real world's data, so a screen can pass against the lab and still render wrong in Foundry.
The Foundry parity capture closes that gap without putting a prototype in CI, and it is the default subject.
It runs in a cloud or a local session, so check which one you are in first (`CLAUDE_CODE_REMOTE=true` marks a Claude Code cloud session).
A cloud session runs the whole protocol with the Artifact tool, `gh api` and Node, and needs neither Docker nor Foundry credentials.
A local session can run the same steps, or replace steps 2 and 3 with its own capture, described after the list.
Dispatching needs a token with Actions write access; where the session's token is refused, the driver dispatches the run.

1. Read the canvas page into the prototype directory with the Artifact tool's `read` action, with every script and stylesheet it loads, as `design-canvas.md` describes, and record the canvas version the result reports.
2. Dispatch `.github/workflows/foundry-parity-capture.yml` on the branch with `gh api -X POST repos/{owner}/{repo}/actions/workflows/foundry-parity-capture.yml/dispatches -f ref=<branch>`.
   The workflow takes no inputs.
   It boots Foundry V14 with dnd5e, seeds a world (`scripts/foundry-smoke/parity/seed.mjs`), walks every row of `scripts/foundry-smoke/parity/rows.mjs`, and uploads one PNG, one tall PNG and one static page bundle per row (`scripts/foundry-smoke/parity/bundle.mjs`) with a `manifest.json`.
   The run fails when a row throws, a row is unreachable without being on the expected list, or the manifest misses a row.
3. Find the run with `gh api "repos/{owner}/{repo}/actions/workflows/foundry-parity-capture.yml/runs?branch=<branch>&event=workflow_dispatch"`, take the run whose `head_sha` is the branch head, and wait for it to complete.
   List its artifacts with `gh api repos/{owner}/{repo}/actions/runs/<run_id>/artifacts`, download the `foundry-parity-capture-<run number>` archive with `gh api repos/{owner}/{repo}/actions/artifacts/<artifact_id>/zip > <prototype directory>/capture.zip`, and unzip it into a new, empty directory there.
4. Give the spec `subject: snapshotSubject({ dir, rowOf })` from `lib/snapshot-subject.js`, with `dir` that directory.
   Each screen replays its row's page on the origin it was taken from, with JavaScript off, at the recorded viewport, and the replay fails when the window is not where Foundry drew it.
5. Serve the canvas page from the prototype directory with `prototype: { serveDir, entry, readySelector, readyState: 'attached' }`, since a `.dc.html` page fetches itself and cannot load from `file://`.
6. Run `extract`, `compare --json <file>` and `inventory --json <file>` as usual.
7. Put both outputs and the canvas version in the PR body.

The PR body's View Lab frames come from the CI `capture` job and are the visual evidence beside the harness, not a harness input.
A local View Lab subject stays available where Foundry chrome is harvested, as an option for fast iteration.

A local session with Docker and Foundry credentials can capture the rows itself instead of dispatching the workflow.
Run `node scripts/foundry-test-up.mjs`, then `node scripts/foundry-smoke/parity/capture.mjs`, then `node scripts/foundry-test-down.mjs --clean`.
The capture writes the same bundle and `manifest.json` under the gitignored `test-results/parity/`, which is the `dir` step 4 takes.

A page bundle is the document's markup with every stylesheet inlined in cascade order (imported, layered and constructed sheets included) and the fonts and images they reference saved once under `assets/`.
Foundry adds its own font definitions by script rather than by sheet, so the bundle writes them as `@font-face` rules after the sheets, where the live page's font set has them too.
A bundle still drops shadow-root content, scroll offsets and hover or focus state, so the capture mirrors form values into markup before each snapshot and records the focused element and any open dialog in the manifest.
A row whose state is a scroll position is marked `pngOnly`, and only its PNG stands for it.
The replay loads every declared face and fails when a face the live page had loaded, by family, weight and style, is not loaded, and the manifest lists any asset that could not be fetched and any sheet that could not be read.
Two rows also record live computed styles (`<row>.probe.json`): check the replay against them before trusting a run.
The capture runs on V14 only.

## Computed styles, never screenshots

A prototype is usually a fixed-width mockup and the real app is not.
A pixel diff cannot survive that, and every attempt to eyeball one fails.
Each side is measured at its **own** natural width, and only width-invariant properties are recorded — colours, type, borders, radii, padding, gaps, fixed control geometry.
A value that *is* width-derived is recorded as an exemption rather than as a number.

## A measurement pass cannot see absence

**A parity gate that only measures what both sides have will always report green on something one side is missing.**

`compare` measures computed styles of regions that exist on BOTH sides, and pointing it at the real app does not change that.
That shape of gate is structurally blind to three things, and all three shipped here behind a green run: an element present in the prototype and **absent** in the subject; a control sitting in the **wrong card**; and a **missing affordance** on a row that otherwise measures identically.
Nine named regions on one screen reported *no drift* while a whole callout card was off the screen, the DC and comparison controls had migrated into the formula card, and every tier row had lost its drag handle.

`chromeSweep` is the same lesson already learnt for colour: a named-region list catches only a colour on a region somebody named, so the sweep is its complement.
`inventory.mjs` is that complement for **structure**.

### What it asserts

It enumerates the prototype's own tree into ordered **landmarks** and enumerates the subject with the same classifier, then, one-directionally:

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- every prototype **card** has a subject counterpart, under the same card ancestry, in the same relative order — a card with no counterpart fails and **names itself**;
- every prototype **label** (a card title, a micro-label, a control's visible name) appears inside the counterpart card. A label found in a *different* card is reported as MISPLACED rather than missing, which is what names a control that moved;
- every prototype **glyph** (a Font Awesome icon name) appears inside the counterpart card, which is what names a missing affordance such as a drag handle.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Why it degrades instead of demanding a 1:1 node map

A hand-maintained map of every node rots faster than the screen changes, and diffing text nodes fails on every piece of world data on screen.
So the classifier is **presentation-derived, never class-derived** — the prototype is a styled-components document whose every element is `class="sc"` — and only tag name, computed style, Font Awesome icon name and short visible text cross between the two documents.
Prose longer than 40 characters is skipped entirely, so the pass never diffs a sentence.
Digit runs collapse to `#`, so `Outcomes · 5 tiers` and `Outcomes · 3 tiers` are one landmark: a count is data, the sentence around it is design.
Roll-data paths and dice expressions are skipped for the same reason.
The assertion is **one-directional for leaf content**: subject labels and glyphs with no prototype counterpart are reported as EXTRAS and never fail, because a product legitimately says more than a mockup.

**It is not one-directional for CARDS.** A subject-only card fails.
That asymmetry is deliberate and was paid for: a card is a claim about the shape of the screen, and a wrapper the product invented — with a title and a description the design never wrote — changes what a GM reads before they read anything inside it.
A run reported `triggers: 0` while a `Check triggers` wrapper card nobody designed sat around the whole list.
The escape hatch is an exemption with a stated reason — a decision someone made — rather than a default nobody chose.

What survives all of that is exactly the class of defect the pass exists for.

### BOTH passes measure the REAL app

State it as a rule rather than as a preference: **a pass run against a mirror can only report what its author already knew.**

`compare` used to render a hand-authored markup fixture.
A fixture is a mirror of what its author believed the app renders, and **a hand-maintained mirror does not fail — it drifts.**
It drifts in the way nobody looks for, too.
This one did not merely keep a stale class: its `roll` screen modelled `SimpleCraftingCheckEditor`'s static-DC card, which was never broken, and never modelled `CraftingCheckEditor`'s routed tier list at all.
When that list shipped wrapped in the bare `.fabricate-card` shell — 12px of padding the studio card contract exists to strip, insetting every tier row past the Difficulty card above it — the comparison reported *no drift*, because **it could not be wrong about a component it did not model.**
A maintainer caught it by eye.

So the mirror is retired.
The spec supplies `subject.open(browser)` / `subject.navigate(page, screen)`, both passes share that one session, and every region is a locator against the shipped component tree.
In this repository the subject is the View Lab, which boots once and reaches every section as a tab of one window (`lib/view-lab.js`).

Two consequences worth expecting the first time you re-point a spec:

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- **Everything the mirror was wrong about arrives at once.** The mirror had been standing in for the app on every screen, so its every optimism was invisible. Re-pointing this spec turned one green run into 17 findings — a card that never carried the studio card class, a rows container with none of the prototype's inset, and host chrome painting a scrollbar colour no markup harness could ever have seen.
- **The app needs a STATE, and reaching it is part of navigating.** An empty list draws no row treatment. Seed that state in `subject.open`, not in `navigate`: a gate whose findings depend on which screen ran first reports something different every time somebody adds a region.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### A region the app cannot show

Sometimes the lab's world genuinely cannot put a region on screen — a library with no entries renders no row.
That is a constraint, not drift, and it is recorded the way every other constraint here is: with a stated reason.

```js
'modifier-entry-row': {
  locator: '.manager-modifier-readonly-row',
  unreachable: 'WORLD GAP, not drift. A modifier row is drawn per entry of the SYSTEM’s …',
},
```

The locator is still required, and the absence is still **asserted**: the moment the app starts rendering that element the run fails, telling you to delete the note.
An excuse that outlives the constraint is the same defect as an exemption that outlives the difference.

### The locator map is a MIRROR, so it has its own guard

The subject half of a spec is a hand-maintained mirror of the product's selectors, and **a hand-maintained mirror does not fail — it drifts.**
This one drifted the worst way available to it: eighteen regions named `data-*` hooks that no source file has ever emitted, at any revision.
They were invented in a pre-build spec and the screens then shipped under different names.
Each printed one `nothing matched` line — honest, and indistinguishable from the hundred drift lines around it — so a third of one screen's regions measured **nothing at all** while the report read like a screen under measurement.

```sh
node scripts/visual-parity/compare.mjs --spec <spec.mjs> --assert-locators
```

It drives the same live subject through the same navigation and asks one question per subject locator: **did it resolve on its screen, or is it marked `unreachable` with a stated reason?**
Nothing else is reported — no computed values, no alignments — so it can be run as a gate on a spec whose screens are still drifting.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- It is a **full-screen-set** run by definition and refuses `--screen`: "resolves at least once" is a claim about the whole map, and a scoped run would report every region of another screen unresolved for a reason that is the run's rather than the map's.
- It needs **no fixture**. The roster is the spec's own `regions`, so a locator added since the last `extract` — which is exactly when one is most likely to be wrong — is audited on the first run rather than the second.
- The **denominator is printed** beside the count. `0 unresolved` out of `0` is what a guard pointed at nothing says, and it is otherwise indistinguishable from a clean run.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

```text
locator guard: 184 resolved, 6 unreachable (with a stated reason), 15 unresolved, of 205 subject locators
```

### Recording a structural exemption

Same discipline as a computed-style exemption, in `inventoryExemptions` on the spec, keyed by the landmark key the report prints in parentheses:

```js
'outcomes|outcome bands|label:tier':
  'STATED DECISION. `CraftingCheckEditor` drops the tier table’s column headers on purpose: …',
```

A reason under 40 characters fails, and so does a key naming a landmark **the prototype no longer draws** — otherwise an exemption outlives the difference it excused.
Expect exemptions for world data the two documents cannot share (record names, tier names, actor names) and for design decisions that deliberately override the prototype.

## The spec

A spec is an ES module exporting:

| Export | What it is |
|--------|------------|
| `prototype` | `{ path, viewport, readySelector, settleMs }` for the prototype document, or `serveDir` and `entry` in place of `path` for a served bundle. |
| `screens` | The **closed set** of screen names. |
| `navigate(page, screen)` | Drives the prototype to that screen. |
| `regions` | `{ name, screen, measuredOn?, groups, locator, effectiveBackground? }` per region. |
| `alignments` | `{ name, screen, measuredOn?, edges, regions }` per edge-alignment group. |
| `subject` | The real app: `viewport`, `root`, `open(browser)`, `navigate(page, screen)`, `locators` (region → `{ locator, effectiveBackground?, unreachable? }`), `requiredAncestors`, `chromeSweep`. |
| `inventory` | The structural pass: `roots` (screen → `{ prototype, subject, measuredOn?, prototypePane?, subjectPane? }`) and optional `limits`; a root is one locator or a declared SET. |
| `inventoryExemptions` | Accepted structural divergences, key → reason. |
| `tolerances` | Optional; property → `{ px, reason }`, the ONE place exact equality is relaxed. |

A spec's own `waitForSelector` on a prototype screen root must pass `{ state: 'attached' }`: those roots are `display: contents`, so Playwright's default visible wait never resolves.
That code lives in the spec in the prototype directory, so nothing here can gate it.

A region declares property **groups** rather than properties, so adding a region cannot quietly record a narrower set than its siblings.
The groups are in `lib/schema.js`; a spec may extend or replace them.

### A locator is DATA, never an expression

A locator is a CSS selector string, or a list of **steps** from a closed vocabulary: `select`, `children`, `where`, `at`, `child`, `parent`, `sibling`.
`where` filters on `tag`, `text`, `rect`, `style`, `styleNot`, `has`, `childCount` and `leaf`, and an unknown key **fails** rather than filtering nothing.

```js
const rail = [
  { op: 'select', css: 'div.sc' },
  { op: 'where', rect: { minWidth: 301, maxWidth: 359, minLeft: 1151, minHeight: 301 } },
];
const pane = [...rail, { op: 'sibling', offset: -1 }];
```

Compose them in the spec, in **Node**, with whatever little builders read best; what crosses into the page is a list of plain objects.

They used to be JavaScript expressions handed across as source and reconstituted in the page with `new Function`, which SonarCloud rightly flags (`javascript:S1523`) — and the flag was pointing at something real rather than at a serialisation trick.
A fixture that can express any code can express a locator that does something other than locate, and nothing in the schema could tell the two apart.
Nothing crosses that boundary as text now: `page.evaluate` is handed real functions (`lib/page-runtime.js`), which is all it ever needed.

### Adding a screen

1. Add its name to `screens`.
2. Teach `navigate` how to reach it, and `subject.navigate` how to reach its counterpart.
3. Add its regions with `screen: '<name>'`, and their subject locators under `subject.locators`.
4. Add its root pair under `inventory.roots`.
5. Re-extract, then compare, then inventory.

Step 1 alone makes both gates **fail** until steps 3 and 4 are done, which is the point.

### A root is one locator, or a declared SET of them

The two documents do not always have one element covering the same ground.

A prototype screen root is routinely a `display: contents` wrapper over the whole screen — its
header band AND its body grid — while the product draws the header band, the content column and the
inspector rail as three siblings of a body grid that ALSO holds the navigation rail the prototype's
root excludes.
Neither the content column nor the body grid is the counterpart: one omits two thirds of the
prototype's ground and the other adds a rail it never drew.

So a root may be a set:

```js
subject: {
  parts: ['header.manager-header', 'main.manager-main', 'aside.manager-inspector'],
},
subjectPane: 'main.manager-main',
```

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- Each part is a locator like any other and is checked like one.
- **A part that resolves to nothing FAILS**, and the message names the part. A quietly shorter walk
  does not report itself: it reports every landmark under the missing part as one the subject draws
  nowhere, which is the exact false report the set exists to end.
- **A part INSIDE another part FAILS.** Nesting enumerates the overlap twice and closes the same
  card twice, so it surfaces as an EXTRA CARD the subject appears to draw twice — a finding about
  the spec wearing the shape of a finding about the product.
- **A set MUST declare its pane.** With no single root there is no box to take the card ratio from,
  so the classifier would use whichever part is listed first, and a header band and a content column
  are different widths. That is the silent re-calibration the declared pane already exists to end,
  and the order of a list is not a decision anybody made.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The measured cost of not having this: on one screen, 24 of 38 MISSING lines said "the subject draws
it nowhere" about landmarks — `add from catalogue`, `selected component`, `tags in effect`, `edit
system rules` — that were plainly on screen in the composite beside the log.
A false line is worse than a missing one, because a reader cannot tell it from a real one.

### A tolerance, declared per property, reported not suppressed

**A tolerance band on colours or lengths is the beginning of a gate that cannot fail**, and that
rule stands.
There is exactly one exception and it is a UNIT CONVERSION rather than a band on a decision: a
prototype writes absolute pixels and a product may write `rem` against a 16px root, so `0.72rem`
computes to `11.52px` against a reference `11.5px` and `0.53rem` to `8.496px` against `8.5px`.
Twenty-eight such lines in one round were sub-hundredth differences no reader can see, that no edit
can close without abandoning `rem`, and that every reviewer in turn re-derived as noise.

```js
export const tolerances = {
  fontSize: { px: 0.15, reason: 'UNIT CONVERSION, not drift. …' },
};
```

Four rules keep it from becoming the band the paragraph above refuses:

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- **There is no default.** A spec that declares none gets the exact-equality gate it had.
- **It is capped** at `MAX_TOLERANCE_PX` (0.5px, refused at the boundary), an order below the
  smallest step any published scale takes, so it cannot absorb a decision.
- **It is validated like an exemption**: the property must be one some group measures, and the
  reason must be at least 40 characters.
- **It is REPORTED.** Absorbed lines print in their own `ROUNDING (N)` block with each measured
  delta, so "these are unit conversion" stays a claim a reader can check rather than a silence.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Both values must be plain `px` lengths; a keyword, a colour or a multi-part value is never
rounding, whatever the property, because there is no delta to be under a tolerance.

### Recording an exemption

Some differences are intentional: a shared primitive the screen may not restyle, an explicit instruction that overrides the prototype, a value that is genuinely width-derived.
Add the property to that region's `exemptions` in the **fixture**, next to the measurement it suspends, with a written reason:

```json
"exemptions": {
  "width": "SHARED PRIMITIVE. The switch is the manager-wide `.fabricate-toggle` …"
}
```

The extractor **carries exemptions across a regeneration** rather than rewriting them.
The comparator refuses an exemption shorter than 40 characters and refuses one naming a property the region does not measure.

An exemption should be a constraint you hit, not a difference you chose to keep.

## A per-region value cannot see a RELATIONSHIP

**Every region on a screen can measure exactly right and still sit in the wrong place.**

An inset applied by an ancestor moves a whole subtree and changes none of the subtree's own computed values.
That is the defect this harness shipped: a tier list wrapped in a card shell with 12px of padding it should not have had.
The rows' padding was right, their gap was right, their border was right, and they sat 12px inside the card above them.

An **alignment group** states the relationship, and it is **derived, never declared**:

```js
export const alignments = [
  { name: 'roll-card-bodies', screen: 'roll', edges: ['left', 'right'],
    regions: ['roll-card-body', 'roll-tier-inset'] },
];
```

The extractor measures those regions' edges **in the prototype** and records which of them the prototype actually shares; the comparator asserts only those.
A group can therefore never demand an alignment the design does not draw, and it stops demanding one the moment the design stops.
Both members must be measured on the same screen — two boxes that were never on screen together share no edge — and the tolerance is half a pixel, which is the resolution of the question rather than a tolerance band on a value.

The alignable edges are `left`, `right` and `top`.
`top` is there because two cards drawn side by side in one grid row share one, and a row gap or a stray margin on one of the pair staggers the row while both cards measure exactly right.
`bottom` is deliberately absent: two cards in a row legitimately end at different heights because their CONTENT differs, so a shared bottom edge is a fact about the world's data rather than about the design.

A group cannot express a relationship between two DIFFERENT edges — a column's right edge against a rail's left edge, say.
That is a distance rather than a shared edge, it is width-derived in a `1fr / rail` grid, and a width-derived value belongs in an exemption rather than in a number.
State the same claim on the one edge the two boxes do share: a rail and the content column beside it start level.

The report names both ends and the gap:

```text
[roll] alignment "roll-card-bodies".left: the prototype lines these up and the subject insets
  "roll-tier-inset" 12.0px from "roll-card-body" (roll-card-body 464.0, roll-tier-inset 476.0)
```

## The traps, stated as traps

Each of these has already cost a round.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- **Starting below the shell.** A harness that renders the panel under test, rather than the real ancestor chain, cannot see an inset that lives above it. The first version of this harness passed while 36px of stacked dead space was on screen, because the shell's padding and the grid's gap were not in the tree at all. Declare `subject.requiredAncestors`; the comparator fails when one is missing.
- **Comparing two transparent backgrounds.** Both sides often inherit their surface and report `rgba(0, 0, 0, 0)`, so the assertion passes on *any* background whatsoever. Set `effectiveBackground: true` and the harness walks to the nearest ancestor that actually paints.
- **A named-region list can only catch what someone named.** `subject.chromeSweep` is the complement: it reports every border, outline and scrollbar on the chrome selectors you list that paints a forbidden colour. It is what caught host chrome leaking a crimson scrollbar through a pane as two full-height rules.
- **A `display: contents` root has no box, and the card classifier needs one.** `isCard` asks whether an element spans most of its pane, and a prototype's screen root is routinely `display: contents` — no box, `clientWidth` 0, `getBoundingClientRect()` 0x0. The first version fell through to `|| 1`, so the ratio test was `>= 0.6px` on the prototype and `>= 707px` on the subject: **two classifiers wearing one name**, comparing their own disagreement. Every bordered, rounded list ROW on the mockup became a card the subject was "missing", and no card in a two-column grid was a card on either side. The classifier now walks to the first ancestor with a box, and a root with none anywhere above it is reported rather than defaulted. Walking up is not always enough: it reaches the app SHELL, which includes a side rail the subject's own root sits inside, so a spec whose root is rootless declares `prototypePane` / `subjectPane` — the box the ratio is taken from, as data, beside the root. A declared pane that resolves to nothing FAILS rather than falling back to the walk, because a silent re-calibration is the defect this whole entry is about.
- **A landmark nobody can SEE is not a landmark.** A mockup routinely carries a hidden branch of an alternative state, and a walk that reads a `display: none` subtree will demand the subject build a control the prototype does not draw. The classifier skips `display: none` and `visibility: hidden`, and deliberately does NOT skip the clip-path visually-hidden idiom, whose content is announced.
- **A heading is a heading.** A presentational test — weight and size — is all a styled-components prototype can offer, and it is exactly the assumption such a prototype invites. It is wrong about the subject: a card headed by an UPPERCASE MICRO-LABEL, which is this manager's own inspector convention, sits far below any size floor, so the card read as titleless, folded into its parent, and was reported MISSING while on screen. A real `h1`–`h6` counts as a title whatever it measures.
- **Measuring both sides cannot see one side's absence.** A region that is missing is either not in the map (nothing is asserted) or one line about a selector, and a region nobody named is invisible either way. `inventory.mjs` is the complement, and the section above states the rule it exists for.
- **A subject that is a mirror of the app cannot report what the app lacks.** Both passes point at the real app for exactly this reason; running either against a markup fixture is running it against its own author's beliefs.
- **A gate that covers two screens out of six reads as coverage.** The closed `screens` set, and the requirement that every screen owns at least one region, is what turns an unmeasured screen into a failure instead of a silence.
- **Every region right, the screen wrong.** A per-region comparison cannot express a relationship BETWEEN two regions, and an ancestor's inset changes no value inside the subtree it moves. `alignments` is the rule for that class; the section above states it.
- **A region resolved against the whole document.** The app under measurement is one window of a running product, and a document-wide `querySelector` will answer a region with a nav item or a neighbouring panel wearing the same class. Declare `subject.root`; every locator resolves inside it.
- **`column-gap: normal` IS zero** on a grid or flex container. That is the one normalisation `sameComputedValue` performs, and it is a CSS fact rather than a tolerance. Nothing else is normalised: a tolerance band on colours or lengths is the beginning of a gate that cannot fail.
- **Row gaps.** `columnGap` alone cannot see a stacking gutter, which is exactly where dead space hides. The `gap` group covers both axes.
- **Icon fonts.** An icon's weight and text-transform come from the icon font's own sheet, which the harness usually does not load, so recording them compares the harness to itself. Use the `glyph` group (colour and size only).
- **A hand-maintained mirror does not fail — it DRIFTS, and it can drift into modelling a component that was never broken.** That is the lesson this harness paid the most for. The retired markup fixture's `roll` screen modelled a card belonging to a component the screen under test does not even render, so the one component that WAS broken had no representation at all and the run was green about it. Keeping a mirror honest by hand is the part that fails; both passes measure the app now.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

## Proving the gate can fail

Before trusting a green run, perturb it and confirm it reds.
Worked controls, all currently passing:

| Perturbation | Expected report |
|--------------|-----------------|
| Delete every region of one screen | `screen "<name>" has no regions` |
| Shorten an exemption's reason | `an exemption needs a stated reason` |
| Exempt an unmeasured property | `exempts a property this region does not measure` |
| Break the real ancestor chain | `missing required ancestor "<selector>"` |
| Paint a chrome element a forbidden colour | `chrome sweep: … border-left` |
| Delete a shipped card from the real component | `MISSING CARD "<its title>"` |
| Give a screen no `inventory.roots` entry | `screen "<name>" has no inventory root on both sides` |
| Exempt a landmark the prototype does not draw | `names a landmark this prototype does not draw` |
| Give a locator step an op the vocabulary has no entry for | `a locator is data, never an expression` |
| Render an `unreachable` region after all | `is marked unreachable, but the app renders it now` |
| Point a subject locator at a hook nothing emits | `--assert-locators`: `matched nothing on screen "<name>"` |
| Declare a `prototypePane` that resolves to nothing | `inventory pane … resolved to nothing` |
| Enumerate a root with no box on it or any ancestor | `generates no box, and neither does any ancestor` |
| Declare a root SET with no pane | `a root SET must declare its pane` |
| Name a part no element answers | `resolved to nothing (one part of the declared root set)` |
| Declare a part inside another part | `declares a part INSIDE another part` |
| Declare a tolerance at or over the cap | `is at or over the 0.5px cap` |
| Declare a tolerance on a property no group measures | `no property group measures it` |
| Move a difference from 0.1px to 0.2px | it leaves `ROUNDING` and reports as `DRIFT` |
| Restore a card-contract class the studio strips padding with | `alignment "<name>".left: … insets "<region>" 12.0px from "<region>"` |

Two of these matter most, because each is a failure this harness was extended for.

**The card control**, worked by gating `CraftingCheckEditor`'s check-type card off: the pass went from reporting that card as matched to `MISSING CARD "Check type" … the subject has no card with that title`, and restoring it returned the run to its previous findings.

**The alignment control**, worked by reverting the same component's tier-list wrapper from `fabricate-card manager-checks-card` to the bare `fabricate-card` — the defect that motivated pointing this pass at the real app.
The run named it twice, in the region and in the relationship:

```text
[roll] roll-tier-card.paddingLeft: subject 12px !== prototype 0px
[roll] alignment "roll-card-bodies".left: the prototype lines these up and the subject insets
  "roll-tier-inset" 12.0px from "roll-card-body" (roll-card-body 464.0, roll-tier-inset 476.0)
```
