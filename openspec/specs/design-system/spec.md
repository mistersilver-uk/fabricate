# Design System

## Purpose

This capability is the canonical, normative record of Fabricate's shared UI design system: the token foundations every product surface draws from, the set of shared primitives that set is allowed to contain, the rules that route a new case to an existing primitive, and the recipes that compose those primitives into the app's screen archetypes.
It exists because a design system that lives only in prototypes drifts: the audit that produced this capability found 99 distinct button signatures, 79 icon-chip signatures, 75 field signatures, 70 card signatures and 55 kicker variants across the surfaces it swept.
`ui-visual-style` states the requirement that a repeated thing MUST be one shared primitive; this capability states what that set IS.

The set itself is ENUMERATED in `openspec/specs/design-system/library.html`, one primitive per `div.spec-head > h4` heading, each rendered at its canonical geometry.
That file is part of this capability rather than a companion to it: it is the same normative content with specimens attached, and it is the artifact to open when a written geometry needs to be seen rather than read.
The machine-readable half is `scripts/lib/designSystemPrimitives.json`, one row per SHIPPED primitive keyed on the implementation path a diff names.
`tests/design-system-coverage.test.js` reads both and fails when they describe different vocabularies.
`npm run lab` opens the Primitive Lab, a developer harness that renders this library with each catalogued drawing replaced by, or standing beside, the real component it names, derived from these same two artifacts rather than a third record of them; it is not normative.

Measured facts about the tree are written in the PAST TENSE with the commit they were measured on, because a measurement is true of a commit rather than for ever.
Target text is written as MUST or SHOULD.
A present-tense claim about what the code does is therefore a defect in this document whatever the code does, since nothing dates it and no reader can tell a fact that has expired from one that never held.
A measurement taken on a branch is dated to that branch commit, which a squash merge does not keep, so the docs pass that follows the merge re-labels it to the merge commit — the first SHA a reader can check it against.

### Corpus and authority

The design system's corpus is **this repository only** — every Fabricate-authored surface under `src/ui/`, and the Core prototypes that feed them.
Measured at the commit that states this: the GM manager, the player app, the three canvas interactables windows (the interactable browser, the interactable config sheet and the interactables manager), the roll-prompt dialog and the interaction-prompt toast.
The corpus is DERIVED rather than listed, and that distinction is what the earlier two-window sentence obscured: `collectStyleCorpus()` walks `['src','styles']` and no gate carries a directory list, so a window enters the corpus by existing.
Its debt therefore meets the ratchets from its first commit, and “not yet in the design system” is never true of a file under `src/` — a new surface is either compliant or carries a `ratchet-exempt` reason at each offending site, never outside, except that the look-alike and token-role gates accept no marker in a file absent at base.
The Economy module and the premium Downtime companion are separate products and are explicitly OUT of corpus, because a signature count weighted by a codebase this repository does not govern cannot justify a primitive in it.
A prototype whose implementation brief names a module other than Core is out of corpus, and a count derived from it MUST be re-derived before it is cited.

Precedence is fixed, highest first: the other capabilities under `openspec/specs/` and `DOMAIN.md`.
Then this capability's `target` text, the library specimen included.
Then an entry recorded `divergent`, with its reason and the issue that decided it.
Then a CI gate.
The order this replaces put a shipped component's own props ABOVE this capability, which made every divergence self-ratifying: a component that had drifted from its specimen became the specification by drifting, and the specimen it contradicted had no standing left to say so.
A CI gate is last rather than absent, because a gate is evidence about the tree and this capability is where the tree is told what to be; when the two disagree it is the gate that gets changed.
Where a primitive ships and its props differ from its specimen, the specimen is the TARGET and the entry's status says so; a proposal that drops a specified prop MUST state why in the same change, or it is an omission rather than a decision.

## Requirements

### Requirement: Dense result rows and compact rail pagination retain their meaning

The dense ListRow form MUST render a 22px Medallion, a 12px semibold sans name and an inline caller-formatted quantity, with space-2/space-3 padding, space-2 gap and 9px radius.
The caller owns entitlement, localization and actual-versus-preview meaning; a missing quantity MUST NOT be coerced to an award.
The supported read-only API is `name`, `art`, `icon`, `tint`, `quantity`, `detail`, `tone`, `muted` and the optional `trailing` snippet.
The opt-in `truncateName` form MUST keep name and detail on one ellipsized line, retaining their complete DOM text and title text; the default MUST continue wrapping.
The host MAY arrange dense rows in a four-column `minmax(0, 1fr)` grid without changing their 22px image/name/quantity anatomy.
ListRow MAY also draw a selectable form, at `density` dense or default and `layout` row or card.
Its `markSize` is a rung of the art ladder, 22, 26, 28, 30, 34 or 38, drawn by a literal Medallion size each, and any other value draws the 22px mark; `markSize` `0` MUST draw no mark, no leading wrapper and no gap and warn of nothing, a busy row keeping its spinner and `leading` still winning.
With `onOpen`, the row's content MUST be one native button holding phrasing content only and carrying `data-keyboard-focus`, and that button is pressed only while `selected` is given and true.
Without `onOpen`, a `selected` of true MUST draw the selected face on the row's own box and inset and write no `aria-pressed`; `current` writes `aria-current` and `busy` writes `aria-busy` and draws a spinning glyph in place of the mark, on the button with `onOpen` and on the root without it, and a busy button keeps its focus and refuses a press.
The button is named by any `leading` text, then the item's name, then each state the row shows only visually.
The row's `trailing` controls MUST sit beside the button, and block content sits in its `aside`, beneath it, outside it.
The `trailing` track MAY hold several controls, each a flex item at the row's gap on one line that never wraps, after the button in tab order and outside its name.
ListRow's `tone` is `neutral`, `positive`, `danger` or `accent`: each tint is a translucent wash with its own edge, `accent` the accent wash and edge, and it adds no text, so the row's own text MUST state what the tone means.
`<BrowseCard>` is merged into ListRow's `layout="card"`, which a browse card MUST render through.
A ListRow given none of the selectable form's props MUST draw the dense output unchanged; a read-only `selected`, `current` or `busy` adds only its face, attribute or glyph to it.
The selectable dense form's opt-in `inset="row"` MUST take the dense row's space-2/space-3 inset; the default keeps space-1/space-2, and the prop is inert at `density="default"`, at `layout="card"` and on a row that draws no selectable form.
The opt-in `frame="none"` MUST drop a dense row's own border, corner and fill and keep its inset, anatomy, ink and selected wash, `frame="flush"` MUST do the same without the row's side inset, and any other value MUST draw the boxed row.
The opt-in `detailAlign="end"` MUST hold a truncated row's detail at its trailing edge, at most 40% of the row, in the muted ink; the default keeps the 50% detail column.
The opt-in `selectionMark="bar"` MUST draw the 3px accent start bar on a `selected` row of a single-select list, read-only or pressed, and the default `'none'` and any other value MUST draw none, so every existing row draws as before.
The bar MUST sit on the row's inline-start edge, its right edge in a right-to-left list, and under forced colours MUST be drawn again as a 3px `Highlight` strip on that edge that moves nothing, because forced colours drop every shadow.
A mark without its tile is the `leading` slot's, which draws in place of the Medallion inside a wrapper that paints nothing, so no `markFrame` key is needed: a glyph there that takes the row's ink clears 3:1 on the row's fill, the selected and hover washes and each tone wash over the four page grounds in every palette.
The opt-in `bodyBasis="fill"` MUST give a selectable form's body `flex: 1 1 0`, so a reading set under the name wraps inside the body and the row's trailing figures stay on its first flex line; the default keeps `flex: 1 1 auto`.
The opt-in `frame="none"` draws a dense row with no border, radius or fill of its own, keeping its padding, anatomy and ink, for rows a caller frames as one list inside a flush `Well` and divides itself; a selected row keeps its selected wash, and it is inert at the default and card forms.
A `Well`'s opt-in `flush` drops its padding and keeps its border, radius and fill; both are unpublished.
ListRow is shipped; a browse list's loading and error forms are `ListState`'s, not the row's.
`ListRow` is published through `game.fabricate.api.ui` with only `name`, `detail`, `quantity`, `art`, `icon`, `tint`, `tone`, `muted`, `selected`, `disabled` and `onOpen`, which the seam calls with no argument, the `aside` content slot, the `leading`, `badges`, `meta` and `trailing` content slots, `markSize`, `density`, `layout`, `truncateName`, `detailAlign` and `frame`, `current` and `busy`, and `selectionMark`, as its group in `ui-extension-points` states.
ListRow draws every form in one root and its `aside` by one render tag, so the seam's `aside` element is never moved while it is requested; `leading`, `badges` and `meta` move with `onOpen` and `trailing` with the selectable form, as that group states.
HistoricalRunDetail and StageCard are the initial independent result-row callers.

Pagination's opt-in `density="compact"` presentation MUST keep the range, arrows and page-size control in one row while the range keeps at least 60px, shortening the range with an ellipsis first, and below that MUST wrap the page-size control, then the arrows, under the range, while retaining accessible page-position and page-size labels.
The default presentation and arithmetic MUST remain unchanged for callers that do not opt in.
Compact controls MUST retain at least 24px hit areas, and both landmarks MUST retain their caller-supplied names.
The page-size control is a `SegmentedControl` (SegmentedControl `inline` density in a compact pager), named by the visible "Per page" caption through `aria-labelledby` (the caption stays visible in a compact pager, where only the page-position label is visually hidden), and is not rendered when the sorted union of `pageSizeOptions` and `pageSize` holds fewer than two values.
The default pager's fill is `--fab-bg-1` on every route and caller and its footer stays square; a compact pager is transparent.
Pagination's region and navigation names, arrow names, Per page caption, and range and page-position templates are the caller's whenever it passes `ariaLabel`, `navLabel`, `previousLabel`, `nextLabel`, `perPageLabel`, `rangeTemplate` and `pageTemplate`; a caller that passes none draws Fabricate's copy, localized by the app root's localizer, and a tree mounted without one draws its English.
When an update disables or removes the arrow that holds focus, and focus has not moved elsewhere, the pager moves focus to its other arrow while that one is enabled, and otherwise to its checked page-size radio, while one is drawn, and it cancels a held Enter's repeats on the arrow or radio it moved focus to.
Pagination is published through `game.fabricate.api.ui`.
A pager given `landmarks="nav"` MUST leave its root `<section>` unnamed, so it is no region and its nav, named by `navLabel`, is its one landmark, and every other value draws both.
A pager given `ruled` `false` MUST draw no top rule, at either density, and only the literal `false` does; the default draws it.
A compact pager given `showPage` `true`, and only the literal, MUST draw its page-position label between the arrows while there is more than one page, and MUST take it back to its visually hidden form, still in the accessibility tree, under 400px of bar width (260px with no page-size control) before the range shortens; the default draws the label hidden, as before.
A non-blank `perPageAriaLabel` MUST name the page-size radiogroup in place of the caption, which stays drawn and whose words the published seam holds the name to containing.
Each default leaves Fabricate's own pagers unchanged, and `tests/components/pagination-landmarks-rendered.test.js` counts the landmarks and reads the names in Chromium.
Journal browse density uses the 38px search shell, named by `ariaLabel`, inline Select (the search and filter controls) and spacing tokens, and four default Active and four Finished entries still share the wide window's vertical budget.
RadioCardGroup's optional `density`, `card` by default, MAY be `compact`, any other value drawing `card`.
A compact group MUST draw each option as a row at least 28px and no more than 30px tall, radius 7, for an option that gives a label alone, so a group of single-word options takes a fraction of the card height, and every row keeps a pointer target of at least 24px.
RadioCardGroup's optional `optionBody(option)` snippet MAY render read-only consequence content such as dense ListRow results inside a choice; it MUST NOT introduce nested interactive controls.
RadioCardGroup's optional per-option `example` MAY draw a third line under the description, and its optional `badge` `{ label, tone }` MAY draw a Chip beside the title in the `positive`, `warning`, `info`, `danger`, `accent` or `secondary` tone, any other tone drawing `secondary`; the radio is described by its badge, description, example, reason and option body, and named by its title alone.
EditorTabs' optional `fill`, `false` by default, MUST draw the strip across its container with every tab an equal share of it, its content centred, and MUST NOT wrap it: a label wider than its share is cut with an ellipsis and carries its full text as a `title`, and the tab keeps its height, count and marks.
`fill` MUST change no key, role, id, accessible name, tab stop or key handling (`editor-tabs-fill-mounted.test.js`, `editor-tabs-fill-rendered.test.js`).
EditorTabs' optional per-tab `count`, a whole number from 0 to `Number.MAX_SAFE_INTEGER`, MUST draw as the Rail Marker Family's record count after the label (the bare mono numeral, `--fab-text-muted` on every tab), hidden from assistive technology, and MUST name its tab `<label>, <count>`, as "Factions, 2", through no lang key; zero is drawn, a large count is drawn in full, and any other value draws nothing.RadioCardGroup's `activation: 'manual'` MUST keep the arrow keys, Home and End to moving focus, choosing only on Space, Enter or a press, and draws no new face: the focused radio's 2px accent ring 2px clear and the chosen card's 4px radio edge, accent border and ground are different shapes, so focus is told from the choice without colour and under forced colours (`radio-card-group-manual-rendered.test.js`).
StageCard `io` groups MAY supply a `content` snippet in place of plain items so a future requirement group and its route/ladder output stay paired inside the stage.
Their default absent-snippet forms retain existing geometry and behavior.

### Requirement: A player-facing selectable list item renders through ListRow

A player-facing selectable list item (a run, an environment, a gathering task or event, a recipe, a component or an inventory item) MUST render through ListRow's selectable form, so its one native button, its pressed state, its name and its focus ring are the primitive's.
A choice among alternatives of one entity, such as a recipe's ingredient sets, is exempt and renders through RadioCardGroup.
A row that opens MAY say so with `chevron`, a hidden chevron at the end of its one button, which is a mark and not a control, so a press on it opens the row; a caller never puts a non-control in `trailing`, whose slot sits above the button and takes its own clicks.
The inventory grid's cards render through ListRow's card layout and keep Shift selection of several cards: the inspected card is the pressed one, and while a bulk selection is open each bulk-selected card is the pressed one instead.
A `ListRow`'s quantity and detail inherit its ink, `--fab-text-muted` at rest and `--fab-text-secondary` on the positive tone's success wash, the accent tone's accent wash and in its selected, hover and danger states, clearing 4.5:1 in all seven themes on the row's ground, the card layout's ground and those washes.

#### Scenario: A player app draws its own selectable control

- **WHEN** a player app template adds an element wearing `role="button"`, or writes its own `aria-pressed`, for a selectable list item
- **THEN** the ListRow adoption scan's census of those templates fails, naming the file
- **AND** the item renders through ListRow, its hooks on the row's root or its `openProps`

#### Scenario: A player Shift-selects an inventory card

- **WHEN** the player Shift-clicks an inventory card, or presses Shift+Enter or Shift+Space on it
- **THEN** the card joins or leaves the bulk selection and does not become the inspected card
- **AND** while the bulk selection is open, each bulk-selected card is pressed, and the inspected card is pressed only if it is bulk-selected too

### Requirement: A player-facing cross-reference list renders through XrefList

A cross-reference list is a read-only list that states which records a record relates to: what uses it, what produces it, what it is required for, who holds it or what contributes to it.
It is not import-export's stored cross-reference, which is a persisted reference between documents.
A list whose rows carry actions, or open a body in place, is not a cross-reference list.
A player-facing cross-reference list MUST render through `XrefList`, whose every row is `ListRow`'s dense row, or its selectable dense form for a row that opens, composed rather than restated.
`XrefList` names its list by its own visible `label`, drawn as a `Kicker`.
With zero items it draws the label and no list, and the caller owns the empty state and the pager beneath it.
Each item carries a name, a mark, an optional caller-formatted `quantity` and an optional caller-formatted `detail`.
A role or kind is `detail`, drawn at the row's trailing edge, and never `quantity`.
Both are text, so neither a multiple nor a role is carried by colour or position alone.
With `onOpen`, a row opens the item it names through `ListRow`'s one native button and is never pressed.
Without `onOpen`, or for an item carrying `opens: false`, the row is not a control.
Every row MUST stand one height whether it opens or not.
A cross-reference list has no remove and no reorder.
The player inventory inspector's Sources, Contributing, Used by, Required for and Produced by sections are its first callers.
With too few importers to qualify, `XrefList` is recorded as a non-member on the `LogList` precedent.
The manager's cross-reference lists are adoption debt.

#### Scenario: A list mixes rows that open with rows that do not

- **WHEN** a tool's Required for lists a recipe and a gathering task
- **THEN** the recipe row is a button that opens that recipe, and the gathering row is no control
- **AND** both rows stand the same height

#### Scenario: A cross-reference list is empty

- **WHEN** a cross-reference section has no entries
- **THEN** its label renders and no list element does
- **AND** the caller's empty note follows it

#### Scenario: A read-only cross-reference list

- **WHEN** an `XrefList` is given no `onOpen`
- **THEN** no row renders a button

### Requirement: SegmentedControl takes already-localized option labels

`SegmentedControl` MUST take each option's `label` as an already-localized string and MUST NOT resolve a lang key itself: `label` is the segment's visible text and, in the icon-only form, its `title`.
An option is `{ value, label, ariaLabel?, icon?, variant?, disabled?, count? | badge?, validationTarget? }`, and no option carries `labelKey` or `fallback`.
The caller resolves each label where it builds its options, so an untranslated key still renders the caller's English fallback.
`SegmentedControl`'s import closure MUST reach no module outside its own file, and so no localization helper and no Foundry global, because the published-component seam refuses any closure that reads one; `ViewToggle`, which composes it, inherits that.
The shape follows `Select`'s `{ value, label }`.
`RadioCardGroup` takes its legend, hint, option labels and descriptions as final display text the caller resolves, with `localizeOptions` from `util/localizeOr.js` for an option list.
No option carries `labelKey`, `fallback`, `descKey` or `descFallback`, and the group takes no `legendKey` or `hintKey`, so its closure calls no `game.i18n`.
`EditorTabs` takes its tab labels, accessible-name overrides and descriptions and its strip's `ariaLabel` as final display text the caller resolves, with `localizeTabs` from `util/localizeOr.js` for a tab list; no tab carries `labelKey`, `ariaLabelKey` or `tooltipKey` and the strip takes no `ariaLabelKey`.
It localizes only the severity names it builds for a Validation tab, through the `APP_LOCALIZER` context, so a tree mounted with none draws their English and calls no `game.i18n`.
`SegmentedControl`'s radios share `groupName`, or a name unique to the mounted instance when the caller passes none, so two controls never uncheck each other and the arrow keys move within one control.
When `onChange` returns, `SegmentedControl` sets each radio's check from `value` inside the same `change`, so a change the caller declines leaves the check on `value`'s segment.
The `SegmentedControl` segment keeps its own ring, the 2px accent at a 2px offset drawn on the segment around its visually hidden radio, which the `tag` tone turns inward to a -2px offset.
An unselected `SegmentedControl` segment's label and badge ink `--fab-text-muted` on every density and tone, and clear 4.5:1 in all seven themes on its track's ground, or on `--fab-bg-1`, `--fab-bg-2` and `--fab-surface` where a tag track paints none.
`SegmentedControl` is published through `game.fabricate.api.ui`, and its published keys include its `tone` (`accent`, `accent-soft` or `info`), its `shape` (`pill`) and an option's `variant` (`info`).
The `info` tone fills the chosen segment solid `--fab-info` inked `--fab-on-info` and leaves the idle segments bare, as the `accent` tone does in the accent family, and clears 4.5:1 in all seven themes.
An option whose `variant` is `info` keeps its `--fab-info-soft` tint, `--fab-info-border` edge and `--fab-info-text` ink inside an `accent` or `accent-soft` track, so a track's tone never hides what choosing that one option means.
The published keys include the `compact` and `field` densities and an option's `title`: the `compact` and `field` tracks paint `--fab-bg-1` and clear the same 4.5:1 ink floors there, and a `title` is the segment's `data-tooltip-text` and the radio's accessible description, a hint that is never the radio's accessible name.
The published keys include `surface`, `size` and an option's `ariaLabel`: `surface: 'panel'` MUST fill the track with `--fab-bg-0` over every density's own fill and draw nothing in the `pill` shape or the `tag` tone, and its idle, hover and selected inks clear 4.5:1 there in all seven themes.
`size: 34` MUST draw a 34px border-box track whose segments stretch inside its padding, because the `compact` and `field` tracks draw 36 and the `inline` one 30.
And a non-blank option `ariaLabel` MUST be written as that radio's `aria-label` and MUST contain its `label` as one run of whole words, which the published seam refuses otherwise.

#### Scenario: A caller's key has no translation

- **WHEN** a caller builds an option from a key the active language lacks
- **THEN** the segment renders the caller's English fallback as its `label`

#### Scenario: The closure stays clear of Foundry

- **WHEN** the import closure of `SegmentedControl` or `ViewToggle` is computed
- **THEN** it holds no module outside those two components and reaches no Foundry global

#### Scenario: An icon-only segment

- **WHEN** `iconOnly` is set
- **THEN** each segment's `title` is its `label`
- **AND** the clipped label stays its accessible name

### Requirement: The selection checkbox is the one checkbox, labelled where its caller asks

`SelectionCheckbox` (`components/SelectionCheckbox.svelte`) is the shipped implementation of the library's `<Checkbox>` entry and the one checkbox primitive: a Svelte surface that draws a checkbox's box, a companion's through `game.fabricate.api.ui` included, MUST draw it through this component rather than a second one, and `StatusToggle`'s `checkbox` host is a switch drawn on a native checkbox, not a box.
A native checkbox in a Foundry dialog or menu written as an HTML string falls outside that rule, as the three in `ui/managerServices.js`, `bootstrap/socketRouter.js` and `config/playerCharacterTypesMenu.js` do.
Its `label` snippet draws visible text after the box inside its `label` wrapper, wrapping on 16px lines, 18px beside the 22px box, with the box centred on its first line; the `contents` and decorative forms ignore it, and a caller that passes none draws the markup that shipped before.
In the `label` wrapper an enabled empty box raises its edge to `--fab-text-muted` under the pointer, and a disabled box is drawn at half opacity.
The `SelectionCheckbox` box keeps its own ring, the 2px accent at a 2px offset drawn on the box around its visually hidden input.
A press reports the state it asks for through `onChange` and puts the input back on the `checked` and `indeterminate` its caller passed, so the input never states a state the box does not draw, and the caller's next props draw the change.
Under forced colours an unticked box MUST draw no glyph, because the forced text colour would otherwise ink the tick its default paint draws clear, and a ticked or mixed box MUST fill with `Highlight` and ink its glyph `HighlightText`.
A disabled box, keyed on its disabled input so the `contents` form takes it too, draws its edge in `GrayText` and fills with it when ticked or mixed, undimmed.
The glyph opts out of forced colours' backplate, which would paint it as a block.
And the ring keeps the forced text colour.
Over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven palettes the unticked edge MUST clear 3:1 against the compact box's ground and the larger boxes' fill, the ticked and mixed accent edge 3:1 against the ground, the tick on the accent fill and the dash on the soft fill 3:1, and the label, `--fab-text-secondary`, and the disabled label, `--fab-text-muted`, 4.5:1; `tests/components/selection-checkbox-contrast.test.js` holds them.
`BulkStagingInset`'s `check` rows draw their decorative box through it, so that box's empty edge is `--fab-control-outline` rather than the `--fab-border-strong` it drew by hand, which measured 1.64 to 2.21:1.
Its `tone` is `default` or `success`: a ticked `success` box that is not mixed MUST fill with `--fab-success` inside a `--fab-success-strong` edge and ink its tick `--fab-on-success`, at every density and in the labelled and the decorative form, an empty or mixed one drawing as `default`; the strong edge MUST clear 3:1 against the four grounds above and the tick 3:1 on the fill, which `tests/components/selection-checkbox-contrast.test.js` holds, and under forced colours it fills with `Highlight` as the accent box does.
Only a `decorative` that is exactly `true` draws the decorative form, and a companion draws it through `game.fabricate.api.ui` inside its own pressable row, which carries the name and the state the hidden box shows.

#### Scenario: A labelled checkbox

- **WHEN** a caller passes `label` beside the default `label` wrapper
- **THEN** the label draws after the box inside the wrapper, which is the pointer target, and names the input
- **AND** a caller that passes no label draws the wrapper, the input and the box alone

#### Scenario: A checkbox under forced colours

- **WHEN** forced colours are active
- **THEN** an unticked box draws its edge and no glyph, and a ticked or mixed one fills with `Highlight`

### Requirement: A list's arrangement switch renders through ViewToggle

A control that switches a browse list between its list and grid arrangements MUST render through `ViewToggle`, which is `SegmentedControl`'s icon-only form over a closed pair of options, composed rather than restated.
Its two options are `list` and `grid` and no third, because a third arrangement is a different screen rather than a third button; any value other than `grid` reads as `list`, which is the rule `LibraryShelf` applies to the same value, so the toggle and the arrangement it controls cannot disagree.
It holds no state of its own: the list around it owns the current arrangement, and `onChange` receives the chosen one.
Its glyphs are fixed, `fa-list` for list and `fa-table-cells-large` for grid, so every list's switch reads alike; a caller supplies the words, never the glyphs.
Each option renders a glyph alone, so each takes its accessible name from a required, already-localized label prop, `listLabel` and `gridLabel`, and the group takes its own from a required `ariaLabel`.
A caller's per-option hook rides `optionDataAttr` onto each option's clickable label, never onto its hidden radio.
The essence browser and the Crafting Action browser are its callers, so `ViewToggle` is a member of the primitive set.

#### Scenario: A GM switches the essence library to its grid

- **WHEN** a GM chooses the grid option of the essence browser's list and grid switch
- **THEN** `onChange` receives `grid` and the list renders its grid
- **AND** the switch shows grid as the one checked option

#### Scenario: The checked option is chosen again

- **WHEN** the GM chooses the option that is already checked
- **THEN** `onChange` is not called

#### Scenario: An arrangement outside the pair

- **WHEN** a `ViewToggle` is given a `view` that is neither `list` nor `grid`
- **THEN** the list option is the checked one

### Requirement: A position along an ordered set of named tiers renders through TierTrack

A screen that states where a record stands along an ordered set of named tiers MUST render through `TierTrack`.
Position decides which tiers are reached: every tier from the lowest up to the current one, whichever direction the caller lists them in.
A tier's valence colours only a reached tier's mark, the current tier's included, so an unreached tier can never read as reached; an absent valence reads positive, and a valence outside the closed set reads neutral.
The current tier carries `aria-current="step"` and a caller-supplied marker, visible in its column layout.
In its row layout its badge leads with a location-dot glyph.
In `row` and `column`, every other tier carries visually hidden reached or ahead text, so its state is never told by colour alone; in `bar` the state is each bar's value text.
`row` is the badge track, drawn through the shared `Chip`; `column` is the ladder whose rungs carry a figure and notes.
`bar` draws each tier as one `FillBar` over a caption reading its name and figure, side by side in equal columns: a reached tier's bar is full, the current tier's is filled to `progress` and an ahead tier's is empty, and the current tier's caption is bold.
A bar's tone follows the tier's valence, so a reached tier reads success, danger or neutral and an ahead tier neutral, and no accent fill is offered: a caller who wants another tone needs a new valence, not an override.
A caller colours a faction ladder by each tier's sign (`positive` above zero, `neutral` at zero, `negative` below), because an absent valence draws success.
Each bar is a `progressbar` named "name figure", whose value text is `currentLabel`, `reachedLabel` or `aheadLabel`, and the caption is hidden from assistive technology because the bar's name already says it; `hint` states the distance remaining.
A name that does not fit its column MUST wrap onto more lines and MUST NOT be cut off, at four tiers and at nine and at every width, breaking inside a word only where one is wider than the column, while the figure stays whole.
The columns are equal and none is narrower than 3.5rem, so a long ladder wraps onto a second row of tiers.
The caption's `title` reads the full name and figure, and a tier with no name is named by its figure.
Its props are `tiers`, each `{ id?, name, figure?, notes?, valence? }` in drawn order, `currentIndex`, `direction` (`ascending` or `descending`), `layout` (`row`, `column` or `bar`), `progress`, `hint`, and the required final-text labels `ariaLabel`, `currentLabel`, `reachedLabel` and `aheadLabel`.
`progress` runs 0 to 100 as `FillBar`'s `value` does, is read in `bar` alone, is clamped, and a value that is not a number reads 0; a caller passes 100 for the top tier, which has no next tier.
`valence` is `positive` (the default), `negative` or `neutral`.
An unknown `direction` or `layout` reads as `ascending` or `row`, and a `currentIndex` that is not an in-range integer reaches nothing.
It is stated, never operated: it has no event.
Its importer is the published-component seam's runtime adapter, through which the premium companion's player faction ladder draws it, so it is recorded as a non-member on the `LogList` and `XrefList` precedent.
A tier's valence restates what its name already says and is never the only carrier of it: it is drawn in colour alone and reaches no assistive technology, so a caller MUST NOT use valence to convey a standing its tier names do not state.

#### Scenario: A character stands on the middle rung of a descending ladder

- **WHEN** `TierTrack` is given five tiers, `direction: 'descending'` and `currentIndex: 2`
- **THEN** tiers 2 to 4 read reached, tier 2 carries `aria-current="step"` and the marker and keeps its valence, and tiers 0 and 1 carry no valence
- **AND** tiers 3 and 4 announce `reachedLabel`, and tiers 0 and 1 announce `aheadLabel`

#### Scenario: Nothing is reached yet

- **WHEN** `currentIndex` is `-1`, in either direction
- **THEN** no tier reads reached and none is current

#### Scenario: A faction's standing is drawn as bars

- **WHEN** `TierTrack` is given four tiers, `layout: 'bar'`, `currentIndex: 1` and `progress: 40`
- **THEN** the first bar is full, the second is filled to 40, and the third and fourth are empty
- **AND** each bar is named by its tier and announces `reachedLabel`, `currentLabel` or `aheadLabel`, and the second caption is bold

#### Scenario: A progress that is not a reading

- **WHEN** `progress` is `150`, `-30` or a string
- **THEN** the current tier's bar is full, empty and empty

### Requirement: A card whose whole head opens its body renders through Disclosure

`Disclosure` is the shared primitive for a card whose whole head is the one control that opens and closes its body, the library's `<Disclosure>`.
Its head MUST be one `<button type="button">` carrying `aria-expanded` and an `aria-controls` that names the body, inside a heading of level 2 to 6, level 3 by default, so the head is named by its own content and reached by heading navigation.
The head's content MUST hold nothing focusable, because a control inside a button cannot be reached or pressed on its own; the component refuses one by throwing to the nearest boundary, which for a published mount is a fault.
An optional `title` and `note` MUST draw as phrasing content inside the button, before any `head` content: the title in the type `Card` draws its title in, and the note under it in `--fab-text-secondary`, which clears 4.5:1 on the head's hover fill where `--fab-text-muted` does not; a note is drawn only with a title.
The button's name MUST be the title and then the `head` content, in that order, and a drawn note MUST be left out of the button's and the heading's names and be the button's `aria-describedby` description, by an id unique to each mount; without a note the button carries no `aria-describedby`.
The body MUST stay in the DOM while closed, under the `hidden` attribute, so what it holds keeps its state, and it leaves the tab order and the accessibility tree with it; it is no region landmark, because a page of many cards would otherwise carry a landmark for each.
The open state is the caller's: a press reports the state asked for and draws nothing until the caller passes it.
Its disabled head MUST be `aria-disabled="true"`, never natively disabled, so a head that holds focus keeps it and keeps its Tab stop, and a press there asks for nothing.
Open and closed MUST differ by the chevron's direction and never by colour alone, the chevron turning at once, so nothing moves under either motion setting, and drawn in system colours under forced colours, and the head's keyboard ring is the window's 2px accent ring drawn inside the card's edge, apart from its 1px edge.
At the default `card` density its box is the card's, radius 11 and a 1px `--fab-border` edge on `--fab-bg-2`, and its head is at least 38px tall.
Its optional `density`, `card` by default, MAY be `compact`, any other value drawing `card`.
A compact Disclosure MUST draw only its head as a box, radius 7 on `--fab-bg-2` with a 1px `--fab-border` edge, inset 4 by 12 and at least 28px tall, its title in the body font at 12.5px 600 in place of the serif card title, and its body 4px below with no inset and no rule, so a caller's rows sit flush at the list's full width.
A card Disclosure held in a compact body MUST keep the card's own drawing.
A compact head MUST keep the chevron, the heading, the keyboard ring and the `aria-*` contract of the card.
Its importer is the published-component seam's runtime adapter, through which the premium companion's faction card draws it, so it is recorded as a non-member on the `TierTrack` precedent; the in-app whole-header rows that "An ordered row opens in place to its editing body" names still draw their own header, and moving one onto it is a later change.

#### Scenario: A compact head over flush rows

- **WHEN** a Disclosure is drawn at the `compact` density
- **THEN** its head is a bar between 28px and 30px tall, its rows are as wide as the Disclosure, and a card Disclosure held in its body still draws as a card

#### Scenario: A closed card keeps what its body holds

- **WHEN** a companion types into a field in an open `Disclosure`'s body and then passes `open: false` and `open: true` again
- **THEN** the body is hidden and shown again around the same field, which still holds the typed value

#### Scenario: A titled card keeps its head slot

- **WHEN** a companion mounts a `Disclosure` with a `title`, a `note` and a `head` slot holding a chip
- **THEN** the button draws the title, the note under it and then the chip
- **AND** its accessible name is the title and then the chip's text, and its description is the note

#### Scenario: A focusable element in the head is refused

- **WHEN** a companion draws a `<button>` inside a published `Disclosure`'s `head` slot
- **THEN** the mount faults, its `onFault` is told with a `TypeError` naming the `button`, and `target` is left empty

### Requirement: A parent-and-child hierarchy compared down columns renders through TreeTable

A screen whose rows nest, two or three levels deep, and are compared down the same columns MUST render through `TreeTable`, the library's `<TreeTable>`, whose one implementation is `src/ui/svelte/components/TreeTable.svelte`.
It MUST be a `role="treegrid"` named by its required `ariaLabel`, its rows `role="row"` and its tree cell `role="rowheader"`.
Each row MUST carry `aria-level`, 1 to 3, with `aria-posinset` and `aria-setsize` among its siblings, and a row with children MUST carry `aria-expanded`.
A row is level 2 only when its `parentId` names a row that has no parent of its own; any other row, an orphan or a grandchild included, draws at level 1, so the tree never reaches a third level unless `depth` is 3.
At `depth` 3 a row whose `parentId` names a level-2 row draws after it at level 3, and a level-2 row with children opens and closes as a parent does, its chevron set in by the 11px child indent and each grandchild's glyph 11px in from its parent's.
A three-level table draws no guide lines and offers no reorder, because a guide that crosses a grandchild and a move across three levels have no rule.
A row's `img` draws its picture on a 30px tile, a rung of the art ladder, in place of its glyph, and its `sub` on a second line under its label, for a row that names an item by its picture, so the row grows past 30px to hold both.
A row with a picture and no children has no chevron, so it takes no chevron track and steps in only by its level's indent.
Ticked, such a row is a chosen card: it takes `--fab-surface-active` behind a 1px `--fab-accent-border` edge, as a selected row's ground and edge, and never the 3px bar, and keeps them under the pointer.
Its second line inks `--fab-text-secondary`, clearing 4.5:1 on the ticked and hover grounds in all seven themes.
A checked row's state is its box's: the check column's native checkbox carries it, named by the column's `checkLabel` and the row's label, because `role="row"` takes no `aria-checked`.
A row in `mixedIds` draws its box part-ticked through the checkbox's native indeterminate state, for a parent with some of its children checked, and a press on it asks for checked.
In a checkable table with no `onSelectRow`, a press anywhere on a row but its chevron checks it, and so does Enter, so the whole row is the box's target; it takes the pointer cursor and lights on hover in `--fab-surface-raised`, under text in `--fab-text` and `--fab-text-secondary`.
A locked row MUST say it is locked in text, `lockedLabel`, beside its lock glyph and in its tooltip, never by the glyph alone.
A `checkLocked` row's box MUST draw checked and disabled whatever `checkedIds` holds, so assistive technology reads it as unavailable, and neither a press on it nor Space on its row reports `onCheck`.
A parent states its number of children in a row chip, from `childCountTemplate`, and a child draws a guide line down from its parent's chevron that the last child closes, unless `guides` is false.
A child's glyph and name MUST start 11px, half a glyph tile, in from its parent's, with or without guides, and a top-level leaf's in line with a parent's; the flat list a `filtered` search draws has no indent.
The rows keep one tab stop, on the selected row while it shows, else the first: Up and Down move between rows, Home and End reach the first and the last, Right opens a closed parent or moves to the first child of an open one, Left closes an open parent or moves from a child to its parent, Space checks and Enter selects.
A key aimed at a control inside a row is that control's, and an arrow on a row never scrolls the page.
Opening and closing report through `onToggle(id, expanded)`, the table keeping the state it was asked for until `expandedIds` is passed again; the check reports through `onCheck(id, checked)` and selection through `onSelectRow(id)`, and the caller passes `checkedIds` and `selectedKey` back.
A press on a box or a chevron never selects its row.
Its frame, heading line, column header and selected row are the `DataTable`'s, a 3px accent bar marking the selected row, and its rows are 38px, 30px compact.
A column's `hideBelow`, 480, 640, 900 or 1024, MUST stop drawing the column, its header and its track while the box the table scrolls in is narrower than the rung, with `DataTable`'s rungs and meaning.
The tree column and the first column are never hidden, and any other `hideBelow` value is no rung.
A `chip` cell takes one chip or an array of them, drawn by `DataTable`'s chip run, so a run wraps in its track and the row grows past its 38px to hold it.
A hidden column leaves the accessibility tree and the grid together, so the header and every row keep the same tracks.
A parent's child count chip is drawn whole or not at all, and is not drawn where the tree cell is under 200px wide.
The tree column's track is never under 152px, enough for a child's indent, glyph and a readable name beside the check track, so at the narrowest widths the other columns keep their widths and the table scrolls sideways.
A compact table's check track is 28px and its tree column's floor 96px, so it fits a side column 220px wide.
A `frame="plain"` table MUST draw no border, ground or row rules, sitting on its container's ground with each row's hover and focus ring at a 7px corner.
It MUST keep its column header in the accessibility tree while not drawing it, and draw no child count chip.
It MUST give each row's label its full text as a tooltip, so a name the column clips can still be read.
Any other `frame` draws the default.
A figure column's `cellLabel` may be a function of the value and the row, whose answer is read in place of the drawn figure, which is hidden from assistive technology.
The search slot is never narrower than the search field's own 180px, or the head line's width when that is less, so the count and actions wrap beneath the field and are never drawn over it.
Reorder is offered only for unlocked rows of a `reorderable` table, by pointer grip or by Alt with an arrow, and each move is announced through a polite live region by the shared reorder sentence.
The grip leads every row before its chevron, gutter or indent, 14px wide, set in 2px from the tree cell's inset and 2px before the chevron's track, a locked row keeping its empty track; it widens the lead, so each level's glyphs stay in one column and a child's guide still hangs from its parent's chevron.
The grip is hidden from assistive technology and names itself by tooltip only, from `gripLabel`, "Drag to move" by default.
A move MUST be reported as `onReorder(id, parentId, index)` and never applied by the component: a keyboard move's focus follows its row once the caller's update draws it there, and only then is it announced.
Alt with Up or Down steps a row among its siblings; a cross-level move is offered only with `reparent`, Alt with Left taking a child to the top level after its parent and Alt with Right filing a top-level row last under the one above it.
A drag selects its row and drops it beside a row, into a top-level row, or on the top-level zones drawn over the column header and under the last row while the dragged row may end the top level.
While a top-level row that may not end the top level is dragged, the header zone MUST still draw, refused in subtle ink with its dashed border and no info fill, taking no drop and saying so in `topRefusedLabel`; the header zone's own words are `topDropHeadLabel` and the tail's `topDropLabel`.
With `reparent`, a drop over a child row's check column or grip track takes the dragged row out to the top level after that child's parent, marked under the parent's last child.
A row with children drops only at level 1.
A `leaf` row is never a parent: no drop and no Alt with Right files a row under it, a drop over its middle landing beside it instead, and it takes no children; it moves as any other row.
With `pinLocked`, a drop never lands before a locked sibling, and `index` counts only the unlocked siblings before it.
A locked row draws no grip and takes no move, and the table holds every Alt and arrow from the page while it is `reorderable`.
A non-blank `filtered` search MUST draw a flat list of the matching rows and every child of a matching parent, in tree order, with no chevron, guide or grip, each child's `sub` naming its parent so the row's name reads it.
Its importer is the published-component seam's runtime adapter, through which a companion draws it, so it is recorded as a non-member on the `TierTrack` precedent until a core caller exists.

#### Scenario: A parent opens from the keyboard

- **WHEN** focus is on a closed parent row and Right is pressed
- **THEN** `onToggle` is called once with the row's `id` and `true`, the row carries `aria-expanded="true"` and its children draw after it at `aria-level` 2

#### Scenario: A grandchild at depth 3

- **WHEN** a table given `depth` 3 holds a top-level row, a child under it and a row with an `img` under that child
- **THEN** the last row draws at `aria-level` 3 while both rows above it are open, with no guide line and no grip
- **AND** Left on it moves focus to the child, and it draws its picture in place of a glyph and its `sub` under its label

#### Scenario: A checked row is not selected

- **WHEN** a row's box is pressed in a table given `onSelectRow`
- **THEN** `onCheck` is called once with the row's `id` and the state asked for, and `onSelectRow` is not called

#### Scenario: A plain table in a side column

- **WHEN** a checkable table with no `onSelectRow` is given `frame="plain"` and a parent with children
- **THEN** it draws no border or ground, its column header is read but not drawn, and its parent draws no child count chip
- **AND** each label's tooltip is its full name, and Enter on a row reports `onCheck` as Space does

#### Scenario: A locked row

- **WHEN** a row is given `locked: true`
- **THEN** it draws the lock glyph and the `lockedLabel` text, which its accessible content reads
- **AND** in a `reorderable` table it draws no grip and Alt with an arrow reports no move

#### Scenario: A built-in row that is always chosen and has no children

- **WHEN** a row is given `locked`, `checkLocked` and `leaf` in a `reorderable` `reparent` table
- **THEN** its box draws checked and disabled, and its press and Space report no `onCheck`
- **AND** Alt with Right on the top-level row below it reports no move, and a drag over its middle draws no `into` mark

#### Scenario: A row is moved by keyboard

- **WHEN** focus is on an unlocked row of a `reorderable` table and Alt and Down is pressed
- **THEN** `onReorder` is called once with the row's `id`, its parent's `id` and its new `index`
- **AND** once the caller's update draws the row in its new place, focus is on it and the new position is announced

#### Scenario: A search draws a flat list

- **WHEN** `filtered` holds a word one parent's child matches
- **THEN** the child draws at `aria-level` 1 with no grip, and its `sub` names the parent

#### Scenario: A search keeps a matching parent's children

- **WHEN** `filtered` holds a word a parent's label matches and none of its children's do
- **THEN** the parent draws followed by every one of its children, in tree order, each at `aria-level` 1 with its `sub` naming the parent

#### Scenario: A row that already ends the top level is dragged

- **WHEN** the last top-level row is dragged by its grip
- **THEN** the header zone draws refused with the `topRefusedLabel` words, a dragover on it is not taken, and no zone draws under the last row
- **AND** a child dragged in a table without `reparent` draws no zone, keeping the column header

### Requirement: Compact Journal geometry is owned by the existing primitives

WorldClockChip MUST compose Chip's opt-in `presentation="clock"` around one baseline-aligned line of icon, label and value, centred inside a 28px border-box, 28px minimum height, radius 7, space-2 horizontal padding and gap.
Its info-family fill, border and ink MUST remain distinct from the single shared player-header surface behind it.
Its opt-in `tone="warning"` MUST draw the warning family's fill, border and ink, glyph, label and value alike, on the same geometry, and an empty `value` MUST draw no value.
Other Chip presentations MUST retain their default geometry.
Chip's `density="list"` MUST explicitly use the rendered library specimen's 1.6 line-height with 9px/600 type, 1px/space-2 padding and stadium radius: 18.4px bordered or 16.4px bare for a single text line.
The independently specified icon-only list square MUST remain 15px; the default density's line-height MUST remain 1.
Chip's `ariaLabel`, beside an `icon` with no label, MUST draw the icon-only square, `role="img"` under that name on a non-interactive host other than `li`, and write the name as its `data-tooltip-text`.
On a `button` or `a` host it MUST be the control's `aria-label`.
Beside a label on any other host it MUST hide the label from assistive technology and draw the name as visually hidden text, with no role and no change to the chip's layout, so the label MUST hold no control.
The square takes no focus and offers no target, so the 24px pointer-target floor does not bind it, and its tone MUST NOT be the only carrier of the state it shows, which its glyph and name carry.
Chip's `emphasis="dashed"` MUST dash the tone's edge, which forced colours keep, for a locked or provisional chip whose text or name also says that state.
Chip's `emphasis="plain"` MUST draw the tone's ink alone, with no visible edge and no fill: the edge turns transparent rather than going, so a plain chip stands each density's bordered height, 18.4px for one text line at `list`, and every published tone's ink and the default ink MUST clear 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette (`chip-plain-contrast.test.js`).
`plain` and `dashed` are alternatives, so a plain chip has no edge to dash; beside `struck` it keeps the label's line-through and draws neither `struck`'s dashed edge nor its fill.
`bare` is unchanged and keeps its fill.
IconButton's opt-in rungs `size="20"`, `size="22"`, `size="24"`, `size="26"` and `size="28"` MUST each own a square border-box of that side, both minimum dimensions, zero padding and a fixed flex-basis of that side; other callers retain their existing default or pager geometry.
The `20` and `22` rungs sit below the 24px pointer target floor (WCAG 2.2 §2.5.8), so each MUST widen its pointer target to 24 by 24 about its centre with an absolutely positioned `::before`, which moves no layout, and the keyboard ring stays on the drawn box.
The shared `Modal`'s close MUST be the 26px square, unfilled at radius 7 in `--fab-text-muted` ink with an 11px glyph, under a 60px header.
EmptyState's opt-in `fill` MUST stretch its border-box to the bounded host's full width and height with a zero minimum height while preserving its chosen variant's appearance and content, MUST keep that content centred in it, and is published through `game.fabricate.api.ui` as a `true` or `false` key.
The host owns that allocation and MUST NOT derive it from the current page's record count.

### Requirement: The primitive set is a closed, versioned vocabulary

The shared primitive set MUST be the set `openspec/specs/design-system/library.html` enumerates, one member per `div.spec-head > h4` heading, and a surface MUST reach for a member of it before writing a new component.
The library is where the vocabulary lives and this document is where its rules live; a requirement that pointed at an enumeration in neither file would bind a reader to a list nothing contains.
A member that has SHIPPED MUST also carry a row in `scripts/lib/designSystemPrimitives.json` naming its implementation path, which is what lets a diff be attributed to a primitive.
A member that has not shipped carries no row, because the manifest enumerates what ships and a row naming no file is a correspondence to nothing.
`tests/design-system-coverage.test.js` reads both artifacts and fails when a name is in one and not the other, in either direction.
`EditorValidationSurface` is the shipped implementation of the library's `<ValidationSummary>` entry, which includes `<ValidationList>`.
`NavSidebar` is the shipped implementation of the library's `<NavSidebar>` entry, and `<AppRail>` is its `icon` variant.
The library's `<Typeahead>` entry is shipped.
`ListRow` is the shipped implementation of the library's `<ListRow>` entry, and `<BrowseCard>` is its `layout="card"`, so the naming headings declare each name once.
The `<ListRow>` heading also names `<ListState>`, which is shipped.
`<Popover>` is shipped, under a heading of its own.
Adding a prop to the primitive that already owns a meaning takes precedence over introducing a second component that owns half of it.
`Chip` ships under `src/ui/svelte/components/` and is the vocabulary's one chip: `StatusPill`, `RunStatusPill`, `CraftingStatusBadge` and `QuantityTag` are RETIRED into it, and `CraftingThumb` and `CraftingEssenceThumb` are retired into the icon chip.
The two groups are disjoint — four pills into one chip, two thumbnails into one tile — and `Medallion` and `Avatar` are the shipped implementations of the library's `<IconChip>` and `<Avatar>` entries.
A chip names one state or category in a word or a few, never an explanation, and is never truncated: a count chip ("Issues: 3", "5 modifiers") and an identity chip (one condition, one tag) are allowed, each carrying one value, and a list of several values is drawn as one chip per value, with the explanation left to the inspector.
`Medallion` draws a numeral through its closed `text` of one to three code points, in the mono face at the rung's glyph size, in place of its art and glyph.
The numeral inks `--fab-text` on the slate tile and the tone's `-text` on a toned one, and `tint` and `ink` recolour the glyph alone and never reach it.
Both inks clear 4.5:1 in all seven palettes on the slate tile and over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and under a list row's selected fill, `--fab-surface-active`, over `--fab-bg-2` the `danger` numeral reads 4.39:1 in `hearth-herb`.
The numeral is hidden from assistive technology as the glyph is, so the number is said in words beside the tile.
`Medallion`'s `ink` takes `accent`, which inks the glyph alone in `--fab-accent-text`.

A candidate that decomposes entirely into existing members is a COMPOSITION and MUST NOT enter the set; it is recorded with the composition that replaces it so it is not re-proposed.
A candidate MUST have two or more independent callers to enter the set.
An independent caller is any other file under `src/` that imports the component by path, which is the reading a gate can decide and the one `scripts/lib/componentImporters.js` implements.
A primitive published through `game.fabricate.api.ui` is imported by the seam's runtime adapter, which binds its manifest `path`, and that import is one of its measured callers; its companion consumer is named in its row's `why`.
A candidate with fewer is recorded as ruled out WITH ITS CALLERS NAMED — or with the fact that it has none — so the absence is a decision rather than an oversight, and so a later reader can re-test the count rather than re-derive it.
That bar is measured over EVERY `.svelte` under `src/ui/svelte/` and not only over `src/ui/svelte/components/`, because nothing in this requirement turns on which directory a candidate sits in and a component under `apps/` can acquire many callers without anyone asking whether it belongs in the vocabulary — one has.
`tests/design-system-primitives.test.js` holds a register of every path outside `components/` that clears the bar and carries no manifest row, and a path leaves that register only by GAINING a row in one of the two manifest tables, so a component crossing the bar is a decision somebody has to record rather than a threshold nothing watches.
`environment/GatheringModifierEditor.svelte` is the worked example of that register doing its job: a composition reaching two independent callers is owed a manifest row and cannot be recorded as a non-member instead, so with the gathering task and gathering event inspector leaves as its callers, it is a manager-only row in the member table naming no library entry, because no specimen specifies a condition-and-character modifier editor.
`AppTitleBar` (`components/AppTitleBar.svelte`) is the shipped implementation of the library's `<AppTitleBar>` entry; its importer is `apps/manager/ManagerTitleBar.svelte`, the manager's call site, which composes the selected system's resolution summary from the shell's mode label, recipe count and system name, so it is recorded as a non-member on the `LogList`, `StageNav` and `XrefList` precedent.
The title bar (`AppTitleBar`) and the page header (`PageHeader`) are distinct entries.

Those recorded callers MUST be a structured field on the row rather than a sentence, and `tests/design-system-primitives.test.js` MUST assert the field EQUALS what the import graph measures.
"Re-test the count" is what the clause above asks for and what nothing did: the register's caller claims were prose for as long as it existed, and prose is not resolved by anything.
Measured when the field was introduced, two rows had reached the bar without moving — one of them saying so in its own text for two issues — a third named a real file that does not import it, and a fourth named a file that has never existed in the repository.
Every gate passed on all four.
So the count is asserted against the tree, the named callers are asserted to be the measured ones, a non-member that has reached two callers fails as a promotion it is owed, and a member that has fallen below two fails as a row that has stopped being true.
The prose beside the field MUST NOT state a caller count the field contradicts, and MUST name every caller the field records, because a correct field beside a stale sentence misleads exactly as far as the stale sentence reaches.

Members carry no such field, and the asymmetry is this requirement's: it obliges a candidate BELOW the bar to name its callers and obliges a member to nothing of the kind.
A member is held to the bar itself, measured the same way.
An exact caller list on a primitive with dozens of importers would make an unrelated new usage a manifest edit, and a register that must be edited to add a chip is a register that gets routed around.

#### Scenario: A recorded non-member acquires a second caller

- **WHEN** a component recorded as ruled out is imported by a second file under `src/`
- **THEN** the caller-count gate fails against the recorded row
- **AND** the row moves into the set with its own library adjudication, its own evidence derivation, and the manifest's table sizes recomputed

#### Scenario: A new surface needs a control the set already contains

- **WHEN** a surface needs a control whose meaning a set member already owns
- **THEN** the surface imports that member
- **AND** any behaviour it lacks is added as a prop on that member rather than as a second component

#### Scenario: A candidate decomposes into existing members

- **WHEN** a proposed primitive can be built from members already in the set with no new behaviour
- **THEN** it is recorded in the ruled-out register with the composition that replaces it
- **AND** it does not enter the set

### Requirement: Every entry carries a status

Every specimen in `openspec/specs/design-system/library.html` and every row of the shipped-member table in `scripts/lib/designSystemPrimitives.json` MUST carry a status drawn from a closed vocabulary, and a library block that specifies no primitive carries `prose` so the attribute is universal and its absence is always a defect rather than a category.
`target` means the entry is specified and the shipped component does not yet match it, or nothing ships at all.
`shipped` means the shipped component matches the specimen's API and geometry.
An entry whose specimen states no Svelte API therefore cannot read `shipped`, because a specimen that names no props gives nothing to match: it stays `target` until that API is written, and the library's "Entries without an API" migrations row is the record of every entry in that position.
`divergent` means the shipped component is deliberately kept different; such an entry MUST state why the component stays different, and only a maintainer decision may put one there.
A heading that names several primitives MUST declare a status PER NAME, so every member of the set carries exactly one, and the block's own value is the weakest of them — `divergent` if any name is, otherwise `target` if any name is, otherwise `shipped`.
The status is declared on the block rather than inside the heading, because a status written there would be read as part of the vocabulary the heading is: the census pins the text of the 20 prose headings verbatim, and the 52 naming headings are pinned instead by the rule that a naming heading is exactly the names it declares and nothing else, which is what keeps the status chip beside the heading rather than inside it.

Status is FIDELITY of the shipped API and geometry to the specimen, and it is a different axis from ADOPTION debt — how many call sites have converted onto a primitive — which the per-file deferral exemptions in the source-contract tests record.
An entry may be `shipped` while most of the tree still hand-rolls the thing it replaces, and an entry whose every caller is perfect may be `target` because the specimen names props nothing has built.
A single inline disagreement between a shipped component and its specimen puts that entry at `target`, and the library's planned-migrations table carries the row that says what the disagreement is and what it moves to.
That row is not a licence to leave the entry at `shipped`, and it is not `divergent` either, which is reserved for a decision that the component STAYS different.

A shipped-member row that names no library entry carries `target` by construction rather than by judgement: there is no specimen to measure it against, so the specimen it is owed is the target.
`tests/design-system-coverage.test.js` is the gate, and it fails on a missing status, on a value outside the vocabulary, on a name in a heading that carries no status of its own, on a manifest row whose status contradicts its specimen, and on a `divergent` entry that names no issue.
`tests/components/design-system-target-ratchet.test.js` holds the two `target` populations separately — the library's per-name statuses, keyed on the name, and the manifest's rows, keyed on the implementation path.
A change may not add a `target` name or manifest row relative to the base commit unless the site carries a `ratchet-exempt` reason; retiring one is reported and never required.
Where one line declares several names, as a multi-name `div.spec` or the "Entries without an API" row does, the reason exempts only the entries it names as `<Name>`.

#### Scenario: A child issue lands the implementation an entry specified

- **WHEN** a change makes a shipped component match its specimen's API and geometry
- **THEN** the same change flips both the specimen's status and its manifest row's status to `shipped`
- **AND** the coverage gate fails if it flips only one of the two

#### Scenario: A change makes a shipped component disagree with its specimen

- **WHEN** a change alters a component recorded `shipped` so that it no longer matches its specimen
- **THEN** the change flips the entry back to `target`, or records the disagreement as `divergent` with the issue that decided it
- **AND** the entry is not left at `shipped`, which would be a claim about the tree that nothing else in the repository can check

### Requirement: A shared primitive's class family is rooted at the primitive, not at an app

A primitive is shared by being importable, and it is USABLE only where the rules that paint it match.
A class family gated on an application root therefore yields a primitive that renders correctly on one screen and entirely unstyled on every other, and a portalled panel reaches for a host that does not exist outside that root at all.
So no rule on a class a shared primitive WRITES may be rooted at an application root, and a family that still is is NOT adoptable outside that root until it is re-rooted.
This is the same defect the area-scoped property rule below describes, arriving through a selector rather than through a custom property, and it fails the same way: silently, on the caller, with the owning screen still correct.

The root cannot simply be DELETED, and that is the part a reader will otherwise get wrong.
`styles/fabricate.css` is loaded page-wide into the Foundry document, so every selector in it must begin with `.fabricate` or it bleeds into other modules' sheets.
The replacement is therefore a `.fabricate-*` root that the PRIMITIVE ITSELF emits — one class on its own root element, and a second on any panel it portals out of that element, because a portalled node keeps its classes and loses its ancestors.
Choosing an existing app root, or a second ancestor picked for reach, is the same defect under a new name and MUST NOT be used.

Re-rooting this way is specificity-neutral by construction: one class replaces one class at the same position in the sheet, so nothing in the owning screen's cascade moves.
A rule whose ancestor chain names a CALLER's own container is exempt and stays where it is, because it can only ever match inside that caller's app and is reachable there whatever the primitive does.
An application root QUALIFIED BY AN ATTRIBUTE names such a container: `.fabricate-manager[data-manager-view="gathering-task-edit"] .fabricate-search.is-compact` selects one ROUTE of one application, which is a place the caller owns and the primitive cannot be rendered outside of, so it is exempt on the same basis as a named container class.
The boundary matters as much as the rule.
An attribute that qualifies anything ELSE — including a compound of the family's own roots, as in `.fabricate-button.fabricate-button[data-essence-sort-direction]` — states a variant of the PRIMITIVE rather than a place in a caller, earns no exemption, and is re-rooted with the rest of the family.
One further case belongs in this paragraph, and recording it does not widen the exemption.
A caller's own container is sometimes selected by an ATTRIBUTE that sits on THAT CONTAINER rather than on the application root, as in `.fabricate-manager [data-manager-tools-search] .fabricate-search`.
The prose above already covers such a rule — it can only ever match inside that caller's app — but the family compound then stands THIRD, so neither re-rooting form is available: a root at position one matches nothing, because the root sits on the family element, which is a descendant of the attributed one; and dropping the application root leaves the first compound with no namespace class at all.
The resolution is to name the caller's container by a class the caller writes ON THAT SAME ELEMENT, at the same rank and the same position, leaving the rule app-rooted and exempt.
That is not the "second ancestor picked for reach" this requirement forbids above: it is the SAME ancestor named a different way, and the change that does it MUST publish the measured match set of both forms.
Where the caller writes no such class, the rule is a named residue recorded with the change that retires the family.
A rule declared inside an `@container` block named for an application root is a residue of the same kind for a different reason: the container NAME is established by the application root itself, as `fabricate-manager` is by `.fabricate-manager`, so in a host that carries no such root there is no container to query and the rule cannot travel with the family however it is rooted.
A change that re-roots such a family names those rules and EXCLUDES them by count from the host-equality walk, so the walk is not read as covering them; `tests/components/re-rooted-controls-host-independence.test.js` holds both the walk and the exclusions.
The SECOND instance of that case is what makes it a rule rather than one change's episode, and it adds a discipline the first did not need.
Where a caller writes SEVERAL classes on that element, the change picks the NARROWEST one whose carriers it has MEASURED, and records the wider candidates it refused.
Naming a shared default instead of a per-site class widens the rule onto surfaces it has never painted, which is the same defect as picking a second ancestor for reach, arriving through a class rather than through a combinator.
The measurement of an alternative ancestor's carriers is TRANSITIVE, and stating that is what keeps it honest: a carrier's own file does not bound what its subtree renders, so the predicate walks that component's static import graph to its leaves before concluding that the descendant match set is unchanged.

How many namespace roots a primitive needs is a property of its PORTAL SHAPE rather than a count to copy.
A component that portals a panel out of its own root needs one class on each, because those two nodes end up in different subtrees; a component that portals nothing, or whose root element IS the panel it portals, needs one.
Where two components render one class family between them, the family's roots are the union of theirs, and a class both of them paint is written at both roots.
TWO ROOTS ON ONE ELEMENT is a third case, and it arises from composition rather than from portalling.
A primitive that renders THROUGH another primitive's root element writes its own root BESIDE the composed one, so a single element carries both: `RadioCardGroup` renders a `Field` as its fieldset, and that element carries `fabricate-field` and `fabricate-option-cards` together.
The two families must then be measurably DISJOINT, because the gate tells a namespace root from an application root BY NAME and by exact membership, so each root is an APPLICATION root to the other's entry and a rule naming both would be gated on both.
A change that creates such a pair publishes the measured count of selectors naming both classes, and asserts it as a standing invariant rather than leaving it as a property that happens to hold.

Every shared picker satisfies this requirement: `SearchablePopover` emits `fabricate-picker` and `fabricate-picker-popover`, `IconPicker` emits `fabricate-icon-picker` and `fabricate-icon-picker-popover`, `EssenceSourceSelector` emits `fabricate-source-picker` and `fabricate-source-picker-popover`, `Select` emits the `fabricate-select` family, `TintPickerButton` and `TintPicker` emit `fabricate-color-picker` and `fabricate-color-picker-popover` between them, and `TintSwatches`, which `TintPicker`'s inline layout renders, emits `fabricate-tint-swatches` and styles it in its own scoped block.

`Select` is the family that made three corollaries of this requirement explicit rather than incidental.

FIRST, a shared primitive's family belongs in the GLOBAL SHEET rather than in a scoped `<style>` block.
A Svelte-scoped rule compiles to two classes and is injected UNLAYERED against a sheet imported at `layer(modules)`, so it silently out-ranks every global rule at any specificity, and it is invisible to the gate that proves a family is not app-rooted — a primitive that hid its family there would be the one member of the set nobody can check.
Where a CALL SITE deliberately relies on that same mechanism to state its own per-site skin, the exception is recorded at the call site with its owner named, rather than left for a later reader to find as a defect.

SECOND, a family whose every class carries the `fabricate-` namespace prefix MUST declare every one of those classes as a namespace root in the gate's entry, because the gate tells a namespace root from an application root BY NAME and not by shape — every class it writes as a WHOLE TOKEN by name, and every class it composes by interpolation by PATTERN, because listing an interpolated rung as a literal reds the clause that proves a declared root is actually emitted.
Where such a family composes ANOTHER primitive's root markup, its mirrored fixture pairs name the INHERITED classes rather than its own; a self-referential pair is satisfied by construction and protects nothing.
A fixture written for such a pair therefore writes the composed ROOT with the composing element nested inside it, because the pair's anchor is the root class and not the inner control — a trigger written on its own matches none of the rules that paint it and measures the host's default while still naming the primitive.

THIRD, a primitive rooted OUTSIDE every application area MUST NOT read an area-scoped custom property, and where its design calls for one it writes the LITERAL that property is declared as.
Outside its area the property is undefined and the declaration silently falls back to inheritance; and rooting the rule inside the area to satisfy that gate re-introduces the app-rooting this requirement forbids, so the two constraints are jointly satisfiable only by the literal.
A literal written for this reason still takes a published ramp value for every OTHER axis it declares, so paying one gate does not open another — even where the shipped rule it replaces declared no value on that axis at all, in which case the resulting move is a real visual difference and is licensed as one rather than described as a no-op.

A caller MAY carry its OWN family on the primitive's elements through DECLARED CLASS PROPS, and the family is still rooted at a class the PRIMITIVE writes into the DOM, using the value the caller supplies.
The guarantee above is therefore unchanged, and the gate reads a declared class prop as EMISSION: what moved is which file holds the string, not whether it is rendered.
A declared class prop is checked against the component it is PASSED TO rather than the component that passes it, so a renamed prop on the primitive reds rather than leaving the gate reading a value the framework discards.
A class a caller hands over that way leaves the caller's own scoped `<style>` unable to reach it, and the failure is SILENT: Svelte stamps its scope hash onto the markup the caller writes and never onto the element the primitive renders, so the rule compiles, the class is on the element, and the two never meet.
The repair is a `:global(…)` selector CHAINED onto the caller's own scoped compound rather than written alone, so the rule keeps the specificity the scoped form had; `tests/components/manager-button-scoped-class-reach.test.js` holds the registry of primitives this applies to and fails a caller that moves a styled class onto one without it.
It fails two ways and neither names the cause — the rule is EMITTED with the hash appended and matches nothing, or it is PRUNED behind a bare `css_unused_selector` warning — and which one a caller gets is a property of the WHOLE file rather than of the class that moved: measured on Svelte 5.56.3, it is emitted-and-silent whenever that file also holds a regular element carrying a spread or an expression-valued `class`, so the silent mode is the one to assume and the caller's own style block is what to read rather than `lint:svelte:warnings`.
A DESCENDANT selector is wrapped WHOLE, because `:global(ancestor) .child` leaves `.child` as the only scoped compound and the rule silently gains a level of specificity.
A primitive that forwards a rest spread therefore declares `class` as a NAMED prop and writes the spread AFTER its own `class={…}`, because a rest key would REPLACE the family class outright and unstyle the control while every `data-*` selector kept resolving.
A primitive whose contract refuses `class` spreads its rest for hooks only and is carried in the convention gate's register; its call sites pass `data-*` names and nothing else.

The CASCADE forces a corollary.
A caller rule that must out-rank the primitive's own is deepened at the CALLER's own namespace roots.
It is never deepened by putting the primitive's root in front of the caller's class, which is an application root from the caller's point of view and is refused.
A PRIMITIVE-owned rule may DOUBLE the primitive's own root for the same purpose, because that root is its own.
The three most-imported controls satisfy it too: `Button` emits `fabricate-button`, `IconButton` emits `fabricate-icon-button`, and `Pagination` emits `fabricate-pagination`.
None of the three portals anything, so each needs one root, and each writes it on its own root element — for the two buttons as the leading literal of the `classes` array the component composes, for the pager inline on its root `<section>`.
Six more satisfy it: `Field` emits `fabricate-field`, `SearchField` emits `fabricate-search`, `FilterBar` emits `fabricate-filter-bar`, `InspectorCard` emits `fabricate-card`, `StatusToggle` emits `fabricate-toggle` and `ChanceSlider` emits `fabricate-slider`.
None of the six portals anything either, so each needs one root of its own; `SearchField`'s labelled form adds a second, stated below.
Three instruments sit over the shared fill leaf: `Meter` emits `fab-meter`, `BandedBar` emits `fab-banded-bar` and `StageBars` emits `fab-stage-bars`, each on its own root element; none portals anything, so each needs one root, and each family is scoped to its component as the leaf's own is.
The same issue adds the rule pair: `RuleRow` emits `fabricate-rule-row` on its own root and the rest of its `fabricate-rule-row-*` family beneath it, so the trigger card's head, body and sentence selectors that were rooted at `.fabricate-manager` under `manager-checks-trigger-*` are rooted at the classes it writes, and the card's frame stays the caller's class; `RuleSentence` emits `fabricate-rule-sentence`, which no selector styles.
The same issue adds `SetPicker`, which emits `fabricate-set-picker` on its own root and the rest of its `fabricate-set-picker-*` family beneath it and on the panel parts it hands `SearchablePopover`; it portals only through that primitive, whose two roots it keeps.
The same issue adds `Rail`, which emits `fab-rail` on its own `<section>` root and `fab-rail-label` on its kicker, both painted from its own scoped block.
The section rules it replaces were each scoped to one inspector, so no sheet selector moved, and the tool inspector, whose sections keep the card's rhythm, states it in a caller rule anchored on its own container.
No caller restyles the kicker.
The same issue adds `LogList`, which emits `fab-log-list` on its own root and the rest of its `fab-log-list-*` family beneath it, all painted from its own scoped block; the history row rules it replaces were scoped to the journal's own components, so no sheet selector moved.
The same issue adds `DataTable`, which emits `fabricate-data-table` on its own root and the rest of its `fabricate-data-table-*` family beneath it, rooted in the module sheet, and no column grid is rooted at `.fabricate-manager` under `manager-gathering-task-drop-*`; its table, head and rows double the root to clear core's element rules for tables.
The same issue gives `SearchField` a labelled form, which emits `fabricate-search-field` on the `Field` root it renders and keeps `fabricate-search` on the inner shell, while the bare form keeps `fabricate-search` on its own root; it portals nothing, so those two are its only roots.
`Typeahead` emits `fabricate-typeahead` on its field's root and `fabricate-typeahead-list`, `-option` and `-note` on the list it floats to the application root, rooted in the module sheet, so the suggestion rules rooted at `.fabricate-manager` under `manager-tag-suggestion(s)` are re-rooted at an unchanged (0,2,0); the roll-data chips are the expression field's tokens, and no rule is left under that class.
`XrefList` emits `fab-xref-list` on its own root, `fab-xref-list-label` on its label and `fab-xref-list-items` on its list, all painted from its own scoped block; its rows are `ListRow`'s, whose family it does not restate, and it portals nothing, so it needs one root.
`ViewToggle` writes no family of its own: its root is the `SegmentedControl` it composes, whose classes it does not restate, and it portals nothing.
`AppTitleBar`, a non-member, writes no root of its own: it keeps the `manager-titlebar` family and its `data-manager-titlebar` hooks, every rule of which is rooted at `.fabricate-manager`, so it is not adoptable outside the manager until that family is re-rooted, which no host asks for because the player window carries no premium signal; it portals nothing.
The expression field (`RollDataExpressionInput`, the library's `<ExprInput>`) sits in the shared directory, scoped `shared`, because the published seam's runtime adapter imports it and offers it to a companion's own roll formula field through `game.fabricate.api.ui`: it emits `fab-expr-input` on its input, `fab-expr-input-row` on the row beneath it, `fab-expr-input-tokens` on its token group and `fab-expr-input-token` on each token, all painted from its own scoped block.
It also emits `fab-expr-input-reading` on its reading, a class no rule paints, since the reading is drawn by `Chip`.
Its reading is `Chip`'s and each token is `Button`'s, whose families it does not restate: its one rule on a token reaches `Button`'s own classes through a chained `:global` selector and sets the token's shrink, width floor, height, corner, line height and face alone.
It writes no rule in the module sheet, wraps its input in nothing and portals nothing, so its input, its row and its status region are siblings in its caller's own column.
The requirement-row family sits in the shared directory, scoped `manager-only` on its member rows except `PickerRow`, `PickerRowAmount`, `KindAdder` and `ChoiceGroup`, which are scoped `shared` because the published seam's runtime adapter imports the row, the adder and the group and offers them to a companion through `game.fabricate.api.ui`, and the row draws its amount: `PickerRow` with its parts `PickerRowNameField`, `PickerRowAmount`, `PickerRowKindMenu` and `PickerRowRewardBody`, `ChoiceGroup` with `ChoiceGroupAwardHeader` and `PickerRowRangeCell`, `KindAdder`, and the modules they read, `pickerRowKinds.js`, `resultGroupEdits.js` and `resultRows.js`.
`PickerRow` writes its own namespace root, `fabricate-picker-row`, on its row and `fabricate-picker-row-panel` on its portaled suggestion list, and the rules of its `manager-recipe-option-*` family are rooted there with one class swapped for one class, so specificity is unchanged.
The amount's classes (`-controls`, `-invalid`, `-unit` and `-quantity`) are rooted at `fabricate-picker-row`, so a published row's amount draws under any Fabricate root, and each keeps a twin scoped to the two hosts that draw the amount outside a row, the choice group's award line, rooted at `fabricate-choice-group`, and an iterative counter's Start cell, rooted at `.fabricate-manager`; `-divider`'s twin and the formula input's are rooted at `fabricate-choice-group`, which the group's selection line draws outside a manager window, and the `or…` trigger's twin at `fabricate-picker-row`, so a published row with `allowAny` draws it under any Fabricate root, inside a group or bare.
The group's `Any one of` hint states the library's `.k-hint` face, 10.5px on a 1.5 line in the first of `--fab-text-muted` and `--fab-text-secondary` that clears 4.5:1 on `--fab-accent-soft` over each of the pane grounds `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, under `fabricate-choice-group` alone, so the manager and a companion's window draw it alike.
The group's `Any one of` pill is `Chip` at `tone="accent"` and `density="default"`, carrying its glyph, and states no face of its own.
`ChoiceGroup` writes its own namespace root, `fabricate-choice-group`, on its box and on its bare ingredient-side requirement, and the rules of its any-one-of box, member list, award header and range cell are rooted there with one class swapped for one class, so specificity is unchanged.
The rest of the `manager-recipe-*` family keeps its rules rooted at `.fabricate-manager` (the exceptions are the layout rules for `manager-recipe-award-repeats-words` in `ChoiceGroupAwardHeader`'s own scoped block, which are unrooted and travel with the component, and the query-aware create row, `fabricate-picker-footer-offer`, which is rooted at the picker's `.fabricate-picker-popover` namespace root because its panel portals out of the manager), so the whole family is not adoptable outside the manager until it is re-rooted, and that re-rooting is the change that would make its other rows shared; the move changes no emitted family class, no declaration and no rendered frame.
The requirement-row closure localizes through the `APP_LOCALIZER` context and reads no Foundry global.
`PickerRowAmount` and `KindAdder` have library entries of their own, so both rows read `shipped`, in the same family and the row's `shared` scope.
`PickerRow`, `KindAdder` and `RollDataExpressionInput` are published through `game.fabricate.api.ui` under a Fabricate root, with only the keys the ui-extension-points capability states; a published row's value is the row's own shape, `{ kind, id, level, tags, tagMatch, quantity, quantityFormula }`, which Fabricate's own editors map to the persisted model, and a published mount, which has no localizer, draws Fabricate's English words wherever the companion passes none of the row's or the adder's copy.
`PickerRowAmount` gains `formula`, `{ resolve, unresolvedLabel, tokens?, tokensLabel?, placeholder?, hint? }`, which supersedes `rollable`, and the Fixed | Formula toggle then draws for every kind; the second segment reads `FABRICATE.Admin.Manager.Recipe.AmountFormula` unless the caller passes `amount.rolledLabel`.
Under `formula` an absent `amount.min` or `amount.max` is unbounded and the stepper shows a stored number verbatim, so a stored 0 reads 0, where every other caller still shows an absent or non-positive amount as 1; a `null` amount is unset and reads "—", the stepper's `allowUnset` placeholder, and clearing the field writes `{ quantity: null }`.
Under `formula` the expression input keeps the 102px control and its placeholder may truncate, so `hint` carries the full example: muted text under the Formula input, inside the slot's controls, drawn only under Formula, and the input's `aria-describedby` after the reading.
The slot then draws one flex-wrapping root, `fab-picker-row-amount-formula`, its controls aligned to their top edge, so the hint and the invalid message each wrap on a line under the slot's controls on every host, and the writes stay `{ quantity }` and `{ quantityFormula }`; a caller that passes no `formula` renders the HTML it rendered before.
Because scope is MEASURED over the import graph and read transitively, a `manager-only` row stays honest exactly when every importer outside `src/ui/svelte/components/` that reaches it, directly or through a file in that directory, lies under `src/ui/svelte/apps/manager/`.
Nine primitives write no second family class on the element carrying their root: `manager-button`, `manager-icon-button`, `manager-search`, `manager-toolbar`, `manager-field`, `manager-inspector-card`, `manager-status-toggle`, `manager-pagination` and `manager-action-menu` are retired, and a rule that named one names the root in its place, doubling it where the root was already in the compound so specificity does not move.
`manager-modal` is retired too, a tenth token (root `fabricate-modal`, written by `Modal`); the retirement is of those ten exact tokens and family descendants remain.
`fab-manager-button` is retired on the same one-class-for-one-class rule, tripling the root where it was already doubled, and the header-action seam no longer writes it.
`tests/retired-manager-classes.test.js` holds that absence across `src/`, `styles/`, `tests/`, `scripts/` and `openspec/specs/`, bar the historical lines it lists, and asserts that each retiring primitive's template still writes its root.
All six named above are pure CAPABILITIES in the sense stated below, and that is measured rather than assumed: no importer of any of the six lies outside `src/ui/svelte/apps/manager/` and `src/ui/svelte/components/`, and the one `components/` chain that reaches a player application does not render one.
That is a measured FACT about where those importers happen to live, and it MUST NOT be read as a prohibition on an application root importing from `apps/manager/`.
The tree still contradicts such a prohibition: `apps/crafting/detail/ProgressiveStageBand.svelte` and `apps/inventory/bulk/InventoryBulkComplicationGroup.svelte` both import `apps/manager/ComplicationSummaryRow.svelte` and are reachable from the player application's root.
The absence of a prohibition is a fact about scope, not about the primitive's directory.
So an adoption whose primitive still lives in `apps/manager/` is deferred on SCOPE — the move into `components/` with a shared scope is the shape and the mechanism of the change that owns it, and it carries its own path-repair surface — never on reachability.
Exactly one member row scoped `shared` lives under `apps/manager/`: `ComplicationSummaryRow.svelte`.
`Modal.svelte`, which the player crafting application's roll prompt renders, lives in `components/`.
A second lives outside `components/`, under `apps/crafting/detail/`: `CheckEvidenceRows.svelte`, the executed check's evidence rows, which the crafting result box and the salvage summary both render, each row through the shared `FactRow`'s keyed `.k-fact` form.
`FactRow`'s keyed form takes a per-site `prose` prop for a value that is a sentence rather than a figure: the value sets in the inherited body face at 12px with tabular numerals and wraps by word, and every other keyed row keeps the atom's 13px mono, so the prop extends the one row rather than forking it.
`CheckEvidenceRows` passes it for a counting check's `Count`, `Pool` and `Result` rows.
Two more live under `apps/crafting/detail/`: `ProgressiveStageRow.svelte` and `ProgressiveStageBand.svelte`, the player progressive stage row's content and its complication band, which the crafting and salvage bodies both render inside `SortableList`.
Three live under `apps/journal/iterative/`: `ActionCard.svelte`, `AttemptTable.svelte` and `AttemptLedger.svelte`, an Iterative Attempt's action card, an iterative step's attempt table and one Iterative Attempt's check, paid and changed ledger, which the Journal's Workpiece view and the recipe editor's Preview both render.
`ActionCard` draws an action's materials in its aside, as chips or a `ChoiceOptionList`.
`ActionCard` draws a warning note for an action the character has no session to spend on, and a resting step's "{rest} until {when}" note.
The library's routing rule decides WHICH primitive an adoption wants; the deferral decides only WHEN the move happens, and the two answers are recorded separately.
The player application's `<Select size="inline">`s render with no `label`, `hint` or `error`, so `Select` computes `labelled` false and its `<Field as="label">` never renders.
That CHAIN, rather than the importer list alone, is what makes the new `.fabricate-field` floor and chrome unreachable in the player application today.
Five of the six are facts; the sixth, `ChanceSlider`, is recorded below.
`src/ui/svelte/apps/InteractableConfigRoot.svelte` imports `Field` and `StatusToggle` from `src/ui/svelte/components/` and renders four fields and three switches, and that importer path lies outside both `apps/manager/` and `components/` — which is the whole of what the claim asked for.
The same file discharges the CHAIN half as well, and the chain is what the two sentences above record as the reason the field family was unreachable rather than merely un-imported.
It renders eight `<Select>`s that each pass a `label`, so `labelled` computes TRUE and `Select`'s own `<Field as="label">` renders — putting the `.fabricate-field` box, its element-typed chrome and its focus pair on a screen through a component that never writes `Field` at its call site.
A family reached only through another primitive is reached, so the player-application chain above describes ONE application's shape rather than a property of the capability, and eight labelled selects in one window are the counter-case.
The sentence it qualifies still stands as written, because it is scoped to the PLAYER application, whose `<Select>`s are all unlabelled inline ones: the crafting browser's two filters, the inventory sort, the participation selector and the journal's sort, which renders twice, every one of which passes `ariaLabelledBy` at a caption its caller already draws rather than a `label`, so `labelled` computes false at all six and the `<Field as="label">` form still never renders there.
What the interactables config window changes is the corpus that statement is true of, not the statement.
The fifth phase discharged three more, and their importer paths are recorded because the claim is about where an importer lives rather than about how many there are.
`src/ui/svelte/apps/InteractableBrowserRoot.svelte` imports `SearchField` and `FilterBar` from `src/ui/svelte/components/` and renders the browser's search pill inside its filter bar; `src/ui/svelte/apps/interactables/InteractablesManagerRoot.svelte` imports `InspectorCard` from the same directory and renders the promote panel as one.
Both paths lie outside `apps/manager/` and `components/`, which is the whole of what the claim asked for.
`InspectorCard` moved to the second file rather than to the browser because the browser has no card-shaped surface: its rows are horizontal `<li>` children of a `<ul>`, and the primitive renders a `<section>` with no host prop, so converting them would have produced invalid list markup and lost the list semantics a screen reader announces.
One remains a claim.
`ChanceSlider` has no site in any of the three interactables windows, so it is not this change's to discharge and remains a capability that no player or interactables window renders.
Five more satisfy it: `EditorTabs` emits `fabricate-tabs`, `EditorValidationSurface` emits `fabricate-validation`, `RadioCardGroup` emits `fabricate-option-cards`, `ToggleCard` emits `fabricate-toggle-card` and `ItemDropZone` emits `fabricate-link-field`.
None of the five portals anything either, so each needs exactly one root, and each declares one `mirrored` fixture pair.
`EditorTabs` is a fact in the player application: `gathering/GatheringDetailTabs.svelte` and `inventory/InventoryComponentDetail.svelte` render it, and both lie outside `apps/manager/` and `components/`.
`RadioCardGroup` was already a fact there through `journal/StepDetails.svelte`.
`EditorValidationSurface`, `ToggleCard` and `ItemDropZone` remain capabilities, every importer of each still lying under `src/ui/svelte/apps/manager/`, and `ChanceSlider` remains a capability whose every importer lies there too; none has a player-application site to convert.
`SortableList` satisfies it, emitting `fabricate-sortable-list`; it portals nothing and needs one root, and it is the first entry here whose family was never application-rooted at all, so the gate is told by name that a class matching the family pattern is a namespace class.
It declares NO `mirrored` fixture pair, and that is measured rather than omitted: the only class a hand-written fixture of a converted list carries is `manager-checks-tier-row`, which `checks/CraftingCheckEditor.svelte` writes too, so a mirror keyed on it would demand that row class on rows this list does not render.
`PageHeader` satisfies it, emitting `fabricate-page-header` on its `<header>`: the box, the heading block, the eyebrow and the trail are rooted there, the box rule doubled to `.fabricate-page-header.fabricate-page-header` so it keeps the (0,2,0) it had under `.fabricate-manager`.
`manager-title` and `manager-subtitle` are outside its gated family, because the manager's rail and scoped cards spell them too, so their rules carry `.fabricate-page-header` beside `.fabricate-manager` rather than instead of it; it declares NO `mirrored` pair, because its root element carries no family class.
`tests/components/searchable-popover-area-scope.test.js` derives each class set from the components' own markup and fails when a rule a primitive owns is rooted at an application, is rooted at nothing, or names a root the component has stopped writing.
It reads a class another entry's namespace owns as that primitive's caller container — `.fabricate-pagination .fabricate-icon-button` is the pager's rule over the button it composes, not `IconButton`'s — unless the selector also names an application root no entry owns, such as `.fabricate-manager`, in which case the rule is the primitive's own and that root fails it.
For every other clause the other entry's class stays an application root by name.
It reads a composed class list as well as a written one, because a primitive that builds its classes in `<script>` writes no `class="…"` attribute at all and a markup-only extractor would report such a family clean while measuring nothing.
It reads a declared class MAP as well.
A family class a component chooses PER HOST lives in a frozen map in `<script>` rather than in the class array or in the markup, and a reader that stops at the array reports the family clean while rules naming that class stay application-rooted and unseen: `StatusToggle`'s `HOST_CLASSES` is what puts `manager-tool-setting-toggle` into the DOM, and the shipped rules name it.
The composed reader takes the array's FIRST literal, so a primitive's root belongs at the head of that array — a root written below the first interpolated member is a root the gate reports as unemitted while every re-rooted rule in the sheet goes on matching.
A third place a family class hides is the PROP DEFAULT, and it is the one a reader stopping at the array and the markup cannot see at all.
A family class a component takes as a PROP with a DEFAULT lives in that default: not in the class array, not in a class map, and not in the markup, because the markup writes only the interpolated binding.
`EditorTabs` is the shipped instance, with three vocabulary props whose defaults name most of its family's selectors — and a reader that stopped there would report the family clean while every one of those selectors stayed application-rooted and unseen.
The mechanical form is the FROZEN MAP the class-map reader already reads, so the DEFAULT is credited as emission with no new extractor.
That also draws the boundary the mechanism needs: a value a CALLER passes stays the caller's, never enters the primitive's written set, and its rules stay caller-owned — which is what keeps a per-site vocabulary such as a caller's own tab class out of the primitive's family until a change deliberately folds it in.

A re-rooted family is a CAPABILITY until a caller outside the original application uses it, and a capability nothing exercises is a claim rather than a fact.
`SearchablePopover` has such a caller: the player window's `ActorSelectTopBar` renders its actor picker through the primitive, which makes the player window the second application the family paints in and this requirement satisfied by a shipped surface rather than by a fixture.
The picker is therefore held to the geometry as well as the markup — its panel is portalled onto the player window's application frame and MUST land at its trigger there — because the rendered DOM is identical whether the portal lands or not, so no DOM assertion can tell a placed panel from a misplaced one.

The test for "exercised" is TRANSITIVE, and stating it is what counts each of the three re-rooted controls as exercised, `Button` through `SearchablePopover`'s trigger.
A primitive rendered by another primitive that a second application renders is exercised in that application, because the cascade reaches it there by the same route and knows nothing about which component wrote the markup.
`Button` is exercised TRANSITIVELY: every importer but one is under `src/ui/svelte/apps/manager/`, and that one is `components/SearchablePopover.svelte`, which renders it for a caller that passes `triggerButton` — the player window's `ActorSelectTopBar` does, so the actor trigger is a `Button` in the second application, and no importer outside the manager renders it directly.
`Pagination` is exercised DIRECTLY — some of its importers are player-app components — and `IconButton` is exercised both directly, by the journal history and the shopping list, and transitively, because `Pagination` renders two of them as its page arrows and those player components render that pager.
A capability that nothing exercises is still worth having, and is not debt: it is the state a primitive is in between being made portable and being carried somewhere, and the requirement is what keeps the two from being confused.

The player window is the second application for `EmptyState`, `Avatar` and `SegmentedControl`, and it deepens the `Medallion`, `Kicker`, `FillBar`, `Callout` and `Notice` adoptions that preceded it.
That makes a COROLLARY of the paragraph above explicit, because the census made it visible: a component wearing an application's class names may be exercised in a SECOND application when it SELF-PAINTS from its own scoped block, since the class names are a naming convention and the area binding is what the rules root at.
A docblock refusing such a caller is therefore a claim about the tree at the time it was written, and the change that adds the caller RESTATES it, in the commit that falsifies it, rather than leaving a refusal the tree has overturned.
`EmptyState` is the shipped instance, in both of the docblocks that refused the player app.
The same rule reaches a REASON as well as a refusal: a refusal standing on three grounds whose first two the tree has since falsified is restated to record which one survived, which is what `FabricateAppRoot`'s companion-fault strip did when it moved to a notice on the announcement ground alone.

What the adoption does NOT reach is stated with it, because a conversion issue that only reports its successes cannot be audited.
`SegmentedControl` and `Stepper` each end at a single player caller, below the membership bar: the only further candidates were refused on ARIA semantics and on content model respectively, and a bar that a change declines to clear on the merits is a measurement rather than a shortfall.

A COMPOSITION of existing members with many callers is the third outcome, and it is neither of the two the register already had.
It is not a primitive, because a candidate that decomposes entirely into existing members MUST NOT enter the set; and it is not a recordable non-member either, because that record caps a component at one caller.
Such a composition stays an unregistered shared component and carries a `ratchet-exempt` reason at the site, the head of its file, which is the register's answer for a screen-region composition rather than a gap in it.
That answer is PATH-CONDITIONAL and the condition is stated with it: it holds only while the file lives outside the primitive directory, so the same file moved inside it would demand a manifest row and a library specimen instead.

The corollary is that a component OUTSIDE the shared directory may keep an area-scoped family, and doing so is correct rather than debt.
Its markup cannot appear outside that area, so the ancestor is free, and unscoping it would spend specificity and widen the rule's blast radius for no reachable benefit.
`EnvironmentsBrowserView` keeps `.fabricate-manager`-rooted overlay rules on exactly that basis.
The CONVERSE belongs with it.
A recorded decision to LOCATE a component outside the shared directory rests on that area-scoping, so when a later change RE-ROOTS the family the component wears, it retires the premise of the location decision in the same commit.
The component then moves, rather than keeping a location whose stated reason no longer holds, and the docblock that recorded the premise is restated rather than left to contradict the tree.
`ToggleCard` recorded exactly that premise — that it wears classes styled only under `.fabricate-manager` and would render as an unstyled div anywhere else — and the change that rooted those classes at `fabricate-toggle-card` is the change that moved it.
A component may also be MOVED into the shared directory WITHOUT gaining a root of its own, when the family it writes is ANOTHER primitive's already-rooted one.
`ArmedDangerButton` is the worked case: it sits in the shared directory, and it renders `Button` at `role="danger"`, or at `role="primary"` in `accent` tone, so the `Button` entry roots every rule that paints it.
Giving such a component a root would create a class owning NO rule, which the gate's family and owned floors correctly refuse, and which is an application root BY NAME to the entry that does own them.
The ASYMMETRY belongs beside that corollary, because the two are related without being converse: one is about a component's LOCATION, the other about a family's OWNERSHIP AT SCALE despite partial primitive authorship.
A class family WRITTEN BY a shared primitive is still not the primitive's to root while hand-written callers carry the same family at scale.
`manager-availability-*` was the worked case: it was written by `ModifierPillSelect` and by manager views at further sites, none of them inside a `ModifierPillSelect`, so rooting those rules at a class only the primitive emits would have un-styled every one of them.
Such a family stays app-rooted, recorded with the change that converts the callers, until that change lands.
This example is RESOLVED: every site renders its destination primitive, and what is left is rooted at `fabricate-pill-select`, the class the primitive writes on its own root and nothing else in the tree does.
The deferral was discharged by retiring its premise rather than by arguing with it, which is the shape this rule expects — a family stops being app-rooted when the hand-written callers stop existing, never because the primitive's share of them grew.

The rule governs SELECTOR ROOTING and does not reach a bare-element baseline an area declares for itself.
A shared primitive nonetheless MUST NOT depend on one, for the same reason it must not read an area-scoped property: `.fabricate-manager input:not([type])` themes every free-text control in the manager, and a primitive relying on it renders Foundry's default chrome everywhere else.
Such a primitive declares that chrome on its own rule instead.

The two re-rooted button families do exactly that. `.fabricate-manager button, .fabricate-manager input, .fabricate-manager textarea { font: inherit }` has no player-app counterpart, so a button rooted at its own class and rendered outside the manager would fall to Foundry's default button font; the families therefore declare `font: inherit` on a rule of their own.
WHERE that rule is ROOTED is part of the requirement rather than a formatting choice, because a bare-element baseline is a FLOOR and not an override.
It is declared at the FAMILY ROOT ALONE — high enough to beat the user agent's own button font in a host that declares nothing, and deliberately too low to beat a caller's per-site rule on a class the primitive merely passes through.
Written at the family's own compound specificity it instead TIES every such rule and wins on source order against each one declared earlier in the sheet: so such a floor can silently delete a later rule, as the recipe row's `manager-recipe-lock` and `manager-recipe-edit` 0.68rem would be, rendering both glyphs 28.7% larger.
The FAMILY ROOT ALONE is the button families' form of a rule that generalises on RANK: a floor is written at the LOWEST specificity that reaches the control the family owns.
Where the family root IS the control, that is the root alone, (0,1,0) — `Button`, `IconButton` and `StatusToggle`.
Where the root is NOT the control, it is the family root PLUS the bare element the family owns, (0,1,1) — `Field`, `SearchField` and `ChanceSlider`, each of which roots a wrapper around an `input`, a `select` or a `textarea` that is the control it owns.
Both forms sit below a caller's per-site class rule at (0,2,0), which is the property the recipe-browser regression established, so the requirement is the SPECIFICITY BOUND and not the literal selector shape.
CONTENT follows from rank.
A floor at (0,1,1) TIES the area's own bare-element baseline rather than losing to it, so it declares ONLY declarations that baseline also declares — `font: inherit`, and nothing else.
Any declaration it carried that the baseline does not is a real move inside the area it ties, which is the opposite of a floor.
Chrome an area declares over an element-TYPED predicate is a SEPARATE rule that restates that predicate leg for leg at its own rank, and never a widened floor.
Written over `:is(input, select, textarea)`, `appearance` and `min-height` reach the radios, ranges, steppers and selects the area's own predicate deliberately excludes, and neither can be undone by a higher-specificity `height` or `appearance` rule further down.
POSITION is the third axis, and at (0,1,1) it is load-bearing in a way it is not at (0,1,0).
A floor that TIES every LATER same-rank rule in its area also beats each of them on source order, and `font` is a shorthand that resets `line-height` with the rest.
So the floor is declared at the first position from which no rule it did not previously beat now loses to it, which on this sheet is immediately below the area baseline: `.fabricate-manager textarea { line-height: 1.4 }` restates a `font` longhand at that same rank, further down, and the manager has no native select for an `@supports (appearance: base-select)` twin to style.
The `line-height` is not left to the shorthand either. `font` is a shorthand, so it resets line-height along with the rest — to the inherited value in the `inherit` form, to `normal` otherwise — and the block that declares `line-height: 1` is the MORE SPECIFIC of the two, so that block is what resolves in any engine and the ordering of the two is corroboration rather than the mechanism.
That is the (0,1,0) case, where the two ranks differ and specificity settles it.
Where the ranks TIE, position carries the same duty on its own, and the floor must be declared where no same-rank restatement of a `font` longhand is left below it.
`box-sizing` needed nothing, because that same block already declared it.

A family that owns a control declares NO SECOND floor for it when that control is already floored by a family CO-ROOTED on the same element.
`fabricate-option-cards` owns the radios it renders, and its root element IS the `fabricate-field` fieldset it composes, so `Field`'s (0,1,1) floor reaches every one of those radios in every host already.
A second floor there would restate the same property at the same rank rather than establish one, which is a duplicate declaration and not a floor.
The test is CO-ROOTING and not composition, and the difference is load-bearing: a primitive that merely renders another primitive as a CHILD gains nothing from this, because the composed family's root sits BELOW its own and its floor cannot reach the composing family's own controls.
A change refusing a floor on this ground proves it, by watching the control take the co-rooted family's face in a host that carries no application root at all.

The same argument owns the FOCUS RING, and it is the reason a ring is a primitive's business rather than an area's.
The module ring is a bare-element selector a Fabricate root declares for itself, so a re-rooted control keeps its paint and loses its ring the moment it renders in a host carrying no Fabricate root at all — a control that is styled and unfocusable-looking, which is worse than one that is neither.
`Button` and `IconButton` therefore declare their own `:focus-visible` ring, and `Pagination` declares one for the BUTTONS it contains only.
The chrome a primitive declares is the PAIR, not the repaint alone: a `:focus` rule that STRIPS the host's own focus treatment, and a `:focus-visible` rule that REPAINTS the primitive's, exactly as the module root pairs them and as CONTRIBUTING.md's rule states.
Foundry core paints every focused button with an outline and a glow of its own, and the module reset removes that only inside a Fabricate window; a primitive that declared the repaint alone would lay its ring OVER core's treatment in any host carrying no Fabricate root, rather than replacing it.
The module pair is (0,2,1) and a family pair is (0,2,0), so wherever a Fabricate root is an ancestor the module pair wins; because the declarations are copied from it verbatim, nothing moves, and what the family pair paints is the host that has no Fabricate root.
The strip half is declared ABOVE the repaint, because the two tie on specificity and a keyboard-focused control matches both.
Scoping that third one to buttons is load-bearing, and it now reads as history plus a standing rule: a form reaching a `<select>` would tie the module ring's own `select` member at equal specificity and decide that state by source order, and while the player app declared a ring of its own it would have deleted an INSET treatment that existed because an outset outline on a select is clipped by an overflow-clipped container.
A primitive declaring its own chrome must not, in doing so, displace an area's chrome for a control it does not own.
A family that ALREADY declares its own pair re-roots that pair IN PLACE, at unchanged specificity and unchanged declarations, rather than adding a second one at the family root.
`StatusToggle`'s pair is at (0,3,0) and its repaint carries a `box-shadow: none` the module repaint does not; both survive the re-root unchanged, and a second pair at the root would have been a new rule rather than the same rule moved.
`Field` is the second instance of the scoping rule the pager's buttons-only pair states above.
Its pair covers `input` and `textarea` and excludes `select`, and the exclusion holds because a `Field` hosts no native select.
Its floor and element chrome cover `input` and `textarea` alone, and a leg here would be family chrome for a control this primitive no longer hosts.
The STRIP half is declared on the element that can TAKE focus, which is not always the element the repaint paints.
A `:has()` ring on a non-focusable host pairs with a strip on the descendant control it watches: the checkbox host of `StatusToggle` paints its ring on the `label` through `:has()` and strips the host's own treatment on the transparent `input` inside it, so one pair spans two elements while strip-above-repaint still holds.

A re-rooted family that owns NO control of its own declares NEITHER a floor nor a pair, and stating that is what keeps the two rules above from being read as obligations on every family.
`FilterBar` and `InspectorCard` render `section`s whose controls are all the caller's, so chrome declared for them would displace an area's chrome for a control the primitive does not own — which the sentence above already forbids.
No rule rooted at the family reaches a caller's control either: a caller that lifts its own select to the 38px rung does so in a rule keyed on its own bar, beside the scoped catalogue's lead row.

The PAIR half of that sentence is a RULE rather than three case-by-case calls, and stating it that way is what stops a later change reading a refusal as an oversight.
A family declares a focus pair ONLY for a control it renders ITSELF.
The reason is not that there would be nothing to paint: a pair would be actively WRONG, because `<root> <element>:focus-visible` is (0,2,1) and OUT-RANKS a composed primitive's own `<root>:focus-visible` at (0,2,0), so it REPLACES that primitive's ring on every control the composing family contains.
`fabricate-link-field` is the measured instance — a pair there would have displaced `IconButton`'s ring on both of the link field's action buttons, and `fabricate-validation`'s would have done the same to the shared `Button` its row composes.
THE RANK ARITHMETIC IS NOT THE RULE, and a change refusing a pair must not generalise it.
`fabricate-toggle-card` composes a `StatusToggle` whose repaint is written at THREE classes, (0,3,0), so the hypothetical pair there would LOSE rather than displace — and the refusal still stands, on OWNERSHIP alone, because the one control that card contains belongs to another primitive either way.
A rank argument that happens to hold today would silently become false the day the composed primitive wrote its pair at two classes rather than three.
A change that refuses a pair therefore publishes the two ranks it measured and names the rules a pair would have met, so a reader can see which of the two cases it is.

A family that ALREADY declares its own pair is the second shape, and it re-roots that pair in place rather than gaining a new one.
`fabricate-option-cards` is the second instance after `StatusToggle`, and it adds a condition the first did not expose: its strip becomes RECOGNISABLE as a primitive focus strip only once the selector list it shared with a caller's own control has been SPLIT, because the recogniser reads one compound and a list is not that shape.
`fabricate-tabs` is the third shape and the simplest: it renders the `button`s it declares chrome for, so it gains both halves new.

A member row of the shared register RECORDS ITS SCOPE, and `manager-only` is a decision rather than an omission.
Every row carries `shared` or `manager-only`; a `manager-only` row states its reason, and where a named change would flip it, that change.
`ModifierPillSelect` is the shipped instance of both halves: it sits in the shared directory and is still `manager-only`, because the family it writes is hand-written by manager views at further sites and cannot be re-rooted while they do.
Scope is MEASURED against the import graph rather than read off the directory, and the difference is not academic: a component under an application's own directory that another application already imports cannot honestly be recorded as unable to leave, and the reading is TRANSITIVE, so a component reached only through a shared primitive another application renders is reached all the same.
Where the two disagree, the PATH is the debt and the scope is the fact.

State also what the field is NOT.
The gate that PROVES a family is not application-rooted keeps its own hand-authored entries, because a register row carries none of the family pattern, roots, anchors, floors or mirrored pairs such an entry needs, and a register-driven sweep would red on rows whose rooting has never been measured at all.
The register records the DECISION; the gate proves the ROOTING.
Conflating the two would make an unmeasured row look like a passing proof, which is worse than either artefact alone.
The two do meet at one place, and that place is asserted: a row whose family THIS PROGRAMME re-rooted carries `shared` and has an entry in that gate, so neither half can land without the other.
`TierTrack` is rooted at `fab-tier-track`; it portals nothing, and its row badges keep `Chip`'s own family.
`Disclosure` is rooted at `fabricate-disclosure` in the module sheet; it portals nothing, and its heading, head, content, chevron and body classes sit beneath that root.
`TreeTable` is rooted at `fabricate-tree-table` in the module sheet; it portals nothing, and its head line, header, row, cell, name, guide, grip and drop-zone classes sit beneath that root.

One measured instance was declined rather than shipped: relocating `Chip`'s `list` and `inspector` densities to caller context, because it would size a shared primitive's own geometry from an area scope; the densities stay in the primitive's own scoped block.

#### Scenario: A primitive is adopted by a second application

- **WHEN** a surface outside a primitive's original app imports that primitive
- **THEN** the primitive paints there without the caller restating its rules
- **AND** every rule it owns is rooted at a namespace class the primitive emits
- **AND** a panel it portals is measured landing at its trigger inside that application

#### Scenario: A component that cannot leave its area keeps that area's root

- **WHEN** a component lives under an application's own directory and its markup can only render inside that application
- **THEN** its class family stays rooted at that application root
- **AND** the family is not re-rooted at a namespace class, because nothing outside that root can reach the markup

#### Scenario: A family is still rooted at one app

- **WHEN** a caller outside that root proposes to adopt the primitive
- **THEN** the family is re-rooted first, in its own change
- **AND** the adoption is not landed on top of a family that only paints on one screen

#### Scenario: A shared primitive leaves the manager's directory

- **WHEN** a member row scoped `shared` moves into `src/ui/svelte/components/`
- **THEN** no file under `src/ui/svelte/components/` imports from `src/ui/svelte/apps/`
- **AND** the move changes no emitted class, no declaration and no rendered frame

#### Scenario: A member row records whether its component may leave the manager

- **WHEN** a component is a member of the shared vocabulary
- **THEN** its register row carries `shared` or `manager-only`
- **AND** a `manager-only` row states its reason, and names the change that would flip it where one exists
- **AND** the scope is measured against the import graph rather than read off the directory, so a component another application already renders cannot be recorded as unable to leave

### Requirement: A selector list that mixes ownership is split before either member is re-rooted

A rule may carry a SELECTOR LIST, and its members can differ in who owns them: one names a class the primitive writes and another names a class a caller writes.
Such a rule can be neither re-rooted whole, which would carry the caller's class into the primitive's namespace and un-style every site the caller renders, nor exempted whole, which would leave the primitive's own rules application-rooted and the family half-adoptable.
So a rule whose selector list mixes gate-owned and caller-owned members MUST be SPLIT into two adjacent rules at the original position, with byte-identical declarations, BEFORE either is re-rooted.

A selector list's specificity is per MEMBER rather than per rule, so the split preserves every member's rank exactly, and placing the two rules adjacently at the original position preserves every member's source order.
Nothing in the cascade can tell the split form from the list form, which is what makes it available under a bar that says no frame moves.

A split is a THIRD category beside a re-root and an exemption, and a change publishes it as one, with each split's before and after text and its per-member ranks.
A reader reconciling a family's counts otherwise cannot: a split adds a RULE without adding a selector, and where both members were already distinct keys it adds no key either, so a rule total moves while a selector total does not.
Two consequences follow, and they are recorded rather than left to be discovered.
A ledger keyed by a WHOLE selector list turns one row into two, adding nothing and changing no declaration.
And a duplicate-selector lint configured to skip list members begins comparing a member that has become a sole selector, which surfaces authoring duplication that already existed; the answer is to record it, not to merge the rules, because merging moves a declaration through the cascade to satisfy a lint message.

#### Scenario: A rule's selector list mixes a primitive's class with a caller's

- **WHEN** a change re-roots a family and one of its rules lists a member naming a class the primitive does not write
- **THEN** the rule is split into two adjacent rules at its original position with byte-identical declarations
- **AND** only the gate-owned rule is re-rooted, while the caller-owned one stays application-rooted
- **AND** the change publishes the split with both members' ranks, as a split rather than as a re-root or an exemption

### Requirement: A cross-cutting utility or skin is declared once, at the module root

A class that carries no meaning beyond a repeated declaration set — visually-hidden, truncation, a column stack, a wrapping cluster — is a UTILITY.
A utility MUST be declared ONCE and rooted at `.fabricate`, the class every Fabricate application root emits, never once per application root; its callers carry it in markup.
A published component restates the visually hidden declaration set in its own scoped stylesheet, recorded with the reason that it renders under a companion's ancestor, so the `.fabricate` ancestor is not guaranteed (`ui-extension-points` § Ownership, strings and theme); `TierTrack`'s `.fab-tier-track-hidden` is the first.
`Meter`'s `.fab-meter-hidden` is the next.
A published component Fabricate draws under the standalone style root does not restate it, because that element carries `.fabricate`.

The Foundry-core focus reset and its paired `:focus-visible` ring follow the same rooting rule WITHOUT A MARKUP CLASS, as a root-scoped element-selector rule on `.fabricate` itself.
They are not a class and no element gains a class attribute for them; conflating the two mechanisms would imply markup edits the reset does not need.
BOTH HALVES are held to that rooting, not the reset alone: a per-area copy of the RING half reaches the same elements at the same rank as the module ring, so which one paints is decided by source order rather than by anything a reader of either block can see.

A SKIN is a utility whose declaration set is a shared visual treatment the design system already names — a border, a radius and a fill at published rungs — rather than a layout mechanic.
A skin is rooted at `.fabricate` exactly as any other utility, and it is a shared treatment rather than a rename only where TWO OR MORE blocks already carry its exact values on every property it declares.
A skin with fewer than two such blocks MUST NOT be declared; the candidate blocks are recorded instead.
The field and card skins, `.fab-field-skin` and `.fab-card-skin`, were measured and are not shipped; `tests/components/design-system-debt-ratchets.test.js` records each with its reason, and a block carrying either tuple keeps its own declarations.

A UTILITY and a SKIN are adopted differently, and the difference is normative.
A utility's adoption DELETES the donor rule, so the donor's declaration set MUST equal the utility's, property for property and value for value.
A skin's adoption removes only the properties the skin declares and the donor KEEPS the rest, so the donor MUST declare every property the skin declares at the skin's exact value and MAY declare more.

Rooting a UTILITY at `.fabricate` is not the defect "A shared primitive's class family is rooted at the primitive, not at an app" forbids.
That requirement governs a rule on a class a shared PRIMITIVE writes and forbids borrowing an ancestor for reach, whereas a utility is written by its CALLERS and `.fabricate` is the module's own root rather than an application's.

A rule that restates a utility's or skin's declaration set on a semantic class either drops those declarations and lets the markup carry the utility, or is recorded with the reason it cannot — including "pinned by a test or script that reads the sheet's selectors", "its root is a class a portaled primitive emits, so the `.fabricate` ancestor is not guaranteed", and "a markup class would paint a wider set of elements than the donor selector matched".

A collapse or an adoption is NOT position-neutral, unlike the one-class-for-one-class re-rooting that same requirement describes: it moves declarations through the cascade at equal, lower or higher specificity, where source order decides the winner.
So it MUST be written at a position proved not to change paint — a blocker walk over every rule in the closed specificity band between the donor's rank and the utility's, judged against the donor element's real class list — and that walk MUST be published with the change, together with both specificities.
An adoption whose specificity DIFFERS from its donor's in either direction is deferred unless the walk proves no competitor, and one that LOWERS specificity is deferred unless a captured frame shows the adopted element visible in its own pixels rather than merely present in its DOM, because a walk over the module sheet alone cannot see the layered core stylesheet the donor may be contending with.

A utility or skin declared and not emitted is a dead rule, forbidden by the same gate that forbids any other.
So a utility with no adopter is not declared, and one left with a single adopter is a rename rather than a shared treatment and is not declared either.

The reverse direction is normative too, and it is the one no dead-rule gate can see: where a utility takes a VARIANT ATTRIBUTE, every value a call site writes MUST have a rule, and the utility's DEFAULT variant MUST be written as its own rule rather than left implicit.
A value nothing declares renders at whatever the base rule happens to set, so the markup asserts a pin that is not there and every site naming it moves silently the day that base changes.

`openspec/specs/design-system/library.html` carries no specimen for a utility or a skin and needs none.
Membership of the primitive set is measured by independent Svelte importers through `scripts/lib/componentImporters.js`, which is a question a bare CSS class cannot be asked; the enumeration this document holds a utility to is `styles/fabricate.css` itself, through `tests/components/design-system-debt-ratchets.test.js`.

#### Scenario: A second application needs a utility the first already has

- **WHEN** a window outside the original app renders markup carrying a utility class
- **THEN** the utility paints there without a second copy of the rule
- **AND** no new application-rooted copy is added

#### Scenario: A semantic rule restates a utility's declarations

- **WHEN** a rule declares exactly a utility's set, property for property and value for value
- **THEN** the rule is deleted and its markup carries the utility class
- **AND** when the rule declares more than that set, or a test or script names its class, or its root is a class a portaled primitive emits, or the markup class would reach elements the rule's selector did not, it is recorded with that reason and kept

#### Scenario: A shared treatment has only one block carrying its values

- **WHEN** a proposed skin's exact border, radius and fill are already carried by exactly one block
- **THEN** the skin is not declared, because one adopter is a rename rather than a shared treatment
- **AND** the candidate blocks are recorded with their measured tuples for the change that can reach two

#### Scenario: A collapse moves a declaration through the cascade

- **WHEN** two copies of a utility are collapsed, or a semantic rule adopts one
- **THEN** the surviving rule is written at a position proved by a blocker walk over every intervening rule in the closed specificity band
- **AND** the walk, both specificities, any adoption deferred because its specificity differs from its donor's, and the captured frame witnessing any specificity-lowering adoption are published with the change

### Requirement: The module sheet is one ordered cascade imported from partials

The module sheet's entry is `styles/fabricate.css`, the file `module.json` registers.
The entry MUST contain only `@import url(...)` rules naming sibling `styles/fabricate-*.css` partials, in cascade order, and comments.
Every partial MUST be imported by the entry exactly once.
The module sheet's text is its partials joined in import order.
In every other requirement, a mention of `styles/fabricate.css`, of a rule "in" it, or of an order "earlier" or "later" in it, means that whole imported cascade.
A rule MUST be written in the partial that holds its cascade position, never in the entry.

#### Scenario: A rule is added to the module sheet

- **WHEN** a change adds or edits a rule in the module sheet
- **THEN** it edits the partial that holds that cascade position, and the entry gains no rule
- **AND** a gate that reads the module sheet's text reads it through `scripts/lib/stylesheetSource.js`

### Requirement: A component's own declaration outranks the module sheet, whatever the specificity

`module.json` registers `styles/fabricate.css` with no explicit `layer`, and Foundry imports an unlayered module stylesheet at `layer(modules)`.
The partials that sheet `@import`s land in the same layer at the import point.
A Svelte component's scoped block is injected as an ordinary UNLAYERED `<style>` at runtime.
An unlayered declaration beats a layered one whatever the specificity, so for any property a component declares in its own scoped block, no rule in `styles/fabricate.css` can override it — not at (0,4,0) against the component's (0,2,0), and not at any specificity that can be written.

The failure is SILENT and no gate reports it.
The selector is emitted, it matches the element, and the declaration is simply never used; Stylelint does not read `.svelte`, Svelte's unused-selector analysis never sees the other file, and a browser measurement that loads both sheets flat reports the global rule winning because in that page it does.
So a change verified only in a harness can pass and do nothing in the product.

The consequence for the primitive set is a rule about WHERE, not about specificity.
A property a shared primitive declares for itself is overridden by EXTENDING that primitive — a prop with a default that preserves the shipped rendering, so its existing callers are byte-identical — and never by a route-scoped or app-scoped rule in the module sheet.
That is the same `reuse, then extend, then add` order this capability already states, reached from the cascade instead of from the vocabulary.
A property the primitive does NOT declare is unaffected and the module sheet remains its home: a host's row metrics, its layout context and its surface are layered against nothing.
Markup is not a cascade question at all, so an element the primitive renders unconditionally can only be removed by a prop.
`Kicker` MUST state the UI face itself, as `var(--font-body, var(--font-primary, sans-serif))`, rather than inherit its parent's, so a kicker under a mono evidence band still draws the UI face.
That expression names `--font-primary` only inside a fallback that ends in a literal, so the repo-wide guard in `tests/font-primary-guard.test.js` and the published manifest's ancestor gate both admit it, and the module roots and every component that states the UI face use it.

Where the module sheet must supply a BASELINE for a bare element a component may re-declare, it is written at a specificity deliberately BELOW a Svelte scoped compound's (0,2,0), so the sheet is a floor components override rather than a rule that overrides them; `:where()` is how the scoping is bought without paying specificity for it.
The same arithmetic runs in the other direction for a module-root rule that must NOT be beaten: a flat `.fabricate a:focus` list is (0,2,1), while the `:is()` form of the same list takes its most specific argument — `[tabindex]`, at (0,3,0) — and would newly outrank every per-component ring in the sheet, so the flat spelling is prescribed rather than stylistic.

Two corollaries a reader will otherwise get wrong.
Svelte emits some scope hashes as `:where(.svelte-<hash>)`, which contributes ZERO specificity, so a compound that looks like it gained a class may not have; and changing whether a selector's compounds sit inside `:global()` changes which form Svelte emits, which moves specificity silently while looking like a repair.
Neither is answerable by reading the source, so the method that settles both is to compile the component with `css: 'external'` and read the emitted selector.

#### Scenario: A screen wants one property of a shared primitive to differ

- **WHEN** a surface needs a primitive to drop a border, a margin or a glyph the primitive declares for itself
- **THEN** the primitive takes a prop whose default is the shipped rendering
- **AND** no rule targeting that primitive's own classes is added to `styles/fabricate.css`

#### Scenario: A cascade question is settled

- **WHEN** two rules for one property are believed to be in a specificity relationship
- **THEN** the component is compiled with `css: 'external'` and the emitted selector is read
- **AND** the layer each rule sits in is established before its specificity is compared

### Requirement: Token foundations are the only source of colour, space and elevation

Every colour, spacing value and shadow MUST come from a `--fab-*` token, outside a gathering biome's stored `customColor`.
A `@media (forced-colors: active)` block MAY name CSS system colours (`Canvas`, `CanvasText`, `Highlight`, `HighlightText`, `GrayText`) and set `forced-color-adjust: none`, because under forced colours the reader's palette, not a token, is the source.
A raw `rgba()`, hex literal or named colour under `src/ui` or `styles` outside the approved theme blocks fails `tests/components/theme-colour-contract.test.js`, so a literal is a gate failure rather than a style preference.

Four background levels carry all depth: `--fab-bg-0` is the page ground, `--fab-bg-1` is rails, rows and wells, `--fab-bg-2` is cards and panels, and `--fab-bg-3` is icon chips.
A well on a modal body, which is itself `--fab-bg-1`, takes the next level, `--fab-bg-2`, so its fill stays distinct from the body.
Interaction state is carried by `--fab-surface-soft` at rest, `--fab-surface-raised` on hover, and `--fab-surface-active` when pressed or selected.
A radio card departs from that ladder in three ways: it rests on `--fab-bg-2`, its hover moves its border alone to `--fab-border-strong`, and its chosen card layers `--fab-surface-soft` over the `--fab-bg-2` ground behind `--fab-accent-border`.
Its hover keeps the rest ground because `--fab-text-muted` on the raised ground computes under 4.5:1 in four of the seven palettes, at 4.33:1 in `foundry-native`.
Its description inks `--fab-text-muted` and clears 4.5:1 at rest and chosen in every palette, at 4.99:1 on `--fab-bg-2` and 4.60:1 on `--fab-surface-soft` over `--fab-bg-2` in `foundry-native`, its weakest.
Each semantic family — accent, success, info, warning, danger — ships `-text`, `-soft` and `-border` beside its base, and a tinted surface MUST take fill, border and ink from ONE family.
Where no requirement names another ink, a solid fill of a semantic family is inked by that family's `--fab-on-*` token — `--fab-on-accent`, `--fab-on-danger`, `--fab-on-info`, `--fab-on-success` and `--fab-on-warning` — declared in every palette, never by a ground token.
Within a family the INK is the `-text` token wherever the mark is small: the chip's `accent` tone inks with `--fab-accent-text` rather than with the family base, because the raw accent over `--fab-accent-soft` measures 4.60:1 on `--fab-bg-1` and 4.03:1 on `--fab-bg-2` in `ironblood-forge` at the chip's 9.92px — the second under the 4.5:1 small-text threshold and the first inside a tenth of it — against 8.34:1 and 7.30:1 for `--fab-accent-text` at the same two grounds.
The tag hue ships `--fab-purple-text` for the same reason: `--fab-purple` over its wash measures 2.17:1 in `foundry-native` at 11px, so a lit tag chip that carries no tint of its own, and the tag row's `+ Tag`, ink with `--fab-purple-text`, which is `--fab-purple`'s own value in the six palettes where that clears 4.5:1; a tinted chip keeps its tint's ink.
The `verdant` and `azure` tints are the exception: their chip label and tile glyph ink with the tint mixed halfway to `--fab-text`, because the raw tag measures as low as 2.27:1 on a selected row and 2.45:1 on the tile in the palettes where those two tags are darkest.
`mauve` joins them for the tile glyph and a navigation row's tinted glyph, because its raw tag measures 2.74:1 on the tile and 2.85:1 on a selected row in `foundry-native`.
The navigation row's glyph mixes `verdant` and `azure` the same way.
That mix MUST clear 4.5:1 for the label on an ordinary and a selected row and 3:1 for the glyph on the tile, in every palette.
A contrast claim about a translucent fill MUST name the ground it composites over, because `-soft` is an alpha and there are two.
An unchecked selection control — a radio ring or a checkbox box — and a switch's off track draw their outline in `--fab-control-outline`, a semantic token declared ONCE outside the palettes, on `:root` and every themed `.fabricate` root, as `var(--fab-text-subtle)`, so it resolves against each root's own palette and no palette restates it.
That outline MUST meet WCAG 1.4.11's 3:1 against the control's surface in every palette: the fill it encloses where the control draws one — `--fab-bg-0` in a medium or large checkbox, `--fab-bg-1` in a radio card's dot — and otherwise the surface beneath it.
A switch's off track is a translucent `--fab-surface-soft` wash clipped to its padding box rather than an enclosed fill, so its surface is the ground beneath it — `--fab-bg-0`, `--fab-bg-1`, `--fab-bg-2`, or `--fab-surface-soft` on `--fab-bg-2` (a card) — and its edge is measured there.
Measured on the shipped surfaces it clears 3.34:1 at its weakest on a selection control and 3.11:1 on a switch's off track over a card in `ironblood-forge`, where `--fab-border` and `--fab-border-strong`, which those outlines drew before, measured 1.52 to 2.21:1.
A FILLED control clips its fill to the padding box, so its outline composites over the surround rather than over its own fill.
The surround of a filled control is not its surface, and the outline's shortfall against it is recorded and accepted: a large checkbox on a selected row measures 2.76:1 in `hearth-herb`.
A radio card's unchecked ring has no shortfall: its surround is its own card's `--fab-bg-2` rest ground, where it measures 3.34:1 at its weakest, in `ironblood-forge`, and 3.40:1 in `hearth-herb`.
`tests/components/control-outline-contrast.test.js` holds the single declaration, the 3:1 floor on `--fab-bg-0`, `--fab-bg-1` and `--fab-bg-2` in all seven palettes, every outline site, and the padding-box clip on every filled one.
The switch's off knob is `--fab-text-muted` and MUST clear 3:1 against its off track, `--fab-surface-soft`, composited over `--fab-bg-0`, `--fab-bg-1`, `--fab-bg-2` and over `--fab-surface-soft` on `--fab-bg-2` (a card), in every palette; `control-outline-contrast` holds it beside the outline floor.
A labelled `Select`'s note (`.fabricate-select-note`) inks `--fab-text-muted` at 10.5px, weight 400, line height 1.5, a recorded correction of the specimen's subtle `k-hint`.
It clears 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-bg-2` and `--fab-surface` in all seven palettes.

The recessive tones `secondary`, `neutral`, `subtle` and `muted` are a FOUR-RANK ORDERED ink ladder routed by MEANING: `secondary` names the rule the GM is reading, `neutral` a fact that is merely present, `subtle` a quiet non-actionable state, and `muted` unavailable.
Each is measurably weaker than the last in every theme, and the ORDER is the invariant rather than any percentage: `fabricate` and `sovereign` express the ladder as one opaque hue at 74%, 56% and 42% of itself, `ironblood-forge`, `hearth-herb` and `starglass-arcana` as one opaque hue at 80%, 56% and 42% of itself, `mythwright` states the first three as three DIFFERENT opaque hues plus one alpha, and `foundry-native` uses 80% and 60% of its secondary triple, then a different base triple at 50%.
So the ordering quantity is composited CONTRAST and never an alpha or a channel — an alpha comparison ties three of the four in `mythwright`.
A caller routes by MEANING and never by matching a tone name to a token name: `muted` inks with `--fab-text-disabled` and `neutral` with `--fab-text-muted`, so only `subtle` and `secondary` are spelled like the token they use.
`secondary` is the rank that already carries the compliant surface named above.
`--fab-text-muted` MUST clear 4.5:1 in every palette on `--fab-surface-soft` over `--fab-bg-2`, on `--fab-bg-1`, on `--fab-bg-2`, on `--fab-danger-soft` over `--fab-bg-0`, `--fab-bg-1` and `--fab-surface`, and on `--fab-surface-raised` over `--fab-bg-1`.
On `--fab-danger-soft` over `--fab-bg-2` it falls short in four palettes, at 4.32:1 in `fabricate`, 4.40:1 in `hearth-herb`, 4.45:1 in `starglass-arcana` and 4.30:1 in `foundry-native`, and `--fab-text-secondary` clears 4.5:1 on that fill over all four grounds.
So a published component's text on its own danger fill MUST NOT ink `--fab-text-muted`: the `Callout` body inks `--fab-text-secondary` at the `danger` tone, as `Well` and `StatBox` do, and stays `--fab-text-muted` at every other tone, while the `Notice` detail inks `--fab-text-secondary` at every tone, because muted detail falls under 4.5:1 on the other tones' fills over `--fab-bg-1` in `fabricate`.
`text-muted-ground-contrast` ledgers every fill naming `--fab-danger-soft` in a published component's own scoped block with the inks drawn on it, and classifies every rule inking `--fab-text-muted` in a ledgered file, or in a component it imports, as a part a ledgered rule re-inks on the fill, or a part off the fill; it does not see content a companion draws in a slot.
`--fab-text-secondary` MUST read at least 1.3:1 above `--fab-text-muted` on `--fab-surface-soft` over `--fab-bg-2`, measured as the contrast between the two inks composited on that ground, so lifting muted cannot collapse the top two rungs.
`tests/components/text-muted-ground-contrast.test.js` holds both in all seven palettes.
A component's small text MUST take the first of `--fab-text-muted` and `--fab-text-secondary` that clears 4.5:1 on every flattened ground it is drawn on, in all seven themes.
`EmptyState`'s hint on every variant, its `note` title and line, and its `filtered` sentence MUST ink `--fab-text-muted` and clear 4.5:1 in every palette on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface`, `--fab-bg-2` and `--fab-surface-soft` over `--fab-bg-2`, the grounds its unpainted panel sits on, because each is small text and `--fab-text-subtle` falls under that floor in six of seven palettes.
`tests/components/empty-state-mounted.test.js` holds it on the declared rules.
`subtle`'s `--fab-surface-raised` fill is a RECORDED divergence from that token's hover role, kept because re-pointing it would move every subtle site; the follow-up is stated specifically — re-point `subtle`'s fill to `--fab-surface-soft`, after which `subtle` and `secondary` differ in ink and edge alone.
And `--fab-surface-raised` and `--fab-overlay-light-06` differ in five of the seven themes — they are equal only in `mythwright` and `foundry-native` — so a ground swap between them is MEASURED per theme and never reasoned: it is why the chip's `neutral` tone, which inherits the base overlay rather than the raised surface, is a stated move for a converted caller that took the raised surface before.

Entity tint is a token NAME and never a hex, so a theme swap re-tints every entity that carries one; the one exception is the gathering biome, whose stored option carries a `customColor` sibling (see `gathering-and-harvesting`, the biome vocabulary), and no other model accepts a free hex.
`TintPicker` offers free-hex entry only to a caller that passes `allowCustom`, which defaults to `false`, and a caller passes it only when its stored model carries a `customColor` sibling.
`TintPicker` and `TintSwatches`' button form draw their own localized "No colours match." in the popover for a search that matches no colour, and take no prop to change it.
`TintPickerButton`, the swatch that opens `TintPicker` as its popover through its `trigger` snippet, is a member of the `<TintPicker>` entry, its popover-trigger unit, since its second caller arrived: the New-biome swatch and each circumstance's colour on the Sessions screen draw it, and a caller whose model holds no authored tint passes `unset`, which paints a neutral swatch and marks no preset.
A read-only state that IS an authored colour rides `Chip`'s `tint` rather than a tone, so its label is drawn as authored: `InfoStrip`'s `badge` MAY carry `tint`, a bare `--fab-tag-*` key forwarded to its chip, and its `note` draws one muted prose line between the head and the facts that never joins the strip's name.
A fact's optional `detail` draws one muted prose line under its value, and it is read with the fact's value.
A strip with any detailed fact draws each fact without a `detail` as a lead line of mono text above the rest, its `label` read and not drawn, and each fact with one as a column of a grid: its `label` a 9px `Kicker`, its `value` in body type, then its `detail`, with no glyph.
A fact whose `prose` is `true` holds a name or a sentence rather than a figure, and sets its value in the inherited body face at 12px and weight 600; every other value stays mono.
An `InfoStrip` whose `frame` is `none` draws no border, ground, corner or padding, for a bar that already frames it, and draws no kicker, its `label` still naming the group; it is for facts with no `detail`, on `--fab-bg-0`, `--fab-bg-1`, `--fab-bg-2` or `--fab-surface` and never a raised ground.
An `InfoStrip` passed none of `tint`, `note`, `detail`, `prose` or `frame` renders exactly the markup it rendered before they existed, and `tests/components/info-strip-mounted.test.js` holds a strip with a kicker, a badge and facts against that baseline.
Thirteen `--fab-tag-*` tokens are declared in every theme block and `src/ui/svelte/util/managerColorTokens.js` offers ten of them, so adding a token to the stylesheet does not add it to a picker.
Which tokens are offered MUST follow a stated rule rather than an enumeration: a tint is pickable unless it is a NEUTRAL that would read as body text or as a disabled state, or it is BOUND to a fixed brand site.
By that rule `bone` and `slate` are neutrals and `ember` is bound to the Downtime companion tint, and the other ten are offered, `verdant` and `azure` after the original eight in that order.
Collision with a semantic token does NOT disqualify a tint: in the default palette five offered tints collide exactly — `mist` with `--fab-info`, `lavender` with `--fab-purple`, `butter` with `--fab-warning`, `verdant` with `--fab-success` and `azure` with `--fab-drop-rate-uncommon`.
An offered tint is additive persisted vocabulary and takes no migration, because all thirteen tokens are declared in every build.
A build that predates `verdant` and `azure` still draws an essence carrying one in that tint wherever the essence is drawn as a chip or tile; its colour editors do not offer the token, and the stored token is kept until the GM edits that essence's colour.
The same build folds a gathering biome carrying one onto `sage` on read and writes `sage` back on its next save of the gathering configuration, so a downgrade loses that biome's tint.

A tint token name is a PROMISE to the GM, who picks it by its localized word rather than by its value, so the same token MUST keep its hue across every theme while its saturation and lightness carry that theme’s character.
All thirteen are declared in all seven themes and every one clears 3:1 on its own theme’s `--fab-bg-1`, but five of the ten offered tints break the hue promise: `aqua` and `mist` invert by roughly 175 degrees, `mauve` by 160, `sage` by 88 and `peach` by 81.
In `foundry-native` a component tagged Aqua renders a desaturated rose, and in `ironblood-forge` one tagged Mist renders a warm red-brown — in both cases the picker’s own label is wrong.
The five tints added later — `ember`, `verdant`, `azure`, `bone` and `slate` — hold their hue within 27 degrees, because the hue-preserving derivation was applied when they were added and never retrofitted to the original eight.
Re-deriving the eight is a palette change across seven theme blocks and is recorded as a planned migration.

Elevation MUST be `--fab-shadow-md` or `--fab-shadow-lg`, and only on a surface that floats OVER content: a popover, a menu, a suggestion list, a dialog or a toast.
A surface that sits on the page — a card, a row, a well, a button, a handle, or a dock pinned to its scroll area's edge — MUST draw no shadow; its edge is a 1px `--fab-border` or a ring.
`--fab-shadow-sm` is retired from the seven theme blocks: its last reader was that dock, which sits, and a small floating surface takes `--fab-shadow-md`.
Whether a surface floats or sits is a judgement no pattern can read from a declaration, so a pinned allow-list and review hold the split: every read of a `--fab-shadow-*` token in the sheet or a Svelte scoped block is listed by file and selector with the reason that surface floats, a new read fails until it is listed, and the review of that listing decides the classification.
The gate MUST allow only `none`, an inset ring, a ring list and a leading inset bar beside those two tokens.
A ring is `0 0 0 <n>px var(--fab-*)`, inset or not, at most 4px: a border drawn as a shadow, which has no offset and no blur and so claims no height at all.
A ring list is two or more rings in one declaration, and a leading bar is `inset <n>px 0 0 var(--fab-*)`, at most 4px wide, the selected row's inline-start stripe.
The checked radio's dot of a tool bonus row, `inset 0 0 0 3px var(--fab-bg-1), inset 0 0 0 16px var(--fab-accent)`, is the one named exception to that bound: its 16px ring fills the 16px control inside a 3px ground.
A radio card's checked radio draws a 4px accent border ring and no shadow.
No rule in that scope draws depth through another channel: no `drop-shadow()`, no `text-shadow` other than `none`, and no `--fab-shadow-*` declaration outside the theme blocks.
`tests/components/design-system-debt-ratchets.test.js` reads every `box-shadow` in the global sheet and in every Svelte scoped block, and holds all of them to that set absolutely, the player apps included.

#### Scenario: A primitive needs a colour the token set does not name

- **WHEN** a primitive needs a colour no `--fab-*` token provides
- **THEN** the change mints a token in every theme block rather than writing a literal at the call site

#### Scenario: A change writes a shadow outside the allowance

- **WHEN** a change adds a `box-shadow` that is not `none`, a `--fab-shadow-*` token, a ring, a ring list or a leading inset bar — a blurred bar or a hairline with a y-offset included
- **THEN** `design-system-debt-ratchets` fails it

#### Scenario: A change draws elevation on a surface the allow-list does not name

- **WHEN** a change reads a `--fab-shadow-*` token in the sheet or a Svelte scoped block at a file and selector the pinned allow-list does not name
- **THEN** `design-system-debt-ratchets` fails it until the site is listed with the reason it floats, and the review of that listing decides whether it floats or sits

#### Scenario: A palette edit drops the muted ink under its floor

- **WHEN** a theme block's edit leaves `--fab-text-muted` under 4.5:1 on one of its seven named grounds, or `--fab-text-secondary` under 1.3:1 above it on the soft ground
- **THEN** `text-muted-ground-contrast` fails and names the palette, the ground and the ratio

#### Scenario: A published component inks muted text on its danger fill

- **WHEN** a published component's scoped block paints a fill naming `--fab-danger-soft` on a selector the ledger does not name, inks a ledgered part `--fab-text-muted` outside the two pinned bodies, or, in a ledgered file or a component it imports, inks a rule `--fab-text-muted` the ledger does not classify
- **THEN** `text-muted-ground-contrast` fails and names the selector

#### Scenario: A palette edit drops the switch's off knob under its floor

- **WHEN** a theme block's edit leaves the off knob under 3:1 on its track over one of the four named grounds
- **THEN** `control-outline-contrast` fails and names the palette, the ground and the ratio

#### Scenario: A caller renders the tint picker without opting in to a hex

- **WHEN** a caller renders `TintPicker` without passing `allowCustom`
- **THEN** the palette offers the ten offered tints, in order, and no free-hex field

#### Scenario: The offered tints stop following the offering rule

- **WHEN** `managerColorTokens.js` offers a declared `--fab-tag-*` token that is a neutral or bound (`bone`, `slate`, `ember`), or omits a declared token that is neither
- **THEN** `manager-color-tokens` fails and names the theme whose declared set disagrees

### Requirement: The token namespace is one generation and names its purpose

The `--fab-*` namespace holds more than one kind of custom property, and a rule that does not say which kind it binds legislates over an undefined subject.
Three matter here: THEME FOUNDATIONS, declared in every theme block and re-themed on a swap.
CALLER-SET PARAMETERS, given a default in the stylesheet and set per instance from markup or script.
And AREA-SCOPED PROPERTIES, declared on one or more selectors under a single area's root and undefined outside it.
The generation rule below binds token NAMES across the whole namespace; the area-scoping rule binds the third kind.

A token name MUST NOT carry a version or generation marker.
`--fab-v2-*`, `--fab-mv2-*` and `--fab-editor-*` are retired and MUST NOT be reintroduced, and no name of the shape `--fab-v<N>-` or `--fab-mv<N>-` may be minted.
This bars a marker from a PROPERTY name and decides nothing about the shared primitive vocabulary, whose membership and closure `The primitive set is a closed, versioned vocabulary` governs — nothing in that requirement turns on a token name, and nothing here turns on what the set contains.
`tests/token-generation-gate.test.js` scans the raw text of every `.css`, `.svelte` and `.js` file under `src/` and `styles/` for those three shapes, so a declaration, a read and a bare mention in a comment all fail alike.

Area scoping is spelled out rather than numbered.
An AREA-SCOPED property is one declared only under the root of a single area, and it MUST NOT be declared or read outside that area, because a shared primitive that reads one renders correctly inside the area and unstyled everywhere else — an out-of-scope custom property makes the declaration invalid at computed-value time rather than failing.
Every compound of a rule's selector list is judged separately, since the cascade applies a comma-joined rule to each of them.
An area-scoped property under `.fabricate-manager` MUST carry the `--fab-manager-` prefix, and a `--fab-manager-*` property MUST be area-scoped, so the prefix is both NECESSARY and SUFFICIENT and a reader can tell from the name alone that the property is undefined outside the manager.
The GATED SET is computed from DECLARATION SITES rather than read off the prefix: a `--fab-*` property every one of whose declarations sits inside the area is area-scoped, whatever it is called, and a property also declared at `:root` is not.
The prefix is therefore a CLAIM the measurement must agree with in both directions: `tests/token-generation-gate.test.js` fails an area-scoped property without the prefix, and a `--fab-manager-*` property with a declaration outside the area, because such a property has silently dropped out of the computed set and is now gated by nothing.
A Svelte scoped `<style>` MUST NOT reach an area-scoped property at all: a component is placed in a directory, not in a DOM subtree, so its own CSS cannot guarantee where its host renders.
Nor may a `.js` module or a `.svelte` template spell one into a string, which is the channel a CSS-only scan cannot see and the one that has actually occurred; `tests/token-generation-gate.test.js` reads the global sheet and every scoped `<style>` as CSS, and matches a `var()` read or a `name:` declaration in `src/**` `.js` and `.svelte` text.

The forwarding-alias rule below is scoped to COLOUR, and that is narrower than a namespace-wide ban on the single-declaration alias shape.
A colour alias is different in kind because the value it forwards is the one thing a theme swap must be able to change.
No gate decides the colour case on its own; what a gate can decide is that the retired names do not return, which is what `tests/token-generation-gate.test.js` holds.

A theme foundation read only by a companion module is declared and exempted the same way, and the companion-read set and its change-control rule are specified in `Downtime Preview and Premium Extension` in `openspec/specs/ui-extension-points/spec.md`.

#### Scenario: A surface wants its own colour vocabulary

- **WHEN** a surface wants to name a colour it already gets from a foundation token
- **THEN** the surface reads the foundation token directly
- **AND** no forwarding alias is minted, because an alias declared once forwards a value without re-theming it and hides the token from every surface outside its selector

#### Scenario: A change declares an unprefixed property only in the manager

- **WHEN** a change declares a `--fab-*` property only under `.fabricate-manager` and its name does not start with `--fab-manager-`
- **THEN** `token-generation-gate` fails it until the property carries the prefix

### Requirement: Geometry comes from the published ladders

Control height MUST be one of 26, 28, 30, 34, 38, or 44 for a control a spec marks touch-reachable.
The values 32, 36 and 40 are RETIRED as CONTROL heights and MUST NOT be reintroduced as such.
The search field is 38 at radius 9 on every non-compact site of Fabricate's own, the journal included, and it carries the one named EXCEPTION to the retired 32: `SearchField`'s `density="compact"` at its ruled sites, recorded as an exception and never as a rung, so the 26 / 28 / 30 / 34 / 38 / 44 ladder stays closed.
The gathering modifier editor's typeahead draws the compact box through `Typeahead`, which passes `density` through to its field, and as a typeahead opt-out it adds no site to its three.
A `Select` that shares a row with a non-compact search takes the `form` rung, so the row is one 38px shell; a select on a toolbar's second row keeps `toolbar`.
The `Select` `toolbar` rung is 34px at radius 9, 11.5px at weight 600, the literal weight of the sort-direction `Button` sharing its `FilterBar` row.
`Button`'s `size` names a rung by its height: `''` draws the manager button's 34, `'38'` the page header's actions, `'30'` a trigger that shares a row with `inline` selects, and `'28'` a choice group's `Alternative` adder, each at its band's corner.
`Button`'s `'30'` rung draws a row's inline trigger at its band's corner, and it is a touch-reachable rung, not one of the dense non-touch rungs `'24'` and `'26'`.
`Field`'s `size` names its text-like or number input's rung by its height, 26, 28, 30, 34 or 38 with 38 the default, each at its band's corner, and leaves the ladder's 44 out; its `face` draws that control in the serif or mono face of `ui-visual-style`'s type ladder, and its `type` of `'number'` draws a number input with no step buttons.
`Field`'s `align` of `'center'` or `'end'` draws that control's text and placeholder centred or at the inline end, a logical edge that is the left one right to left, and moves no box, ring or colour; it reaches no `<select>`, `Select`, `SearchField` or `Stepper` in the field.
`Kicker`'s `for`, a non-blank string, draws the kicker as a `<label>` carrying `for` in the kicker's own type, so the caption names the control it points at, and draws no `id`.
`Field`'s `readOnly` of `true` draws a text input, number input or textarea that also carries `readonly` with a dashed edge on no fill and the editable control's height, ink and edge colour, and the error state keeps its colours over the dash; it reaches no `<select>`, `Select`, `SearchField` or `Stepper` in the field.
A glyph drawn in a read-only field MUST take `--fab-text-subtle`, the quiet ink, so a lock or folder beside the value reads as part of the locked face; it clears 3:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette (`field-readonly-contrast.test.js`).
`Field`'s disabled text input, number input or textarea draws the manager baseline's disabled face, `--fab-text-muted` ink on the `--fab-overlay-light-04` wash with the default cursor, which the field's own box rule MUST NOT out-rank; the read-only and error states keep their own fill over it, and it reaches no `<select>`, `Select`, `SearchField` or `Stepper` in the field.
`SearchField`'s `density` of `toolbar` or `inline` draws the default shell at `Select`'s rung of that name, 34 or 30, each at its band's corner; the published seam withholds `compact`, so the exception stays at its ruled sites.
A non-compact `SearchField`'s input ends a placeholder or value longer than the field in an ellipsis, never mid-letter.
`Button`'s `'24'` and `'26'` rungs draw a dense row's adders and step buttons, each at its band's corner; they are no touch-reachable control heights, and each is still its own 24px pointer target.
Art and portraits carry their own size ladder and are not controls, and this is that ladder rather than a forward reference to one.
ART — a record's tile, the icon chip — is 22, 24, 26, 28, 30, 32, 34, 36, 38 or 44 with 26 the default.
Its radius is the radius ladder's band for the rung: 6 at 22 and 24, 7 at 26 to 32, 9 at 34 to 38 and 11 at 44.
Its glyph is 10, 10, 11, 11, 12, 13, 14, 14, 15 and 18 at those ten rungs: the four rungs of the original ladder keep 10, 11, 12 and 15, and each added rung takes the nearest whole number to 0.4 of its edge.
A rung is added only when a companion surface draws the tile at that size, and the six added rungs, 24, 28, 32, 34, 36 and 44, are the sizes a companion plugin draws its own record tiles at.
A PORTRAIT — an actor's tile, the avatar — is 32 as a single mark and 26 stacked, with 28 and 30 for a row's leading portrait, and the 32px rounded-square portrait takes radius 9.
A square portrait takes radius 9 at every portrait rung, 26, 28, 30 and 32 alike, as the ruled portrait kind in the computed census draws it.
A portrait with no artwork draws the actor's initials, or a Font Awesome glyph when the caller names one, at 0.4 of its edge rounded to a whole number.
Two contradictions between that ladder and the radius rules below are settled here rather than left for a reader to arbitrate.
"A fully rounded radius is for a shape whose contents are text alone" would, read literally, forbid the ROUND portrait the library mandates for a person; the round portrait is a stated CARVE-OUT from that sentence, because the corner is what says the mark is a person.
And the radius rule puts 26 to 32px at radius 7 while the specimen's 32px square portrait is radius 9: for art and portraits the ladder in this paragraph GOVERNS, and the control radius rule does not reach them.
The shipped population is off the art size ladder at more distinct values than it is on — measured on the tree rather than asserted, and RE-MEASURED after any change that moves a tile — and `tests/components/design-system-debt-ratchets.test.js` measures every art-tile render site at the base commit and in the change, with a non-literal `size` counted as an explicit `dynamic` size, so a new off-ladder site fails and the geometry sweep's progress is reported rather than re-derived by hand.

A CONVERSION PRESERVES THE RENDERED SIZE AND CARRIES ITS REASON AT THE SITE; THE SWEEP SNAPS IT.
Moving a hand-rolled tile onto the art or portrait primitive MUST preserve the rendered pixel size even when that size is off the published ladder for its kind — the art ladder for a record's tile, the portrait ladder for an actor's — and each tile the art-size gate newly counts MUST carry a `ratchet-exempt` reason at the site, stating the rung it rejected and why.
The site is pre-existing debt becoming VISIBLE: the tile was already that size and only the conversion puts it where the census can see it.
Resizing to the nearest rung in the same change would smuggle a layout move into a conversion, and the two must be separable so that a reviewer can approve one without the other.
The scenario below therefore binds a NEW or RESIZED geometry and not a conversion that preserves one.
The six player identity tiles are on the art ladder: `apps/PlayerDetailHeader.svelte` draws its record tile at the art ladder's 38.
It also reconciled the census with the two ladders this requirement publishes: `design-system-debt-ratchets.test.js` holds each art-tile component to its own kind's ladder, `Medallion` to the art ladder and `Avatar` to the portrait ladder.
The remaining population is the off-ladder art tiles, each under a `ratchet-exempt` reason: the 56px slot tile (the specimen's own tap target, not a record tile), the two identity previews of an essence's colour and icon (124 and 150px), and the 14px inline mark in the salvage award pill and in `OutcomeLadder`'s yield chip; no portrait is off its ladder and no site passes a non-literal size.
A conversion onto a shared primitive takes that primitive's shipped geometry, and a conflict the library's planned-migrations table records as open stays open: the conversion never settles it by drawing the specimen's value.
The icon chip's corner follows its rung — 6 at 22 and 24, 7 at 26, 28, 30 and 32, 9 at 34, 36 and 38 and at any size off the ladder, 11 at 44 — while its flat 0.9rem glyph is off the glyph ladder above, is not corrected here, and is not visible to a ratchet counting tile sizes.
Radius tracks the size of the thing: 6 for chips at or below 24px, 7 for controls of 26 to 32px, 9 for controls of 34 to 38px and for rows and wells, 11 for a 44px control and for cards and panels, and 999 for pills and tracks.
A fully rounded radius is for a shape whose contents are text alone.
A pill that CONTAINS a square element — an icon chip, a thumbnail — takes the control radius for its height instead, and any button inside it squares off to match, because a circle wrapped around a square reads as two competing shapes.

`tests/components/design-system-debt-ratchets.test.js` holds the RADIUS ladder over both stylesheet corpora, resolving a `var()` token to its definitions first so that moving a banned value into a custom property does not pay the debt down.
`tests/components/control-height-ladder.test.js` holds the control-height ladder the same way.
Heights, radii, art and portraits MUST hold zero unmarked off-ladder sites, the books pair included.
Each surviving off-ladder site carries a reasoned `ratchet-exempt(design-system)` marker stating its library specimen, where a specimen and its shipped geometry are still to converge, the compact search exception this requirement names, why the site is not a control or a record tile, or why its corner is not its height's band (a nav row a long label wraps taller keeps its 30px rung's corner, and the stepper adjunct's hit-area padding outsets its button's corner).
`tests/components/design-system-exempt-allowlist.test.js` pins every `ratchet-exempt(design-system)` marker under `src/` and `styles/` by its reason and by how many times each file states that reason, so a marker added, dropped, reworded or copied to a second site without its allowlist entry fails.
The View Lab capture measures what the browser resolved on every frame it renders (`scripts/lib/viewLabComputedCensus.js`), over the whole frame, portaled overlays included, bar Foundry's window header and the companion mount points.
A painted control or art tile whose rendered height is 22 to 38 in steps of 2 or is 44, the retired 32 and 36 included, fails the frame when its computed corner is neither square, nor half its height or more, nor that height's band, unless it matches a ruled kind at that kind's measured height and corner.
The bands are `scripts/lib/radiusLadder.js`, which the stylesheet corner gate reads too, so the retired 40 has no band in either and is held by the control-height gate instead.
Each ruled kind states the reason its site marker carries, and the exempt allowlist fails a ruled kind whose reason no allowlisted marker states.
Mono text computing above weight 500 fails the frame too, and so does a frame with no root or no resolved `--fab-font-mono`, because either would make a clean census an empty one.

Padding, margin and gap MUST derive from the spacing scale in `ui-visual-style`, whose documented literal exemptions are 1px hairlines and one-off fixed dimensions in the 34 to 42px range.
`tests/components/spacing-scale-ratchet.test.js` is what holds that rule, over the same two corpora and with the published scale held opaque, since deriving FROM the scale is what the rule asks for.
Arithmetic over the scale is not opaque: a `calc()`, `min()`, `max()` or `clamp()` over `--fab-space-*` MUST compute to 0 or a scale step, so `--fab-space-3` plus `--fab-space-2xs` is a 14px length off the scale.
A derived alignment that computes off the scale, such as an inset that lines a heading up past an option's inset, tick and gap, carries a reasoned `ratchet-exempt(design-system)` marker at the site.
Radius, width, height, border widths, font sizes, grid track sizes and breakpoints are NOT spacing-scale members and MUST NOT be derived from `--fab-space-*`.
They are written as literals by default, and a token is minted for one of them only where the value is SHARED across surfaces or DERIVED from another, in which case the token's declaration MUST record which it is.
Two shipped pairs illustrate the two kinds, as examples rather than as a closed list a further token would have to join: `--fab-icon-picker-chip`/`--fab-icon-picker-row`, whose row height is computed from the chip, and `--fab-books-control-radius`/`--fab-books-panel-radius`, which carry the ladder's control and panel rungs, 7 and 11, shared by the Books & Scrolls tab and the item-page inspector.
A token of this kind is a local convenience and never a ladder: naming one for a control class rather than for its surface asserts a rung.

Type follows the ladder in `ui-visual-style`: the serif face names things, the mono face carries every number a GM compares or tunes, and the interface face stays host-owned and untokenized.
The mono face ships weights 400 and 500 ONLY, so a mono step MUST NOT specify 600 or 700 — those synthesize as faux-bold.
Emphasis in mono comes from size and ink.
`tests/components/design-system-debt-ratchets.test.js` holds both halves of the weight rule: that no `font-weight` anywhere leaves the 400/500/600/700 ramp, and that no rule setting `var(--fab-font-mono)` asks for a weight above 500.
It joins a rule to a same-selector twin elsewhere in the same file, so a family set in one rule and a weight set in another rule for the same selector, such as an at-rule-nested copy, is read as one mono rule rather than exempted by a rule-local reading.

#### Scenario: A geometry falls between two rungs

- **WHEN** a NEW or RESIZED control height, radius or spacing value is not on a published ladder
- **THEN** it snaps to the nearest rung
- **AND** a value that genuinely cannot snap mints a scale member rather than shipping a literal

#### Scenario: A change adds an unmarked off-ladder site

- **WHEN** a change adds a control height, radius, art tile or portrait off its published ladder
- **THEN** its ratchet fails unless the site carries a reasoned `ratchet-exempt(design-system)` marker
- **AND** that marker fails the exempt allowlist until the allowlist names it with the same reason

#### Scenario: A spacing value is arithmetic over the scale

- **WHEN** a padding, margin or gap is a `calc()` over `--fab-space-*` tokens
- **THEN** it passes only when it computes to 0 or a scale step
- **AND** a derived alignment that computes off the scale carries a reasoned `ratchet-exempt(design-system)` marker at the site

#### Scenario: A hand-rolled tile becomes a primitive

- **WHEN** an existing tile at an off-ladder size is converted to a shared art or portrait primitive
- **THEN** the rendered size is preserved and the tile carries a `ratchet-exempt` reason at the site
- **AND** that reason states the rung that was rejected and why
- **AND** the resize is left to the geometry sweep that owns the ladder

### Requirement: The card draws one box and its callers only place it

`InspectorCard` (the library's `<Card>`) draws the specimen's box from the module sheet: radius 11, padding `--fab-space-4`, 1px `--fab-border`, `--fab-bg-2`.
Its one variant, `flush`, emits `is-flush` for `true` alone and draws padding 0 for content that runs to the card's edges; a drawn head MUST keep the card's 16px inset, a flush card with a body MUST draw its head, body and footer with no gap between them and a scrolling body's focus ring inside its own edge, and its footer MUST keep its rule across the card and inset its contents, except a footer holding an edge `Pagination`, which MUST draw neither, so the pager's own rule and inset close the card.
Its `tone`, `warning`, `success`, `accent`, `info` or `danger`, emits `is-tone-<tone>` and draws that ramp's `-border` edge on its `-soft` fill, with a second edge inset under forced colours; its head is drawn only for a `title`, a serif heading over an optional `note` between `leading` and `trailing` snippets, whose trailing one wraps beneath the leading one and the heading in a narrow card.
The title MUST render at its published `headingLevel`, an integer from 1 to 6 defaulting to 3, any other value drawing level 3, and every level MUST draw the same type, box and ink, so the level changes the outline alone.
Its published `titleId`, a non-blank string, MUST be written as the title heading's `id`, and a filled card's body MUST then be named by it; any other value writes no caller id.
Its published `ariaLabel` names a card with no visible title as its `aria-label`, and a title always wins over it.
Its published `chips` slot draws chips beside the title on its line, wrapping beneath it once the two do not fit and never shortening the title.
Its published `divided`, `true` alone, MUST draw a 1px `--fab-border` rule between the direct children of its body, with equal space on both sides and none before the first or after the last, MUST draw nothing for one child, an empty body or a first child that is `hidden`, and MUST keep the rule visible under forced colours.
Its `fill`, true alone, emits `is-fill` and takes the height of its container, with a body box that scrolls under the head, a Tab stop only while it overflows or holds focus, and then a region named by its title or `bodyLabel` and ringed in the accent on all four sides.
Its `footer` snippet is drawn after the body, pinned to the bottom edge under a 1px `--fab-border` rule, and a card with neither draws its children directly as it always did.
A head's unpublished `noteInline` emits `is-note-inline` and draws the `note` on the title's line, wrapping beneath it in a narrow card, with the trailing controls centred on them; the recipe Preview's Setup card is its caller.
Crafting Settings' sections and its mode-change warning are the in-app callers of the head, and the warning is the in-app caller of `tone="accent"`, the salvage ribbon of `tone="success"` and the waiting salvage roll summary of `tone="info"`; `warning` and `danger` serve the published seam.
A caller rule places a card (margin, flex or grid placement, gap, position) and never restates its padding, fill, radius or border; a status tone (`border-color` and a `--fab-*-soft` fill from one status ramp) is not a restatement, and nor are the card's own tone rules, whose ramps take `accent` too.
A card never contains a card.

#### Scenario: A caller rule restates the card's box

- **WHEN** a caller rule under a `.fabricate-card` selector declares padding, background, border-radius or border outside a status tone
- **THEN** `card-drawing-parity` fails and names the rule

#### Scenario: A card's title is drawn at level 2

- **WHEN** a card with a `title` is given `headingLevel` 2
- **THEN** its title renders as an `<h2>`
- **AND** it draws the type, box and ink the default `<h3>` draws

### Requirement: A kicker's size is a closed axis whose ink never changes

`Kicker` MUST take a `size` that is `''`, `'8'` or `'9'`, a string naming the rung in px as `Button`'s and `IconButton`'s `size` do, and defaulting to `''`, the 8.5px scale most in-app callers draw.
The 8px rung draws `0.11em` tracking and the 9px rung `0.12em`; every rung keeps weight 700, upper case, the UI face and a line height of 1.3.
The number 8 or 9 is read as its string, and any other value outside the set draws the default rung.
Every rung inks the muted tone, or `--fab-accent` for `accent`, and a rung MUST NOT state a `color`, so the 4.5:1 floor measured for the default holds at each rung.
The 9px rung is the app's one sized rung, for the section heads and captions drawn at that scale; every other in-app kicker draws the default, and the 8px rung is the published companion's.
The 8px and 9px rungs are read from that companion's measured scales; a new rung is a design ruling and widens the closed set, never a free number.

#### Scenario: A caller passes no size

- **WHEN** a kicker is drawn without `size`
- **THEN** it computes 8.5px at `0.11em` tracking, as it did before the axis existed

#### Scenario: A caller passes a size outside the set

- **WHEN** a kicker is drawn with `size` `'10'`, `'08'`, `' 8'`, `'large'` or the number 8.5
- **THEN** it draws the default rung

#### Scenario: A rung is inked

- **WHEN** a kicker is drawn at the 8px or the 9px rung
- **THEN** its ink is `--fab-text-muted`, or `--fab-accent` for `accent`
- **AND** it clears 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-bg-2` and `--fab-surface` in all seven palettes

### Requirement: A kicker with a hint beside it renders through KickerHeading

`KickerHeading` draws a `Kicker` and an optional hint on one baseline row, `--fab-space-2` apart, at least 20px tall.
The hint is 10.5px on a 1.5 line and inks the first of `--fab-text-muted` and `--fab-text-secondary` that clears 4.5:1 on each of `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette; it states no other face.
`tone` is forwarded to the `Kicker`, a missing label draws no `Kicker`, and like `Kicker` it takes no `class`; its rest lands on the row, or on the bare `Kicker` where no hint is drawn.
It is published through `game.fabricate.api.ui` as `KickerHeading`, with `label`, `hint` and `tone`, under any root.
It draws no heading element, so a caller that needs one mounts it inside its own element with `role="heading"` and an `aria-level`, or names the region with `aria-labelledby` pointing at the element it is mounted in.
The Choose one band's heading, the crafting rail's "Every craft uses" region, `SlotRow`'s heading and the journal stage receipt's heading MUST render through it.
A kicker with no hint stays a bare `Kicker`.

#### Scenario: The rail and the band head their regions alike

- **WHEN** a recipe holds a Choose one band beside always-used slots
- **THEN** "Every craft uses" and "Choose one" each draw a kicker and its hint through `KickerHeading`
- **AND** both hints ink the same token

### Requirement: A stat box's layout is a closed axis and its note is one optional line

`StatBox` MUST take a `layout` that is `'default'` or `'start'`, defaulting to `'default'`, the centred serif figure over its label that every in-app caller draws.
`'start'` draws the label first and the figure beneath it, both start-aligned, with the figure in the monospace face at 14px and weight 500, the heaviest weight the shipped mono face has; any other value draws `'default'`.
`StatBox` MUST take an optional `frame` that is `'box'` or `'none'`, defaulting to `'box'`: `'none'` MUST draw the figure over its label with no border, ground, corner or padding, for a card that already frames it, MUST keep the layout, every tone's ink and the note, and MUST draw the `danger` tone's ink without its edge or fill; any other value draws `'box'`.
`StatBox` MUST take an optional `note`, text, drawn after the figure and label in either layout at 10px, wrapping at the box's width and never clipped, in `--fab-text-muted`, or `--fab-danger-text` in the `danger` tone; an empty `note` draws nothing.
In the `danger` tone the label MUST ink `--fab-text-secondary` in place of the `Kicker`'s muted ink, which falls under 4.5:1 on the danger fill over `--fab-bg-2`.
The DOM order MUST be the visual order: figure then label at `'default'`, label then figure at `'start'`, and the note last in both.
The box MUST NOT add a role, an accessible name or a heading, so a screen reader reads each piece once, as written, in that order.
Both layouts and the note MUST use theme tokens only, and every ink MUST clear 4.5:1 on the box's own fill and on its danger fill over `--fab-bg-0`, `--fab-bg-1`, `--fab-bg-2` and `--fab-surface` in all seven palettes.
No in-app caller passes `layout` or `note`: the axis exists for the published `StatBox`, whose companion draws label-first tiles with a note line in two places.
`StatBox` MUST take an optional `children` snippet, drawn after the figure and label and before the note in either layout, in a band that is a one-column grid as wide as the box's content, spacing its children by `--fab-space-1`, `--fab-space-2` below the figure and label.
Unset draws no band, so every in-app caller, none of which passes it, draws the same elements as before.
The band adds no role and no name, so a `FillBar`, which has neither, drawn there as a progress tile's 4px track leaves the box read once, as written.

#### Scenario: A caller passes neither key

- **WHEN** a stat box is drawn without `layout` or `note`
- **THEN** it draws the same elements, in the same order, as it did before the axis existed

#### Scenario: A caller passes a layout outside the set

- **WHEN** a stat box is drawn with `layout` `'center'`, `'Start'`, `' start'` or the number 1
- **THEN** it draws the `'default'` layout

#### Scenario: A stat box is read by a screen reader

- **WHEN** a stat box is drawn at `'start'` with a `note`
- **THEN** its text is read as the label, the figure, then the note
- **AND** no element of the box carries a role, an `aria-label`, an `aria-labelledby` or a `title`

#### Scenario: A progress tile draws its track in the band

- **WHEN** a published stat box is mounted with `children` and a published `FillBar` at `density` `thin` in its slot
- **THEN** the bar spans the box's content width, `--fab-space-2` below the figure and label, in either layout
- **AND** the box's text is read as its layout's order with no name added

#### Scenario: A note is inked

- **WHEN** a note is drawn in the `danger` tone on any page ground
- **THEN** it inks `--fab-danger-text` and clears 4.5:1 on the danger fill in all seven palettes
- **AND** the label inks `--fab-text-secondary` and clears 4.5:1 there too

### Requirement: A stepper's rungs keep every pointer target at 24px

`Stepper` MUST take a `size` that is `26`, as a number or its string, which draws a horizontal stepper 26px tall and as wide as the default, with no padding inside its 1px edge, so each step button fills a 24 by 24 cell to that edge and the input a 24px-tall one.
It MUST take a `size` that is `34`, as a number or its string, which draws the toolbar rung, level with the 34px `Field`, `Select`, `SearchField` and `SegmentedControl`: a horizontal stepper 34px tall and as wide as the default, with the default 2px padding inside its 1px edge, the input filling the 28px row as it does under `fill`, and each step button the default 22px face inside its 24 by 24 pointer target, its keyboard ring placed as at the default rung.
Any other value MUST draw the default 28px stepper, and `density` `'comfortable'` the 30px one; each rung outranks `density` and sets `fill`'s height, 26px or 34px, and a filled stepper with no rung stays 38px tall.
The group's corner is its band's: 7 at the 26, 28 and 30px groups, and 9 at the toolbar rung, filled or not, level with the 34px controls it sits beside; a filled stepper with no rung keeps 7 at 38px, as the library's stepper entry states.
Under `fill` the input's own width MUST NOT hold its column wider than the buttons' row, so a filled stepper in a flex row or grid column narrows with the room it is given.
No rung below 26 is published, because one would put a step button under its 24 by 24 pointer target (WCAG 2.2 success criterion 2.5.8).
No in-app caller passes either rung: they exist for the published `Stepper`, whose companions draw a 26px quantity stepper inside a 38px row and a stepper in a row of 34px toolbar controls.

#### Scenario: A dense stepper is pressed at its edge

- **WHEN** a published stepper at `size` `26` is hit-tested at its decrement button's outermost pixel and at the pixel beyond it
- **THEN** the pointer lands on the button, and then on the stepper's own edge

#### Scenario: A toolbar stepper stands level with its row

- **WHEN** a published stepper at `size` `34` is drawn, filled or not
- **THEN** it is 34px tall, its input fills the 28px row, and each step button's pointer target is 24 by 24 centred in that row

#### Scenario: A filled stepper narrows with its column

- **WHEN** a filled stepper sits in a flex row or grid column narrower than its input's own width
- **THEN** the stepper ends inside the column, its input taking only the room the two buttons leave

### Requirement: A stepper paints its own invalid state

`Stepper` MUST draw its invalid face whenever its input carries `aria-invalid='true'`: its group edge in `--fab-danger-border` on a `--fab-danger-soft` ground at every rung and density.
A vertical stepper, which draws no group edge, gives that face to its input, at the same size.
The face persists under `disabled` and beside the focus ring, and the value keeps its `--fab-text` ink.
No caller restates it.

#### Scenario: A stepper whose value is refused

- **WHEN** a stepper at any rung, density or orientation carries `aria-invalid='true'` on its input
- **THEN** its group edge, or a vertical stepper's input edge, inks `--fab-danger-border` on `--fab-danger-soft`
- **AND** its box is the size the valid stepper draws and its value inks `--fab-text`

### Requirement: Field-sized empty states match their associated controls

`EmptyState` MUST offer an opt-in `field` presentation, defaulting to false, with full control width and a 34px border-box height using tokenized low padding.
Gathering task and event editors MUST use it for empty Biome, Time of day and Weather selections, preserving the non-interactive dashed empty-state semantics and existing typography.
Environment realm and biome membership selections MUST use the same presentation when empty, with their native add-selects at the matching 34px height.
Ordinary empty panels draw the `<Empty>` specimen for their form.
Required-tool membership chips MUST keep their thumbnail and name on one row, ellipsize long names with the full label available, and retain a visible, accessible remove control.

#### Scenario: A gathering availability selection is empty

- **WHEN** a task or event has no selection for an availability field
- **THEN** its empty placeholder matches the dropdown above in width and 34px height
- **AND** selecting a condition replaces the placeholder with a removable membership chip
- **AND** removing the last condition restores the field-sized placeholder

#### Scenario: An environment membership selection is empty

- **WHEN** an environment has no selected realms or biomes and the associated add-select is available
- **THEN** its empty placeholder matches that select in full width and 34px height
- **AND** adding a member replaces the placeholder with a removable chip, and removing the last member restores it
- **AND** the separate guidance shown when no realms exist retains its existing presentation without a dropdown

### Requirement: The no-state panel draws its library specimen

`EmptyState`'s hero (central) panel MUST draw the `<Empty>` specimen: a 1px dashed `--fab-border-strong` edge at radius 11 padded `--fab-space-4`, a 38px radius-9 `--fab-bg-3` tile carrying a 15px `--fab-text-secondary` glyph, a serif 15px/600 `--fab-text` title, and a 10.5px hint capped at 34ch.
Its `filtered` panel MUST draw the specimen's hint-and-way-out panel, with no tile or title, on the same edge, radius, padding and stack gap, in `--fab-text-muted`, and its hint is plain text carrying no emphasis.
`compact`, `inline`, `note`, `field` and `fill` MUST each match a drawn unit of the `<Empty>` entry.
A caller MUST NOT restate the panel's edge, tile, title or hint, though it MAY place it (width, grid column, minimum height); a caller that mirrors a form for a sibling state follows that form's geometry and inks and varies only the state's hue.

#### Scenario: The hero panel is measured against its specimen

- **WHEN** `manager-published-leaves-specimen` renders the hero and filtered panels
- **THEN** the hero's edge is 1px `--fab-border-strong`, its tile 38px on `--fab-bg-3`, and its title 15px in `--fab-text`
- **AND** the filtered panel pads 16px on the same 1px `--fab-border-strong` edge with an 8px stack gap and a 10.5px muted hint

### Requirement: Every interactive primitive declares its full state set

An interactive primitive MUST declare rest, hover, focus-visible and disabled, and MUST declare readonly, invalid, loading and empty wherever they apply.
`Button`'s `busy` sets `aria-busy` and `aria-disabled` and never `disabled`; the caller changes `children`, because the primitive draws no busy label.
`Button`'s `unavailable` is the readable disabled form this specification requires of a control that is unavailable but must stay readable: it sets `aria-disabled` and `is-unavailable` and never `disabled`, draws the disabled face and refuses the press as `busy` does, and its caller states the reason through `description`.
`IconButton`'s `unavailable` is the same form for the icon button, `aria-disabled` and `is-unavailable` beside its role, never `disabled`, the press refused, so a table row's unavailable action stays focusable and its `description` states why.
`StatusToggle`'s `unavailable` is the same form for the switch's button host: `aria-disabled` and the sheet's `is-disabled` class face, never `disabled`, the press refused; `ToggleCard` passes it to its switch, whose sub-line is the description that states why.
Because the switch keeps its Tab stop, the face MUST dim the track and reading to 0.45 and never the button, whose keyboard ring then keeps its full strength (`status-toggle-unavailable-ring-rendered.test.js`).
`Button`'s `pressed` declares the toggle's pressed state: `true` or `false` writes `aria-pressed` and `true` adds `is-pressed`, a solid accent tile in `--fab-on-accent` ink, which outranks every role at rest and under the pointer, and any other value writes neither, so a caller's own `aria-pressed` through rest keeps the face it draws.
The pressed face MUST differ from the keyboard ring by more than an outline, MUST stay distinct under `forced-colors: active`, and MUST stay visible beside `disabled`; its label clears 4.5:1, its edge 3:1 on the four grounds and its fill 3:1 against every unpressed role but `primary`'s in every palette, and `tests/components/button-pressed-rendered.test.js` measures each in Chromium.
A toggle is `neutral` or `ghost`, because with any other role the pressed face replaces that role's own face and its verb colour.
Its `info` role, `is-info-action`, is the info family's soft face for a verb that writes no record.
Its `accent` role, `is-accent-action`, is the outlined accent face for the forward verb, `--fab-accent-text` on no fill inside a `--fab-accent` edge that clears 3:1 on the four grounds, filled `--fab-accent-soft` under the pointer, and its `urgent` role, `is-urgent-action`, the solid accent tile for the one verb that is due now, the pressed face's colours at rest and under the pointer.
A view MUST NOT show an `urgent` button and a pressed toggle together, and an `urgent` button MUST carry a glyph, because its urgency is otherwise colour alone; under `forced-colors: active` it is repainted as a plain button, and the keyboard ring of a focused `urgent` or pressed button MUST be a system colour, CanvasText, because the pressed face's opt-out from forcing reaches its outline too.
Each draws its face only while enabled, so `disabled` draws the disabled face over either, and `accent` has no in-app caller while `urgent`'s is the Downtime preview's call to action; `tests/components/button-accent-urgent-rendered.test.js` measures both in Chromium.
Its `confirm` role, `is-confirm-action`, is the outlined success face for the confirming verb that is not its screen's commit: `--fab-success-text` on no fill inside a `--fab-success-strong` edge, filled `--fab-success-soft` under the pointer, because `--fab-success` falls short as its label and edge in `foundry-native`.
A `confirm` button's caller passes `icon`, because it is told from `neutral` by an opaque edge and, where the palette allows, a green hue, and Fabricate enforces no glyph.
It draws its face only while enabled, is repainted as a plain button under `forced-colors: active`, keeps the accent ring 2px clear of its edge, and has no in-app caller.
`tests/components/button-confirm-tinted-rendered.test.js` measures it in Chromium.
Every role's label, edge and tile over the five tinted fills on the four grounds is measured in Chromium by the same suite.
`ArmedDangerButton` draws its busy face through that prop, so a confirmed write keeps the control focused and refuses a second press, and only its own `disabled` disables it natively.
`ArmedDangerButton` has two armed faces: one button, and, when it is given a `keepLabel`, an inline confirm row.
The row holds an optional visible `consequence` sentence, an optional `field` slot, a ghost keep control and the confirm, all at `Button`'s 28 rung (`size` gains `'28'`), and the confirm is `Button` at `role="danger"` or, with `tone="accent"`, at `role="primary"`.
An accent confirm that names no glyph MUST draw `fa-check`, not the warning triangle, which misreads a confirm that destroys nothing.
The controls sit `--fab-space-2` apart, the keep control and the confirm stay together on one line while the row can hold both, and a narrow row wraps its sentence above them, drops the `field` to its own line before it separates them, and stacks them, the keep control first, only where they cannot share a line, with no overflow.
Without a `consequence`, the group takes `armedAriaLabel` as its name, and with neither it has no `role`.
The row draws no card or well, and the caller sets it in its own.
The caller drives `armed`: the row draws while it is armed, and `onDisarm` reports Escape, the keep control and focus leaving the row.
Focus MUST move to the row's confirm when the control arms.
A panel opened from the `field` slot counts as inside the row, and an Escape that panel consumes MUST NOT disarm it.
A busy row MUST disarm nothing, and a disabled confirm MUST draw `Button`'s unavailable face, never native `disabled`, so the row keeps its focus.
A control given no `keepLabel` MUST draw exactly the single-button markup it drew before the row existed.
A disabled `ArmedDangerButton` MUST draw `Button`'s disabled face whether or not it is armed; the armed fill MUST paint only an enabled control, and an armed control's hover ink MUST reach 4.5:1 against the fill it hovers on.
Any surface rendered from an asynchronous store — a browse list, a table, a rail section — declares LOADING and ERROR, because a store-fed surface reaches both states in ordinary use and a component that renders neither shows an empty list for a failure.
Focus MUST be expressed as `:focus-visible` and never `:focus`, so a pointer activation does not ring.
`tests/components/design-system-debt-ratchets.test.js` holds that rule across both stylesheet corpora, judging each compound of a selector list separately.
Its one exemption is SUPPRESSING Foundry core's own focus ring, which the global sheet does for ONE root — `.fabricate` itself, the shared module root every Fabricate window emits — and it is recognised by the SHAPE of that block — one root class crossed with a published list of element targets — rather than by naming lines, so appending a sixth selector to an exempt block breaks the shape instead of inheriting the exemption.
It named five roots until the three interactables windows and the roll-prompt dialog had their copies deleted, and the rule that reduction establishes is general: a per-area copy of a suppression the module root already writes reaches the same elements at the same rank, so which one paints is decided by source order rather than by anything a reader of either block can see, and the copy is deleted by the change that proves the module rule reaches it.
The licence extends to COPIES and not to VARIANTS.
Where an area rule declares a DIFFERENT treatment it is not a copy and it survives while it has a carrier.
So the dialog left the reset exemption and stayed in the ring population in the same commit, and the ratchet cannot tell the two cases apart on its own — its population is keyed on ELEMENTS, which is the part a variant shares with the rule it varies from, so membership is never a licence to delete.
A TEXT FIELD — a text-like `input` or a `textarea` — is the module ring's one stated variant: its ring is a 1px accent `outline` at a NEGATIVE offset, drawn on the field's own border, because the outset ring on a field flush with a scrolling ancestor loses its left and right arms to that ancestor's clip.
The variant adds no glow and no second line: a field whose wrapper draws the box suppresses the input's own ring and lights the wrapper's border while the field inside holds focus, so an inset shadow on the input would paint a box inside the box.
The `Field` family, the compact search field and the chance slider's percent half copy that variant rather than the outset ring — the default search field is a wrapper-drawn field, whose shell takes the full accent on `:focus-within` — and every input that is not text-like — a checkbox, a radio, a range, a colour, a file and the four button types — keeps the outset one.
A text field's validation ring is inset the same way, at its own 2px width.
The variant has three stated exceptions and no others.
The `Stepper` input keeps its own ring, 2px at a 1px offset, which its scoped rule draws around the value between the two adjuncts, and its `−`/`+` adjuncts draw the same 2px accent ring at a 1px offset; in the default horizontal row each sits at offset 0, the input's unless it fills its row and the adjuncts' unless the density is comfortable, and at the dense `size` `26` each sits at offset -1px, straddling the part's edge inside the stepper's outer edge.
A text input carrying a `tabindex` attribute still matches the module ring's `[tabindex]` leg at (0,3,0) and keeps the outset ring, which is stated here rather than chased with a fourth selector.
A wrapper-drawn field draws no ring on its input at all: its wrapper takes the full accent on `:focus-within`, and a wrapper whose specimen rests on the partial accent — the requirement row's search — keeps it whenever its field is not focused.
While a text field holds focus its placeholder is not drawn, because the caret is painted at the text origin, over the placeholder's first glyph.
An auto-focused field therefore never draws its placeholder, and that is accepted rather than opted out of: the shared picker's search is named by its trigger and its `aria-label`, and an opt-out would put the caret back over the glyph.
The `Stepper` input's unset placeholder inks `--fab-text-muted` while the input is not keyboard-focused, and clears 4.5:1 in all seven themes on its soft well over `--fab-bg-1`, `--fab-bg-2` and `--fab-surface`.
A borderless input inside a box-drawing wrapper MUST stretch to that wrapper's height rather than size to its own text line, because an input exactly one line tall clips the caret an empty field draws.
Readonly is DISTINCT from disabled: a readonly control takes focus and refuses edit, while a disabled control does not take focus.
A focus SUPPRESSION and the ring that replaces it are a PAIR, and their element lists MUST stay identical, or an element type is stripped of a ring by the first half and given none by the second.
Foundry core also rings the STATE class `.active` exactly as it rings `:focus`, so a module that uses `.active` as its own selected marker MUST normalise that class alongside the focus reset and at the same rank — otherwise core's ring rides along with selection and merely hides while the element is focused, appearing the moment focus moves elsewhere.
A programmatic `.focus()` that follows a pointer activation matches `:focus` and NOT `:focus-visible`, so the pair has a hole: a control focused that way is stripped by the suppressing half and supplied by neither, and the surface that moves focus programmatically MUST stamp its own marker attribute for a third rule to paint.

The expression field (`RollDataExpressionInput`) draws no box, so the faces of its input that a box carries are its host's.
Its rest face is `Field`'s box, the recipe row's amount box, or the manager's free-text baseline.
Its focus-visible ring is the module's inset text-field ring, drawn by the module's baseline rule for a text input (`styles/fabricate-base.css`), which `Field` restates for a bare host, and never by this component.
Its disabled face is the manager baseline's `:disabled` rule, so a host outside a manager root owes one.
Its invalid face is the caller's own rule on `[aria-invalid='true']`, since the manager's baseline draws none and `Field`'s box draws one only under its `invalid` and the control's own `aria-invalid`.
No text input draws a hover face.
It declares `disabled`, which disables its input and every token together and leaves its reading drawn, and it takes the invalid state as `aria-invalid` on its rest spread.
A host MUST stack the input and its row in a column that states the gap between them, as `Field` does at 6px, and MUST host the field outside a `<label>` when it passes `tokens` or `resolve`, because a label would take every token, the reading and the status text into the field's name.

The switch dims to opacity 0.45 when disabled on all three hosts and draws no hover face; an enabled off switch's hover changes its border only.
Under forced colours the track and knob set `forced-color-adjust: none`: off is a `Canvas` track with a `CanvasText` edge and knob, on is a `Highlight` track and edge with a `HighlightText` knob, and disabled is `GrayText` at opacity 1 — a disabled off switch keeps its `Canvas` track with a `GrayText` edge and knob, a disabled on switch fills its track `GrayText` with a `Canvas` knob, and its reading is `GrayText`.

A loading control MUST set `aria-busy` and change its label or text.
A spinner alone is insufficient because Foundry's bundled Font Awesome disables `fa-spin` under `prefers-reduced-motion` and every shipped spinner is `aria-hidden`, so a motion-only busy state is conveyed to a reduced-motion user by nothing at all.

Motion MUST be `--fab-motion-control`, declared once in the sheet's `:root` as `140ms ease`, on a control's state change, and nothing else animates.
A press nudge, and a hover or focus reveal of a control, are control state changes; a hover lift, an entrance fade and a shadow transition are not, and are not drawn.
A transition MUST name the properties its state changes, never `all`, and MUST carry no duration or timing function of its own.
The sheet's one `@media (prefers-reduced-motion: reduce)` block MUST remove every transition, by `transition: none !important` on `.fabricate`, the chat cards and the canvas prompt and everything inside them, and a component MUST NOT write a reduced-motion block of its own.
Every sheet transition MUST sit under one of those roots, and a Svelte `<style>` block mounts inside them.
Three Fabricate surfaces draw outside every root and carry no motion today: the environment dialog, the player character types menu and the compendium directory context menu; giving one a transition means rooting it first.
Any state that animated MUST remain readable when it does not.
The block resets no `animation`, because no keyframes ship and Foundry already stills `fa-spin`.
`tests/components/motion-token-gate.test.js` holds the rule across the sheet and every Svelte `<style>` under `src/`, player apps included.
The same gate fails a Svelte motion directive or import, a script-set `transition`, an `animate()` call, an inline `transition`, `@keyframes` and `scroll-behavior: smooth` under `src/`.

The chip's RECESSIVE TONES are one ladder rather than a set of percentages, and the order is `secondary` → `neutral` → `subtle` → `muted`, loudest to quietest: `secondary` names the rule the GM is reading, `neutral` a fact merely present, `subtle` a quiet non-actionable state, and `muted` something unavailable.
The quantity that orders them is the CONTRAST of each ink composited over that theme's own ground — never an alpha and never a channel, because the themes do not agree on a model and an alpha comparison ties three of the four — and a caller routes by that MEANING rather than by matching a tone name to a token name, since the names deliberately do not track the tokens.

A SELECTED face is a FILL and an EDGE.
A swatch whose fill IS its value is the one exception: its selected mark MUST be a ring drawn as `box-shadow`, never an outline, at 3:1 against every swatch on all seven themes: the popover tile's is the one inset ring, and `TintSwatches`' is two tones, the `--fab-biome-icon-foreground` inset ring and an outer 2px `--fab-text` ring in the cell's padding, so that on every swatch and every ground one of the two clears 3:1 (the No-colour cell's ring is `--fab-text`, at 3:1 against its `--fab-bg-3` ground), while pointer hover keeps the outset ring and never takes a fill, keyboard focus takes the keyboard cursor's inset outline, drawn on the cell's edge clear of the swatch so it composes with the selected mark's inset ring, and no tick is drawn (`TintPicker` and `TintSwatches`).
The No-colour cell's slash inks `--fab-text-secondary` and clears 3:1 against its `--fab-bg-3` ground on all seven themes.
In the popover the swatch is the content of a square tile of the picker's grid form: the selected tile states its own ground, `--fab-surface-soft`, by the descendant rule the square-tile rule reserves for a caller, so the inset ring is the mark; the cursor and hover are the square tile's own.
The inline strip's cells, `TintSwatches`' radios, keep the states above.
A SQUARE TILE in the picker's grid form is the second exception to the fill-and-edge rule: it is a text-free glyph or image whose tile is the cell, so its selected mark is the `--fab-surface-active` ground alone under the tile's ordinary 1px `--fab-border`, the keyboard cursor is the inset accent outline, and pointer hover is an outset 2px accent outline at a 1px offset and never a fill.
A caller that marks selection inside the tile's own content (a swatch's inset ring) states its own ground as a descendant rule from its `popoverClass` (see the picker requirement), so the tile's ground does not compete with that mark.
A leading inset bar is a single-select affordance and MUST NOT be drawn on a list that admits more than one answer, because several rows carry the selected state at once and a bar on each of them claims a singularity the list does not have.
So a selected row takes `--fab-surface-active` behind `--fab-accent-border`.
`ListRow` draws the bar only where its caller opts in with `selectionMark: 'bar'`, a caller that knows its list takes one answer; its default draws none, and no caller of a multi-select list passes it.
The bar is the 3px `--fab-accent` leading inset bar the tree table's selected row draws, which clears 3:1 against the selected wash and the danger fill over the four page grounds in every palette, and a selected danger row draws it beside its accent ring (`list-row-selection-bar-contrast.test.js`).
A radio card group draws no bar either: its one answer is the chosen card's `--fab-accent-border` edge over `--fab-surface-soft` and its radio's 4px accent ring.
Joining a multi-select row to a radio card's selected treatment is the shape this rule exists to prevent, and it is cheap to reach because the two rows are otherwise near-identical.

A KEYBOARD CURSOR is a fourth state and takes a different CHANNEL rather than a fourth fill rung.
The three fill rungs are exhausted by a listbox that also marks a current value — rest, hover, and the marked row — and a row can be the cursor AND the marked value AND hovered at once, so a fill would either invent a rung or erase the selected face on the row that most needs both.
The cursor is `outline: 2px solid var(--fab-accent)` at a NEGATIVE offset, which composes over any fill instead of replacing it and is told apart from the module's focus ring by the SIGN of the offset.

A COROLLARY a reviewer must be able to check: a translucent token's RENDERED colour is a function of its backdrop, so moving a surface between background rungs changes every translucent declaration on it even when the declaration is retained verbatim.
An adoption that moves a panel MUST enumerate them, and a retained declaration whose composited colour has moved is a licensed change rather than an unchanged one.

#### Scenario: A multi-select list marks the rows a GM has chosen

- **WHEN** a list lets more than one row be selected at once
- **THEN** each selected row takes a tinted fill and an accent border
- **AND** it draws no leading inset bar, whatever a single-select list beside it draws

#### Scenario: A single-select list of rows marks its one answer

- **WHEN** a caller draws a single-select list of `ListRow`s with `selectionMark: 'bar'` and one row `selected`
- **THEN** that row draws the 3px accent start bar over its selected face, and every other row draws none
- **AND** the same list drawn without `selectionMark`, or a multi-select list, draws no bar

#### Scenario: A control enters a pending state

- **WHEN** a control begins an operation that takes perceptible time
- **THEN** it sets `aria-busy` and changes its label
- **AND** any spinner it renders is decorative and `aria-hidden`

#### Scenario: A confirmed destructive write keeps its focus

- **WHEN** a GM confirms an armed `ArmedDangerButton` and its caller sets `busy`
- **THEN** the control keeps keyboard focus, carries `aria-busy` and `aria-disabled` and no `disabled`, and its label and accessible name read its `busyLabel`
- **AND** a press while it is busy confirms nothing

#### Scenario: An armed control with a keep label draws a confirm row

- **WHEN** an `ArmedDangerButton` is armed with a `keepLabel`, a `consequence` and a `tone` of `accent`
- **THEN** it draws a group named by the sentence, holding a ghost keep control and a primary confirm at the 28 rung, and focus is on the confirm
- **AND** Escape, the keep control, or focus leaving the row calls `onDisarm`, and focus in a panel opened from the `field` slot does not

#### Scenario: An Escape a field panel consumes leaves the row armed

- **WHEN** the panel opened from the row's `field` slot closes on an Escape it consumes
- **THEN** `onDisarm` is not called, and the next Escape, which no panel holds, calls it

#### Scenario: A control with no keep label is unchanged

- **WHEN** an `ArmedDangerButton` is armed with no `keepLabel`
- **THEN** it draws the single `Button` it always drew, with no group and no keep control

#### Scenario: A disabled armed control draws the disabled face

- **WHEN** an `ArmedDangerButton` is rendered armed with `disabled` set
- **THEN** it keeps `data-armed="true"` and its armed label, and draws `Button`'s disabled face rather than the `--fab-danger` fill

#### Scenario: A change writes its own motion

- **WHEN** a change writes a literal duration or timing function on a transition or animation, or a scoped reduced-motion block
- **THEN** `motion-token-gate` fails it
- **AND** a control's state transition that names its property and reads `--fab-motion-control` passes

#### Scenario: A switch is disabled

- **WHEN** a switch is disabled outside forced colours
- **THEN** it renders at opacity 0.45 and draws no hover face

#### Scenario: Forced colours are active

- **WHEN** forced colours are active
- **THEN** a switch's on and off differ in track fill, knob colour and knob position, and a disabled switch draws in `GrayText` at full opacity, filled when on and hollow when off

### Requirement: Naming, announcement and hit targets are component obligations

A control whose visible text is a glyph or a bare number MUST take its accessible name as a REQUIRED prop, named `ariaLabel`, rather than an optional one.
A name composed from a value MUST be derived by a shared helper, because the alternative drifted across 23 call sites before `src/ui/svelte/components/stepperLabels.js` existed.
An element with no role of its own, a `div`, `span` or `p`, MUST NOT carry an `aria-label`, because ARIA 1.2 prohibits naming a generic or paragraph and most screen readers drop the name.
It takes a role that supports one, `group` for a set of controls or chips and `img` for a chip whose label replaces its text, or its name moves into visually hidden text; `tests/aria-label-generic-elements.test.js` fails a new offender.
Some sites in oversized files stay listed in that test until the file-size ratchet admits a role line, and the list can only shrink.
A stage group (`StageBars`) takes exactly one naming route, `ariaLabel` or `ariaLabelledBy`, the latter where the caller renders the kicker.
A search field (`SearchField`) takes exactly one naming route, `label`, `ariaLabel` or `ariaLabelledBy`: `label` renders its root as `<Field as="label">`, so the input has exactly one label and the caption is its name.
A search field's count that is too short to say what it counts, as "1/9", MAY take a spoken form, `countSpokenLabel`, as "1 of 9 characters": with both given the count region MUST hold the spoken form as visually hidden text and hide the short count from assistive technology, so the region is heard once, as the sentence, and the spoken form takes no room in the shell; a spoken form with no non-blank count MUST draw nothing of its own.
A typeahead (`Typeahead`) takes exactly one of the same three, hands it to its field, and names its suggestion list by the same route, so the list and the field cannot read differently.
A bar is named by its stage's `label`, else its `name`; the one bar of a one-stage group with neither takes the group's own name, because "Stage 1 of 1" states a position where there is nothing to choose between.
An unnamed stage of several has no name, so its caller passes `label`: `RunProgress` passes "Stage n of m" through the `FABRICATE.Common.StageBars.Unnamed` key.
A bar's reading is its stage's `valueText` where the caller passes a non-empty one and its percentage otherwise: `RunProgress` passes "p%, stage n of m" through the `FABRICATE.Common.StageBars.Position` key for each named stage of several, whose name states no position, and none for an unnamed one, whose label does; `p` is the stage's whole percent, truncated, so a stage short of done never reads 100%.
A bar's `aria-valuenow` is that same truncated whole percent, whatever the caller passes, so the bars of one group read their percentage alike.
A stage whose `status` is `failed` paints its fill `danger` at any value, ahead of the filled and current tones, and carries `data-stage-bars-state="danger"`; `StageBars` writes no words, so its caller states the failure in the stage's `valueText`.
`RunProgress` forwards each stage's `status` and reads a failed stage as "p%, failed", or as "p%, stage n of m, failed" for a named stage of several, through the `FABRICATE.Common.StageBars.Failed` keys.
`RunProgress` takes a `note`, a muted line beside its kicker after any blocker, carrying its own hook, which describes the track group through `aria-describedby`.
A meter's `marks` draw a 2×12px tick over its track at each mark and the mark's mono figure in a 12px row beneath, hidden from assistive technology; a mark whose value is not a finite number in `[0, max]` is not drawn, and an empty list draws what the meter drew before marks.
A reached mark takes the accent, and its caller states it in the mark's `label`, which is the tick's tooltip, and in the meter's `valueText`, so a reached mark is never told by colour alone.
`marks` is unpublished.
A named stage's caption is ellipsized on overflow with its stage's name as its `title`, as an entry's time is; the caption stays `aria-hidden`, so the title is a pointer affordance and the bar's own name is what is announced.
A stage's `shares` draw its fill as `FillBar`'s shares, in place of its state's paint, and the `thin` track draws each bar borderless on `--fab-bg-3` at 6px, where its state paints read under 3:1 in some palettes, so the current stage's `aria-current` and its caller's text, never a colour, say which stage is being worked and which are done.
A stage's `title` is its bar's `data-tooltip-text`, numbered or not; the bar takes no focus, so the tooltip is a pointer-only hint and never the only carrier of the stage's state, which its `label`, `valueText` and its caller's text state.
A centred `FillBar`'s `neutralBand` draws a reading inside the band, its edge included, in the `neutral` ink, and under forced colours as a hollow ring where a reading beyond it is solid, so the band is told by shape and the sign by side and never by colour alone, but for a fill a few pixels wide, which has no room for the ring; the bar announces nothing, so its caller states the reading and its band as text.
Under forced colours a `FillBar`'s fill MUST be drawn solid in the system text colour, a single, stacked, caller-coloured and centred fill alike but for a banded bar's fill within its band, which is a hollow ring, and a `thin` track MUST keep a 1px edge in that colour drawn outside its box as an outline, so the bar's extent is seen where the user agent would paint the fill to the ground (`fill-bar-forced-colours-rendered.test.js`).
Under forced colours a `FillBar`'s adjacent shares MUST be parted by a 1px `Canvas` line, drawn as an inset shadow so no share changes width, and a `StageBars` track marked `aria-current` MUST draw a 2px `Highlight` outline, so the split and the current stage are told where every fill is the text colour; neither is drawn outside forced colours (`stage-bars-forms-rendered.test.js`).
A centred bar draws no midpoint mark in any mode, because its fill starts at the midpoint, so the side it grows to tells the sign without colour.
A rule's sentence (`RuleSentence`) is assembled from keys and never handed a string: a fragment mid-sentence takes its own key for its casing rather than a lowered string, so a tier a GM named keeps its capital, and a rule with a missing clause, an unknown key or an unfilled placeholder reads as its `missingClauseKey` sentence rather than as half a rule.
A set picker (`SetPicker`) takes exactly one naming route, `label` or `ariaLabel`, for its token group and its panel alike, and its overflow count is a button named "and N more" by a key rather than by its `+N` glyph.
A `trigger` snippet handed to a set picker names its own button, exactly as one handed to `SearchablePopover` does, and passes neither `addLabel` nor `addProps`, which belong to the dashed Add it replaces.
A set picker's `ariaDescribedBy` is the id of the text describing its dashed Add, such as a caller's fault line, and is omitted rather than emitted empty, so an absent description points at no element.
A rail section (`Rail`) is a `group` named by its kicker `label`, or an unnamed `<section>` when it has none, and never a `region`, because a column of named landmarks would bury the screen's own.
A log list (`LogList`) is a `list` named by its required `ariaLabel`; an entry it opens is a button pressed while it is the selected entry, and an entry's outcome is a `Chip` saying its label as a visible word with its glyph, so an outcome is never told by colour alone.
An entry's time MUST be set in the mono face at 9.5px and weight 400 in `--fab-text-muted`, and in `--fab-text-secondary` while an open, unselected entry is hovered, and each ink clears 4.5:1 on the ground it is drawn on; it is ellipsized on overflow with the whole time as its `title`.
A failed entry that is open, unselected and hovered MUST keep its danger hue and rise a visible step, mixing `--fab-danger-soft` 90% toward the opaque `--fab-danger` rather than taking the neutral hover ground, and its time clears 4.5:1 on that ground in all seven themes.
`LogList` takes `rowActions` (`{id, label, icon, role?: neutral|ghost|danger|ghost-danger, disabled?, disabledReason?}`), `onRowAction(key, actionId)` and `idStem`, plus entry `sub`, entry `chips` (`{label, icon?, tone?}`), drawn as a Chip run under the line, and entry `icon`/`ink`: with no `art`, the entry leads with a `Medallion` glyph in that ink.
A log list's action is a button named by its `label` and described by the entry's text; a press MUST NOT open the entry, and a disabled action keeps focus as `aria-disabled` and says its reason.
An entry's `actions` overrides `rowActions`, and `[]` draws none; when both the `action` snippet and `rowActions` are given, the data actions win.
A log list caller that passes none of these renders the entry's line, its outcome chip beside the name, and its `action` snippet, and no action, chip run or detail (`log-list-row-actions-mounted.test.js`).
A log list entry draws its outcome chip beside its name, then its `tag` (`{label, title?, icon?, tone?}`), an inline `Chip` such as Group, in the prototype's order; a `chips` item takes `struck` for a declined reward and `struckLabel`, final screen-reader text drawn visually hidden after the label, because the strike is drawn only, and `details` (`[{label?, text?, chips?}]`) draws kicker lines under the chip run, a `Kicker` before a sentence or a Chip run.
A `hidden` entry is recessive, on `--fab-bg-1` with a dashed edge and its name in `--fab-text-secondary`, each ink clearing 4.5:1 there (`log-list-time-contrast.test.js`), and its open control and actions stay operable.
The open control takes a zero flex basis, so the actions stay on the entry's line whatever the name's length, and the name is ellipsized instead.
A log list's `layout: 'divided'` is the form for a list inside a caller's frame: its rows MUST draw no edge, corner or fill of their own and MUST be ruled apart by one 1px `--fab-border` rule, the first row unruled, so the frame's edge closes the list.
A divided row leads with its `icon` as a bare glyph in its `ink`, then the name with its outcome and tag chips, then `sub` in `--fab-text-secondary`, and MUST draw `when` at the row's far edge beside its actions; the line wraps whole parts, so `sub` and `when` move under a long name with `when` still at the far edge, and nothing spills past the frame at 480px.
The glyph MUST stay beside the name: a name too long for the room beside it wraps there and is never cut, the line reserving the lead's own width, 14px for a glyph, 22px for art and none without one, so in a 224px column, a 480px Manager's, only `sub` and `when` move to the next line.
It keeps every row state: the selected row on its resting ground with a 2px inset `--fab-accent` edge at its start, so the time keeps its 4.5:1, and under forced colours, which drop that edge, a 2px `Highlight` border there instead, a failed row on its danger fill, a hidden row on `--fab-bg-0` with its name secondary and, as the card's dashed edge, a 1px dashed `--fab-border-strong` rule inside its bounds, and its actions, struck chips, tag and details as the cards draw them; any other `layout` draws the cards (`log-list-divided-mounted.test.js`).
A cross-reference list (`XrefList`) is a `list` named by its own visible label; a row that opens is a button named by its text, the item's name followed by its detail and quantity, and is never pressed, and a row that does not open holds nothing focusable.
A view toggle (`ViewToggle`) is a radio group named by its required `ariaLabel`, and each of its two glyph options is a radio named by its own label prop, `listLabel` or `gridLabel`, and never by its glyph; each option is titled with the same word, the pointer half of that name.
A tier track is an ordered list with an explicit `role="list"`, named by its required `ariaLabel`.
Its current tier carries `aria-current="step"` and its `currentLabel`, every other tier its visually hidden `reachedLabel` or `aheadLabel`.
Chevrons, dots and the current tier's glyph are decorative.
A data table (`DataTable`) is a `<table>` named by its visible caption's heading and count alone, so a search placed in the caption adds nothing to its name; a selected row is marked by `is-selected` on its `<tr>`, which takes a pointer click and never focus, and focus entering any control in the row selects it, so the cell's own button, carrying `aria-current`, is the keyboard path to the same selection.
A DataTable identity row header is the selection button: with no `cell` snippet, a selectable table's `rowHeader` column of `identity` cells draws each identity inside that button, named by its label and `sub`, never by the tile's initials (`data-table-identity-mounted.test.js`).
`AppTitleBar`'s bar, premium badge and status MUST NOT carry `aria-label` on an element without a role; each name is visually hidden text: the mark's visible word is `aria-hidden` beside its read name, which is also its `title`, and the status reads a visually hidden prefix before its visible value, which is its `title`.
`TintPicker`'s inline strip is `TintSwatches`, a `radiogroup` named by the palette label whose swatches are `radio`s, each named by its tint in `aria-label` and `title` and carrying `aria-checked`, true on the checked swatch alone.
`TintSwatches` MUST be one Tab stop, the checked radio or else the first.
ArrowRight and ArrowDown move focus to the next swatch and ArrowLeft and ArrowUp to the previous, wrapping at each end, with Left and Right swapped under `direction: rtl`.
Home and End move it to the first and the last, and each move also chooses that swatch.
Space, Enter and a press choose the focused swatch, and choosing the checked swatch reports nothing.
The `TintSwatches` swatch keeps its own ring, the picker's 2px accent outline inset by 2px on the swatch's edge, so it composes with the checked swatch's two-tone ring.
Its palette is Fabricate's tints alone, a subset in a caller's order at most, because the checked ring is measured against those tints; under forced colours each swatch keeps its tint and its ring and the checked swatch's edge takes `Highlight`.
`TintSwatches`' `button` form MUST draw one 38px square button whose fill is the chosen tint, named by its `ariaLabel`, a comma and the chosen tint's name, which opens the picker's grid form below with the strip's tints and names, and a choice there MUST call `onChange` with the tint key as a strip radio does.
That form MUST work with no manager window above it, in a dialog and in a popout, under forced colours its fill keeps the tint and its edge takes `Highlight` under the pointer, and the published `form` key accepts `'strip'` or `'button'` alone, any other value drawing the strip.
Its popover is the picker's grid form: the swatches are square tiles, `option`s of a `listbox` named by the same label, each carrying `aria-selected`, true on the selected tile alone; free hex, where offered, is the panel's caller footer above the key hints, and No colour, where offered, is the picker's `footerAction`.
A switch (`StatusToggle`) announces its state through its closed `semantics` prop.
`pressed`, the default, is for a staged edit that the caller's own Save applies: `aria-pressed` on a plain `<button>`, a toggle button that reports a pressed state.
`switch` is for a press that writes the setting at once: `role="switch"` with `aria-checked`.
Either way the accessible name is the setting's, the same in both states, so a label never inverts with the state.
Every in-app caller keeps `pressed`, because the mounted tests and the Foundry smoke read `aria-pressed` off it; moving one site to `switch` is its own decision, and `tests/status-toggle-source-contract.test.js` holds that no component hand-writes `role="switch"`.
`ToggleCard` passes `semantics` to its switch, and both are published through `game.fabricate.api.ui`, as their groups in `ui-extension-points` state.
A toggle card's closed `tone` (`neutral`, `enabled`, `locked`, `info`) tints it only while it is on: `enabled` wears the success edge and soft fill, `locked` the accent's and `info` the info's, and the glyph takes the success or info text ink where the tone has one.
A toned, on card draws its sub line in `--fab-text-secondary` rather than the muted ink, because the muted ink falls short of 4.5:1 on some tones and grounds in some palettes, and its title in `--fab-text` clears 4.5:1 on every tone's fill over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven palettes.
The switch's accent track clears 3:1 against every tone's fill, and a tone's edge may fall short of 3:1 against the ground, so the tint never carries the state: the switch's `aria-pressed` or `aria-checked` and its track and knob do.
Under forced colours the card's edge is the system's text colour and the switch stays filled when on and hollow when off, and the tint's rules declare no transition of their own.
The Tool editor's system-enabled card keeps its neutral fill and the muted sub ink whatever its `enabled` tone.
An unknown `tone` draws the neutral card and nothing is thrown or coerced.
A switch's `label` passed as a snippet, which is how the published `text` key arrives, is the switch's name, drawn beside the track inside its button under `has-name`, so a press on its words is a press on the switch.
The named form is not held to the 78px cap: its label wraps at its spaces up to its container's width, the button growing taller to hold it, and is never clipped or ellipsised; it is drawn in the container's face and size and in `--fab-text` in both states, so the state is carried by the track and `aria-pressed` or `aria-checked`, never by the label's ink.
The named form keeps the track-only switch's height on one line, its 24px floor a 1px block inset around the 22px track with the host's own button floor still applying, and rounds its keyboard ring at the 24px rung's 6px corner rather than the track's pill, whose ends would cross a wrapped label's lines.
A string `label` stays the 0.74rem bold reading Fabricate's own rows draw beside the track, capped with its button at 78px and ellipsised.
A toggle card's switch MUST be described by its sub line while that line is a non-blank string, through `aria-describedby` onto the line's own per-instance id, and its name stays the title or `toggleLabel`; a card whose in-app `toggleTitle` is non-blank keeps that native title as the switch's description and writes no `aria-describedby`, because the reference would displace it.

A name-bearing prop MUST NOT default to untranslated text, because a default written into a `$props()` destructuring never reaches `game.i18n` and no world can change it; a localization KEY default is the shape that can.
An `aria-label` bound to a prop that may be empty MUST be written `aria-label={name || undefined}`, because an EMPTY `aria-label` does not fall back to the element's content — it overrides it, so a button reading Delete announces as an unnamed button and a modal opened without a title announces as an unnamed dialog.
`tests/design-system-required-names.test.js` holds both, over the flat primitive directory and every manifest row under `apps/manager/`.

A change with no visible focus consequence MUST be announced through a live region, and focus MUST move BEFORE the announcement is made, because polite speech is cancelled by a focus change.
Reorder announces the moved item, its new position and the total.
A control that DELETES the element holding focus MUST take its destination BEFORE it emits, because deleting the focused node otherwise drops focus to `<body>`, which Foundry reads as an unfocused window.
The order is the next peer's control, then the previous peer's, then the nearest enclosing fallback hook the CALLER supplies; and because a caller's add trigger is often conditional, the caller owes a SECOND hook on the row itself, carrying `tabindex="-1"` and rendered in the empty state too, since a trigger that exists only while something is left to add disappears in exactly the removal that needs it.
An editable set of tokens owes ONE `aria-live="polite"` summary BESIDE the row and never a region wrapped AROUND it: `aria-relevant` defaults to `additions text`, so a wrapping region announces each added token's entire subtree, its remove button's label included, and announces NOTHING AT ALL on a removal.
The summary states NAMES as well as a count, because "3 selected" does not tell a non-sighted GM which three.
A live region is also announced by its ROLE rather than by `aria-live` alone where the region and its text are INSERTED in one mutation, which is what a notice does: a live region created in the same mutation as its content is not announced and only its later updates are, while a live-region role is recognised on insertion.
The chip that draws a reading MUST NOT itself be a live region: the expression field speaks it through ONE visually hidden `role="status"` region beside its row, mounted while a resolver is passed and empty until an edit.
The region is written once typing has settled, or once focus has returned to the field after a pressed token, and only where the edit changed the reading.
A reading that changes for any other reason is not spoken, and empties the region so the next spoken reading is a change of text.
The reading also describes the field, its id written ahead of the description the caller passes, and the group that names the tokens never holds it.
A control that is unavailable but must stay READABLE takes `aria-disabled` rather than the native `disabled` attribute, and the two failures that decides are defects rather than preferences: several screen readers drop a `disabled` button from the tab order, so a capped or gated control is tabbed past even though its own `aria-describedby` explains why; and `focus()` on a disabled button silently no-ops and drops the keyboard user to `<body>`, which breaks any post-deletion focus destination that lands on it.
The trade is that `aria-disabled` does not suppress the click, so the component's own handler must refuse.

Any element with a bounded width MUST state what a value too long for it does.
The default is to wrap to a stated number of lines and then truncate with an ellipsis, never to expand the container: a long document name and a long localized string are the normal case rather than the exception, and a control that grows with its content moves every control beside it.

Every pointer target MUST offer at least a 24 by 24 pixel hit area, per WCAG 2.2 section 2.5.8.
The hit area MAY exceed the painted area, so a 2px divider still carries a 24px handle and a chromeless remove action is 24px around a 9px glyph.
A control that cannot meet the minimum in a dense row MUST offer a comfortable density its caller can select.
A primary navigation destination is not a dense row and MUST be sized generously: the player app rail is a 72px column whose every item is a 44 by 44 pixel icon well with its label beneath it.
A count pip on such an item is at least 16px and sits on the OUTER CORNER of that well with a 2px ground-coloured ring, never over the glyph — a pip that overlaps the icon destroys the one thing the item is recognised by.
The player rail's pip is `.fabricate-nav .fabricate-app-nav-count` in `styles/fabricate-base.css`, and its ring is a 2px zero-blur ring in `--fab-bg-1`, the rail's ground.

#### Scenario: A primitive renders an icon-only control

- **WHEN** a primitive renders a control whose only visible content is a glyph
- **THEN** its accessible name is a required prop
- **AND** its hit area is at least 24 by 24 pixels

#### Scenario: A screen reader reaches an inline palette cell

- **WHEN** a screen reader reaches an inline palette cell
- **THEN** it announces the colour's name and pressed state
- **AND** only the selected cell announces pressed

#### Scenario: A screen reader reaches a popover palette tile

- **WHEN** a screen reader reaches a tile in the tint popover
- **THEN** it announces the colour's name and selected state within a listbox named by the palette label
- **AND** only the selected tile announces selected

#### Scenario: A log list entry's action is pressed

- **WHEN** a `LogList` entry draws a Hide action from `rowActions` and the user presses it
- **THEN** `onRowAction` is called once with the entry's `key` and `hide`, and `onOpen` is not called
- **AND** the action is named by its `label` and described by the entry's text

#### Scenario: A named stage of several announces its position

- **WHEN** `RunProgress` draws three stages of which only the first is named, Gather, with the first done
- **THEN** Gather's bar carries `aria-valuetext` "100%, stage 1 of 3" and each unnamed bar carries none

### Requirement: Shared primitives share one API convention

Every component under `src/ui/svelte/components/` MUST name its props by the API convention `openspec/specs/design-system/library.html` publishes in its five-rules block; the library holds the convention's wording and this requirement binds it.
The convention fixes the accessible-name props, with `label` reserved for visible text.
`density` as the one density prop, with `size` naming a published ladder rung only.
`tone`.
A `role` prop on `Button`, its verb role, and on `IconButton` the closed subset `neutral | primary | ghost | danger | ghost-danger`.
An ARIA `role` reaches any other primitive's root through `...rest`.
The callback names.
And the passthrough shape of `class` plus a rest spread on the root, `<part>Props` for a fixed sub-element and `<part>DataAttr` for a per-item hook, with an attribute the primitive writes from a declared prop passed by that prop and never through rest.
A prop name outside the convention MUST be carried in the gate's exceptions register with its component and a reason, and a register entry that matches no declared prop MUST fail.
`tests/design-system-api-convention.test.js` is the gate, and it rules on prop NAMES because a `$props()` destructuring declares nothing else; it is a fixed rule, not a ratchet.
Its one ratchet clause holds the spreads a caller writes onto a primitive's tag, because the gate cannot read what a spread carries: a spread new against the base commit fails unless a reasoned `ratchet-exempt(design-system)` marker sits above its tag.
Which densities or tones a member accepts is its specimen's to state and is not gated here.
A component outside that directory is not bound by this requirement, even where it carries a manifest row.

#### Scenario: A primitive declares a retired prop spelling

- **WHEN** a component under `src/ui/svelte/components/` declares a prop the convention retires, such as `dataAttr`
- **THEN** the convention gate fails naming the component and the prop
- **AND** it passes only when the prop is renamed or the register carries it with a reason

### Requirement: An icon button shows its name under pointer and keyboard focus alike

An `IconButton` MUST write its name, or its `tooltip` when one is passed, as plain tooltip text — Foundry's `data-tooltip-text`, which no localize lookup or HTML path reaches — so Foundry's tooltip shows it on pointer hover.
It writes that attribute in every tree, whatever context the tree was mounted with, because the attribute reads no global.
Keyboard focus MUST show the same tooltip in every tree a Fabricate root mounts, and only under `:focus-visible`, so a pointer focus adds no second tooltip.
It opens that tooltip through the `APP_TOOLTIPS` context's facade, `{ show(element, text), hide(element), owns(element), holdDescribedBy(element, read) }`, which reads `game.tooltip` when it is called, so the component reads no Foundry global; the application mixin, the roll prompt host and the published runtime each hand their trees `foundryBridge.js`'s `foundryTooltips` facade, and a tree mounted with none opens no tooltip on focus.
Blur, a click and Escape MUST each close the button's own tooltip and never another element's, and so MUST unmounting the button and an update that changes the text it shows or disables it.
No `IconButton` carries a native `title`: a caller's hand-written `title`, `data-tooltip`, `data-tooltip-html` or raw `data-tooltip-text` suppresses the primitive's own tooltip, on hover and focus alike, rather than stacking a second, and `tests/icon-button-source-contract.test.js` holds the call sites to none beyond its sweep ledger.
`tests/components/icon-button-tooltip-mounted.test.js` is the gate, against a call-recording `game.tooltip`.
A `Button` given `tooltip` and a `Stepper` adjunct given `decrementTooltip` or `incrementTooltip` MUST write and open its hint the same way, through the same facade, which each reads by the registry key `Symbol.for('fabricate.appTooltips')` that `APP_TOOLTIPS` names; a `Button` carrying a caller's own tooltip attribute, `title` or `data-locked` writes none.
A `Button` or `IconButton` given `description` MUST draw it inside the control as an element under `hidden` with `display: none` restated inline as important, because a host rule that sets `display` beats the UA `[hidden]` rule and a drawn element would join the name.
It names that element after the caller's own `aria-describedby` ids, and the facade's `holdDescribedBy` MUST hold that value after `tooltip` while Foundry's tooltip owns the control and alone once it does not, or while the control's tooltip text equals its description, ignoring white space at either end, which a reader would say twice, because Foundry writes `tooltip` alone on open and removes the attribute on close, so the description is read under keyboard focus too.
`tests/components/button-description-rendered.test.js` reads the name and description in Chromium, and `tests/components/button-description-tooltip-rendered.test.js` reads them at each Tab stop with the tooltip open.

An `IconButton`'s `pressed` is a toggle's state: `true` or `false` writes `aria-pressed` and `true` draws the lit `is-pressed` face, and any other value writes neither.
A button that opens a dialog and only reads as set passes the `is-pressed` class instead, so it claims no toggle.
Under forced colours the lit face is the pressed `Button`'s, Highlight behind HighlightText with the repaint opted out, at rest and under the pointer, and its keyboard ring is CanvasText.
The 26px rung is the one a recipe row's subject controls use.

#### Scenario: A user Tabs to an icon button

- **WHEN** a user Tabs to an icon button
- **THEN** its name shows as a tooltip once

#### Scenario: A user clicks an icon button

- **WHEN** the user clicks an icon button
- **THEN** no second tooltip opens

#### Scenario: An icon button blurs or hears Escape

- **WHEN** the button blurs or the user presses Escape
- **THEN** its own tooltip closes and no other

#### Scenario: An icon button in a tree with no tooltip context

- **WHEN** an icon button is mounted in a tree no Fabricate root hands the `APP_TOOLTIPS` facade, and a user Tabs to it
- **THEN** it still writes its name as `data-tooltip-text`, and its focus opens no tooltip

### Requirement: The Foundry contract binds every primitive

Every primitive renders inside a Foundry ApplicationV2 window, inside Foundry's own CSS and event handling, and MUST satisfy the following.

Core's own neutralisers for its own element rules are frequently scoped to the ApplicationV1 `.app` root, so a V2 window inherits the RAW core declaration and the module sheet MUST ship the V2 counterpart itself: core colours and re-faces bare `h1`-`h6` and cancels it only for `.app`, and core's `ul li { margin-bottom: 0.25rem }` is likewise cancelled only there — where, under `align-items: stretch`, the one child core exempts takes that margin as extra border-box height and renders taller than its siblings.
A rule that exists to beat Foundry's host CSS belongs in the global sheet rather than in a component's scoped block, which is one of the two standing exceptions to co-located primitive CSS.
An application root MUST also declare `color-scheme`, because browser-drawn chrome a stylesheet cannot reach — the native `<select>` option popup above all — otherwise paints in the UA's own scheme rather than the theme's.

Breakpoints MUST be `@container` queries and never viewport media queries, because an ApplicationV2 window resizes independently of the viewport, so no viewport `@media` ships: an `@media` may ask only a user preference — `prefers-reduced-motion`, `prefers-contrast` or `forced-colors` — since those ask about the reader rather than about the window.
Every `@container` MUST name its container, because an unnamed query answers to whichever container is NEAREST, and that moves the moment a host between the rule and the app root declares one.
`tests/components/design-system-debt-ratchets.test.js` fails a new viewport `@media` and a new unnamed `@container` anywhere, and holds the sheet and every Svelte scoped block, the player apps included, to neither, absolutely.
A container query adds no specificity, so the narrow case is declared after the wide one.
The APP-LEVEL container breakpoints are a published ladder, and a new surface reuses them rather than inventing a rung: the manager container breaks at 1320, 1120, 960, 900, 831 and 680.
The recipes container at 714, 634 and 554.
The alchemy and crafting containers at 960.
The manager root also carries `fabricate-option-host`, the name the option-card reflow queries, so that name's one rung, 620, is app-level as well.
The same test fails a query against the manager, recipes or option-host container at any other width, in feature or range syntax, and fails any bound on those containers it cannot read as a px width.
It also fails an `@container` whose name no `container-name` or `container` declaration establishes, because that query never fires.
A component MAY declare its own container and its own rung where the thing that must respond is the component rather than the app — that is not covered by this ladder and does not need to be, but the component still names the container it declares, and the same test fails a `container-type` with no `container-name` beside it in the sheet or any Svelte scoped block.
A layout that reserves fixed rail widths MUST also declare a container minimum, because `ApplicationV2#_updatePosition` clamps only to a computed `min-width` that defaults to zero and a `minmax(0, 1fr)` centre column can otherwise collapse.
The shipped manager grid is `220px minmax(0, 1fr) 300px` with fixed outer tracks; giving those tracks a `minmax(0, …)` upper bound is a proposed change recorded in the migrations, not a description of what ships.

A focusable element that is not a form control, contentEditable, or a button with a form MUST carry `data-keyboard-focus="true"`, or the keypress ALSO reaches Foundry's bindings and pans or zooms the canvas.
The condition is HOLDING FOCUS, not handling keys: an element that handles nothing still takes every keystroke the GM aims at it and hands it to the canvas, so `tabindex="-1"` on a non-form element is itself the trigger, since that attribute exists only to make the element a focus target.
The carve-out for a button is FORM-SCOPED and stays that way: `hasFocus` answers `!!focused.form`, so a button outside a form is exactly as unrecognised as a bare div, and a roving-tabindex tab strip — which handles the arrows and calls `preventDefault()` without `stopPropagation()` — runs its own handler AND pans the canvas.
The one exception is a focus sink that must leave Escape, Space and the movement keys to Foundry, such as the player shell root: it carries a `ratchet-exempt(design-system)` marker on the line above it, stating why.
The attribute is an OPT-IN that declares the element focused: `data-keyboard-focus="false"` does the opposite and hands the keypress to the canvas, so the value matters as much as the attribute.
A primitive writes that attribute on the SAME SIDE of its `{...rest}` as its own `class`, because `KeyboardManager#hasFocus` reads it off the focused element with no inheritance and a spread landing after it lets a caller's attribute bag unset it unremarked.
HOW A `data-*` VALUE IS SPELLED is part of the same contract: a bare `data-*` written on a COMPONENT tag is the boolean `true` rather than the empty string it is on an element, and an attribute-bag entry written `{ 'data-x': true }` does the same, so a call site that means the empty string MUST spell `data-x=""`.
A presence selector resolves either way, which is why no mounted suite, source pin or smoke step written with one can see the difference.
`tests/design-system-keyboard-focus.test.js` holds all three populations this obliges, and for two of them it holds a ratchet against the base commit rather than an absence: the `tabindex="-1"` targets are compliant, while the elements that carry a static `tabindex="0"` and an interactive role, and the buttons with no ancestor form, are counted debt that may not grow and that the shared primitives emitting the attribute will collapse.
The shared stepper's `−`/`+` adjuncts are buttons outside a form, so they declare the attribute in every mode, and the library's stepper and range-bar entries record the formatted and read-only props they ship.
A listbox MUST keep DOM focus on ONE element and drive selection with `aria-activedescendant`; roving focus onto option buttons re-arms those bindings and is forbidden.
A MENU is the deliberate exception and not a loophole: its pattern requires focus to MOVE to its items, so each item carries the keyboard-focus attribute above and the bindings are declared away rather than avoided.
Where the list has a search field, that field holds focus.
Where it does not — a plain select — the trigger is a `combobox` that Foundry will recognise as focused: either an input, or an element carrying the keyboard-focus attribute below.
This model is SHIPPED, by `SearchablePopover`, `IconPicker` and `EssenceSourceSelector` — the last two rendering through the first — and the element that holds DOM focus is named THE HOLDER.
The holder carries `role="combobox"`, `aria-controls` and `aria-activedescendant`; in the search-suppressed shape it is the TRIGGER, and it carries the keyboard-focus attribute too, because a button outside a form answers `hasFocus` false.
The picker's own bare trigger button, neither `triggerChip` nor `triggerButton`, carries the keyboard-focus attribute whether or not it shows a query field, written after its attribute spread so a caller's `triggerProps` cannot unset it.
A trigger drawn as a `Chip`, a `Button` or a caller's `trigger` snippet carries it in every shape too, through the attributes the primitive spreads onto it, and `IconPicker`'s snippet trigger also states it itself.
The inline query's close control carries it too.
Both `aria-controls` and `aria-activedescendant` are ABSENT while the list itself is absent — the empty branch renders a status note in place of the `role="listbox"` element, and an `aria-controls` pointing at an id nothing carries is a defect rather than a courtesy.
An option row stays a `<button>` with `role="option"` and `tabindex="-1"` and NEVER RECEIVES DOM FOCUS: receiving it is what the prohibition forbids, not the tag.
The library specifies `tabindex="-1"` options rather than a different element, and the tag is load-bearing — the row inherits the module's own `font: inherit` floor and its `display` through it.
Each option row therefore ALSO carries the keyboard-focus attribute, because a `tabindex="-1"` non-form element is exactly the case above and a formless button answers `hasFocus` false.
There is a SECOND, independent reason the pointer path suppresses focus, and both are stated because either alone reads as defensive: the module root rings any `:focus-visible` `[tabindex]` descendant, so a row that took focus would draw a competing outline at a POSITIVE offset against the keyboard cursor's inset one.
The cursor index and the option ids are defined over the FLAT RENDERED order, so a grouped list cannot emit duplicate ids and `aria-activedescendant` cannot be ambiguous.
The holder CONSUMES `ArrowUp`, `ArrowDown`, `Home`, `End` and `Enter`, plus `ArrowLeft` and `ArrowRight` in the grid form, and leaves every other key — every printable character above all — to the control it is bound to; `Escape` closes the panel from the document's capture phase rather than from the holder.
Tab is never the holder's: it moves focus among the panel's own focusable elements as the browser does, Tab from the last of them closes the panel without choosing, moves focus to the trigger, or to the anchor, and leaves the browser to move it on from there, and Shift+Tab from the first closes the panel and returns focus to the trigger, or to the anchor, because the panel is portaled and the element after the portal host is not the element after the trigger, where the overflow menu instead returns focus to its trigger, as its requirement states.
The panel's list is `tabindex="-1"`, so a scrolling list is no tab stop of its own and the panel's tab stops are its query field and the controls its header and footer draw.
A trigger holder with no query field whose panel draws a footer moves a forward Tab into the panel's first tab stop rather than closing it when the footer has an enabled stop, and otherwise Tab closes it, so a footer action stays reachable from the keyboard.
That Tab is claimed before a dialog the picker sits in handles Tab, so a trapping `Modal` whose last control is such a trigger lets it enter the footer rather than wrapping it to the dialog's first control.
The panel also closes without choosing, moving no focus, once focus moves to an element outside the picker's root, its anchor and the panel, and not when the browser window loses focus.
The picker's trigger stops the propagation of every key but Tab, with or without Shift, so a host's own key handlers never act on a key the picker consumed, and Tab reaches the host once an open panel is closed; the trigger declares `data-keyboard-focus`, so Foundry's Tab binding never takes Tab or Shift+Tab from it.
Four of those keys are THE CARET'S FIRST wherever the holder is a text field, and the holder takes each of them only from the edge at which the caret would not move: `Home` and `ArrowLeft` only with the caret at offset 0, `End` and `ArrowRight` only with it at the end of the value, never over a selection of any width.
A MODIFIED keypress is never this widget's, whichever key it is: with `Shift`, `Ctrl`, `Alt` or `Meta` held the holder consumes nothing and the arrows do not move the cursor either.
`Enter` is the one exception, answered before the modifier test, because on a TRIGGER holder an `Enter` the widget declines reaches the button's own activation and shuts the panel rather than confirming anything.
Nothing becomes unreachable, because every cursor movement is still one further keypress away — the behaviour of every editable combobox — and a TRIGGER holder has no caret, so the search-suppressed shape keeps the whole map at every caret position.
From a CLOSED trigger holder, `ArrowDown`, `ArrowUp`, `Home` and `End` open the panel with the cursor on the row they name, and `Alt+ArrowDown` opens it with no cursor — the select-only combobox's opening keys; a text-field holder keeps the caret's keys when closed.
The options list is floored to a WHOLE number of rows against the panel's own ceiling, and the leftover pixels stay as panel slack rather than as a sliced last row: a half-drawn row hard against the panel's bottom inset reads as a rendering fault rather than as "more below".
The figures are MEASURED from the rendered box by the caller, because a row's height and the panel's chrome are stylesheet values; a caller that measures nothing keeps the fill behaviour.
A typeahead COMBOBOX and a multi-select CHECKLIST are not this widget and are adjudicated as non-members below.

A floating surface MUST be portalled to the NEAREST application root of the element that opens it, resolved by walking UP from that element rather than by naming a root, and positioned by measurement, flip and clamp against that same element's box.
Core clips at `.window-content` and the manager adds further clipping boundaries, so a CSS offset cannot escape them; `document.body` is NOT a valid portal target because it loses window stacking.
The portal target and the coordinate origin MUST be the same element, because the fault is not either choice on its own but the two disagreeing: a surface that names one root resolves nothing outside it, so the portal silently no-ops while the positioning falls back to viewport coordinates written onto a node that never moved, and the panel draws in the wrong place with byte-identical markup.
A document-wide lookup for a root is worse rather than safer, since it finds that application wherever it is and portals the surface into a different window.
The eligible roots are `.fabricate-manager` and `.fabricate-app`, and a root is eligible only while it is a POSITIONED element, because an absolutely positioned panel appended to a static one takes its containing block from somewhere else entirely.
The list is TWO and stays two.
The three interactables windows adopt `.fabricate-app`; there is no third root, and the windows joining the contract do not extend the eligible list.
There is no standalone component-editor window, and three ratchets forbid restoring one.
`InteractableBrowserApp`, `InteractableConfigApp` and `InteractablesManagerApp` each declare `fabricate-app` in `DEFAULT_OPTIONS.classes`, so the eligible list is two CLASSES covering four windows, and the adoption is a prerequisite for any control that portals, not a skin change that could follow one.
Those three windows render the shared select, a thin composition over the portalled popover, so each select opens a panel appended to its own window's frame.
Because a portal that falls back to `document.body` still draws the panel where its trigger is, and loses only the window's stacking and its clip, the failure is invisible in a resting frame and nearly invisible in an open one — so a REGISTERED CAPTURE CASE opens one of those panels and asserts the panel is a DIRECT CHILD of the frame element.
That direct-child assertion is what distinguishes the two outcomes, and a change that adds a portalled control to a window carries one PER WINDOW.
The requirement is per window rather than per change because the resolver walks UP from the trigger: a window whose frame lacks the class resolves to `document.body` no matter how many of its siblings resolve correctly, so one window's passing frame proves nothing about the next.
It is satisfied by a frame-scoped `expectSelector` OR by a frame-scoped capture STEP, which are the same gating force — a step whose selector matches nothing fails the capture whole, and publishes nothing, exactly as a failed expectation does.
Two facts are recorded with it, because both are ways of honouring its letter while breaking what it is for.

First, THE LEVEL.
An area class adopted by a window that already has a positioned frame goes in that window's `DEFAULT_OPTIONS.classes` array.
Putting `.fabricate-app` on a static Svelte root instead would satisfy every source reader while making the resolver return a non-positioned host — the exact defect this requirement forbids, arriving through the adoption meant to honour it.
The frame is also the only ancestor OUTSIDE `.window-content`, which the area class sets to `overflow: hidden`, so a panel portalled to the frame escapes that clip and one portalled inside it would not.

Second, A SHARED AREA CLASS MUST NOT CARRY A PER-WINDOW SIZE FLOOR.
`.fabricate.fabricate-app` declared `min-width: 1024px; min-height: 640px` for the 1280px player window, and a CSS floor beats the inline `width` ApplicationV2 writes onto the frame, so adopting that class on windows declared at 420, 480 and 560 wide would have rendered all three at 1024px with every existing parity assertion still green — because those assertions read `position`, and `position` does not change.
The floor moved to a player-only `.fabricate.fabricate-app-window`.
The general rule: an area class carries typography, colour and scheme, a size floor belongs to the window that declares the size, and the test pinning the floor is retargeted onto the narrower class so re-merging them reds.
That retarget alone is insufficient and MUST be paired with a negative assertion that the shared rule declares neither dimension, because a retarget catches a MOVE and misses an ADD — and an add is the likelier way back, since a reader who opens the shared rule and finds no floor is being invited to restore one.
A window that needs a root picks whichever of the two matches what it IS — a GM authoring surface or a play surface — rather than minting one for itself, because each new root is another ancestor a portal resolver must know about and another family a primitive can be accidentally scoped under.
A surface that resolves no application root MUST report it rather than degrade quietly; it falls back to `<body>`, which keeps the panel at its trigger but outside window stacking, and that is a fault to fix rather than a supported host.

The measurement, the flip, the clamp, the portal and the re-measure on scroll and resize are ONE implementation, the `anchoredPopover` action, and a floating surface MUST position itself through it rather than write the pass again.
A hand-written copy agrees on the invariant and disagrees on everything around it: which clipping boundary, whether a scroll inside the panel counts, whether a missing `addEventListener` is guarded.
A copy is not a defect until it drifts, and this family had already drifted once in the direction that matters: `overlayHost.js` records the same six components getting the HOST lookup wrong at once.
The action takes the layout function as a REQUIRED option and imports neither of the two that ship, because a default would put one layout module in the static-import closure of every caller and oblige a mounted test that compiles only a menu to declare the picker's layout.
A caller's CLIPPING BOUNDARY reaches it only through `bounds` — a selector string for the nearest matching ancestor, or a resolver — and the action MUST NOT name an application's own scroller.
Nor may a component under `src/ui/svelte/components/`: that directory's premise is that a component in it works wherever it is mounted, and `.manager-main` inside one of them is the same coupling as a hard-coded portal host in a quieter spelling.
The shipped boundaries are values in `src/ui/svelte/util/overlayBounds.js`, which a shared component takes as its `bounds` default and a caller in another application overrides.

The width that pass RESOLVES is the width the panel takes, so the action MUST write it as a `width` AND as both of that box's bounds, and a caller's own width band is therefore what decides a measured panel rather than any class rule.
This is the per-window size floor recorded above, one layer in: a `max-width` constrains a used `width` regardless of where the width came from, so a stylesheet band silently overrides a measured one while the inline declaration sits on the element looking honoured.
It has been paid for three times — a caller asking for a 150px menu that rendered at the shared 240px floor, three per-rung bands restated in the sheet to release that floor for narrow callers, and three windows raising a caller `maxWidth` for a full-width trigger and opening the primitive's 340px panel anyway.
Restating a band in CSS answers one call site and leaves the next to rediscover it, which is what happened each time.
A class rule MAY still state the band, but only as the box a panel takes when the layout DECLINES to place it and the action clears the style; where one does, the two copies are pinned equal by a test.
A `Select` panel MAY be wider than its trigger: it measures its widest option label when it opens and passes that as `contentWidth`, so the width is `clamp(max(trigger, minWidth, contentWidth), minWidth, maxWidth)`; a label still clipped at the ceiling carries its full text as the row's `title`.
The measured `contentWidth` MUST NOT fall during one open: a panel grown to fit clips no label, so a later layout pass that read only the clipping would shrink it back, and the width would depend on how many passes ran.
No other caller passes `contentWidth`, so every other panel keeps its previous width.
Because neither happy-dom nor a source scan can see a used value, the guard for this is a RENDERED measurement: a panel carrying the style the action itself wrote, under the shipped sheet, in a real browser, with the pre-fix box measured beside it as the control.

A primitive MUST set its own `height` and `min-height` on any button and its own width on any input, because Foundry's element rules otherwise crop or stretch it.
A radio or checkbox MUST remove core's pseudo-element rendering in addition to setting `appearance: none`.
A serif heading MUST name the element it renders on, because bare headings take core's colour and margins.

Transient feedback is `ui.notifications` and Fabricate ships NO toast primitive.
Destructive confirmation defaults to `confirmDialog`; arm-then-confirm is a carve-out for a high-frequency row action and for a bulk action that states its impact in-panel.

There is no URL and no router, so page state, filter state and navigation MUST live in an app-level store and a primitive MUST NOT expose an in-app `href`.

A control that selects a world asset path MUST render the ASSET and a browse action, never the stored path string.
Its one implementation is `src/ui/svelte/components/ArtPicker.svelte`.
Foundry owns the picker dialog, the path is an implementation detail, and a long path destroys the row it sits in.

A native `select` renders its option popup through the operating system, which reaches it only through the control’s own computed background and `color-scheme`, and differs by browser and platform even then.
Whenever the options need a selected tick, a group heading, a per-option description, a badge, or a reason for being unavailable, the control MUST render its own option list using the floating-surface geometry instead of a native popup.
All five of those affordances are now BUILDABLE IN ONE CONTROL, and each has a home: the tick, the badge and the description live in `Select`'s option row.
Every `Select`'s option row keeps its own height in an overflowing list, which scrolls rather than squeezing a hinted row into the one beneath.
A one-line row centres its tick and label on a taller trailing badge or reason, and a hinted row keeps its tick on its first line.
The group heading is drawn by the shared panel's grouped branch, fed by a `Select`-side derivation of the group list from the options themselves.
And the reason for being unavailable lives in the primitive rather than at a call site, because a row that merely LOOKS disabled and still selects on click is a lie in the DOM as well as on the screen.
The key map SKIPS a disabled row rather than parking a cursor on one Enter cannot act on.
An app-drawn one-of-N list MUST also RESTORE the platform behaviour it replaces rather than trade it away: type-ahead over the option labels, from the CLOSED trigger as well as from the open panel, because the closed trigger is where a native `select`'s type-ahead is actually used.
The restored behaviour moves an ACTIVE OPTION and never the value, so a dismissal leaves the value untouched and no provisional-value machinery joins the shared surface.
A match from a CLOSED trigger opens the panel on the matched row rather than committing it; a prefix that matches nothing opens nothing, so a mistyped character is not a state change.
Two of the five — the badge and the unavailable reason — ship with no caller on this commit and are held by test rather than by a frame.
`tests/components/design-system-debt-ratchets.test.js` counts every native `<select>` twice over, once as a parsed element in the Svelte templates and once as markup in a JavaScript template string, since a DialogV2 body cannot host a component and is therefore the one place the rule may not reach.
A single element is exempted by a `<!-- ratchet-exempt(design-system): reason -->` comment on the line above it, which makes the exception a written decision rather than a silent one.

#### Scenario: A change adds an unnamed container query

- **WHEN** a change adds an `@container` whose prelude names no container, or an `@media` that asks the viewport's width
- **THEN** `design-system-debt-ratchets` fails it
- **AND** it passes once the breakpoint is an `@container` that names the container it answers to

#### Scenario: A non-input element can hold focus

- **WHEN** an element that is not a form control, contentEditable, or a button inside a form can receive focus — which `tabindex="-1"` alone establishes, whether or not the element handles a key
- **THEN** it carries `data-keyboard-focus="true"`
- **AND** the keypress does not also reach Foundry's canvas bindings
- **AND** a button outside a form is in scope, because `hasFocus` recognises a button only by its `form`

#### Scenario: A GM tabs out of a picker panel inside a modal

- **WHEN** a GM opens the import folder mapping's tag picker and presses Tab from the last control in its panel
- **THEN** the panel closes and discards what it staged
- **AND** focus lands on the control after the picker's trigger, inside the dialog, and the modal stays open

### Requirement: Near-neighbour primitives are routed by a stated rule

Where two primitives are visually similar, the choice between them MUST follow the rule stated here rather than being made by eye.

A record's state IN A LIST is a status button, which is legible across a page of rows and can express incomplete and blocked.
The same record's state IN ITS OWN EDITOR is a toggle in a settings row.
The distinction is the surface, not the subject — a recipe is a record in both places.

A record's STATE, read-only, renders on the ONE chip: its tone names the state and its density names the surface the chip sits on.
A chip calls attention to the element it sits on and categorises it, so a person can pick it out at a glance.
Its label MUST be a word or a few that name the state or category, such as "Pending", "Blocked" or "Missing tools", and MUST NOT be an explanation, a sentence or an instruction.
The reason and the remedy belong in the inspector or editor the element opens, which MUST state them in full.
A count, or the name of one member such as a tool, a realm or a tag, is a chip's own label too, one member to a chip.
A chip whose cause has no label of its own MUST fall back to a short generic state, never to the cause's message.
A second pill component is a MISSING DENSITY on that chip and never a new member of the set — four retired into it, each of which had been a scale and a tone vocabulary of its own.
The `action` density is the adjacent button's geometry IN FULL — height, corner, type size and inline padding — and never its height alone, truncated or not.
A state chip standing in an action cluster with 34px buttons MUST take it, because a chip that matches one of the four reads as a fifth control drawn wrong; a toolbar count chip is not in such a cluster and keeps its own density.
The `header` density is that geometry at the 38px rung, and a state chip in `PageHeader`'s action group MUST take it beside the header's 38px actions, while an edit card's cluster keeps `action` at 34.
A truncating chip (`truncate`) MUST keep its leading glyph and the start of its label at every density and end in an ellipsis, so a label that does not fit loses its tail and never its glyph.

A record's ART is an icon chip, and an ACTOR's art — a person, a party, a vehicle or a place — is an avatar, with `shape` CALLER-SUPPLIED because actor type is system-defined and eligibility comes from a GM world setting rather than a type map.
The two are separate entries rather than one tile taking a `kind` prop, because they differ in the corner and in what they draw with no artwork: a record's tile falls back to a GLYPH and an actor's to INITIALS.
A dense cross-reference list row is the one exception: its 22px mark is the record tile even for an actor, because the portrait ladder has no 22px rung, so an actor there falls back to a glyph.

A drop that links a game-world document, which the record keeps, is the link field; a drop the caller resolves into an action or a choice from its own list — create, import or choose — is the drop target.

A choice between two to four named things is a segmented control, or option cards when each choice needs a sentence.
A list's arrangement, list or grid, is the view toggle, which is that segmented control at its icon-only form over a closed pair; it is never a pair of pressed icon buttons, which announce two independent states for one choice.
An on/off property of the record in its own editor, drawn as a card, is the toggle card — the settings-row toggle at card scale.
Option cards are the two-to-four-way choice above, used when each side needs its own sentence.
Neither is a mode of the other.
`ChoiceOptionList`/`RequirementChooser` settle a run's Pending Award Choice against run state; option cards pick where the caller owns the settlement.
Independent criteria that narrow a list are filter toggles, because any combination is valid.
A one-of-N SCOPE the list is always in — rather than a filter that can be cleared — is a segmented control in the same bar; a segmented whose value could be "none" is a toggle in disguise.
Where those independent criteria are a FIXED SET of named values rather than properties of the record, the filter is the shared picker's multi-select mode, which states the combination in one trigger and is not a `Search`, because nothing is typed.
The journal's kind filter is therefore that multi-select, because any combination of kinds is a valid view and the four kinds are a fixed set, while its active-status filter stays a segmented control, because its four values are mutually exclusive.

An inspector rail's verbs render through the button primitive at full width, each taking the role its verb names.

The Rail Marker Family in `DOMAIN.md` is four marks and MUST NOT be substituted for one another: a record COUNT is a bare mono numeral with no fill and no border.
An ISSUE SUMMARY is a filled warning badge carrying its count.
A DIRTY MARKER is a 6px dot.
And the PREMIUM chip marks a tier gate, in the manager only.
A count has two faces and neither licenses a third: at the end of a labelled row it is that bare mono numeral, and on an item whose only visible content is a glyph it is a filled pip on the icon well's outer corner with a 2px ground-coloured ring.
The unsaved CHIP beside an editor title is a separate mark and is not a member of that family: it names the state of the record being edited rather than the state of something behind a navigation item.
On the RAIL none of the family's four vehicles is drawn by the shared chip primitive: measured, the count, the issue summary, the dirty marker and the premium chip are all bare `span` elements painted from `styles/fabricate.css` by `.manager-nav-count`, `.manager-nav-issue-badge`, `.manager-nav-dirty-marker` and `.manager-nav-premium` respectively.
The vehicles are cited by SELECTOR and never by line number, because a line into that sheet is not verifiable by a reader of this document and the four this sentence carried before had all gone stale.
Naming the primitive here therefore binds the unsaved mark and leaves the four-mark rule intact on the rail; a tab strip is governed by the rule below.
The family reaches a TAB STRIP as well as the rail, because a tab's mark states a fact about what is behind that tab exactly as a rail entry's does, and the tab-strip primitive MUST own the drawing of every vehicle it offers so that a call site names which one its mark uses and never how it looks.
A caller that cannot name the vehicle it needs is a MISSING CAPABILITY on that primitive, never a licence to hand-roll a second strip or to draw one vehicle with another: a difference recorded between two strips MUST be a functional or informational one the shared primitive absorbs, because a deliberate STYLE divergence is precisely what a shared primitive exists to remove.
The PREMIUM vehicle stays a rail mark and is not offered on a tab strip, because the rail's PREMIUM chip and the title-bar badge already state the tier once and loudly, and a chip on every tab of a strip whose tabs are all gated would repeat it.
A tab whose destination is tier-gated carries the strip's premium PADLOCK instead — the premium signal the rail's Downtime sub-items already carry — drawn by the tab-strip primitive, hidden from assistive technology, its meaning stated in words by the tab's description.
The padlock is a state of the tab and not a mark of the family, so it does not enter the four-mark set and no call site names its glyph.
It is not a disabled control, because a padlocked tab stays selectable.
And like every premium signal it is drawn in the manager only, so no player-window caller marks a tab with it.
A mark carries a LABEL and a TONE and never a glyph: a PASS mark is the issue vehicle carrying a tick character, not a fourth vehicle and not a caller-supplied icon, because a call site naming a Font Awesome class is a call site choosing a shape and that is the one thing the ownership rule above forbids.
A PASS mark is toned neutral, because the issue vehicle's tone states how much attention the tab asks for, and a pass asks for none.
On a tab strip the issue summary MUST be the shared chip primitive at its `inspector` density with `mono`, whatever badge class a caller passes: the mono face at weight 500, because it carries a number a GM compares and the mono face ships no weight above 500, and the size and box that density's, as the chip's library entry states them.
The strip has no density of its own and borrows this one for its geometry, because a second pill is a missing density and never a new component.
No rule in the module sheet names that badge's class, and the strip's record count and dot stay bare `span` elements the tab-strip primitive paints.
A tab's record count MUST be spoken with what it counts: a `count` mark carries a `name` stating the numeral and its unit, such as "3 linked recipes", and the strip names the tab by joining its label with that phrase, such as "Contents, 3 linked recipes".
The caller resolves the unit through a plural-aware lang pair and the numeral stays the bare visible mark, so a record count is never left as a bare number in a tab's accessible name.
Any other named mark on the same tab joins that name, and a tab's own `ariaLabel` still wins.

A rule that is always true is a callout, which stays put.
Something that just happened or is wrong right now is a notice, which goes away.
Current values a GM checks are an info strip in mono, and no control ever lives in a strip.
The uppercase micro-label that names what follows is a kicker, at one size and one tracking.
The manager's `.manager-kicker` inks `--fab-text-muted` and no manager rule restates its colour, which clears 4.5:1 in all seven themes.
A `Field`'s caption takes the kicker's ink, size, weight, tracking and case, and the primitive draws it: the first-child `<span>` of a `.fabricate-field` takes 8.5px, weight 700, `0.11em` tracking, upper case and `--fab-text-muted` from a rule rooted at the family at (0,1,1).
It inherits the host's face and line height, which a `Kicker` states for itself.
At that rank a caption carrying a caller's own class at (0,2,0), or a component's scoped rule, keeps every property that class declares and takes the kicker's value for each it leaves undeclared, which is how the converted-select captions the ruled-out register records keep their own type.
Inside a `RuleRow` body the caption is the one module-sheet exception: the rule-row family's own rule, at (0,3,1), keeps the `RuleRow` specimen's 8px, `0.64px` tracking and `--fab-text-subtle` at the kicker's weight and case.
The `Field` box carries its value's type, 12.5px at weight 500, the `form` size rung's type, and a text control inside it takes that through the family's `font: inherit` floor, so no screen restates a value weight against its caption.
The caption's text is the localized string as written; its case is presentation.
Nothing to show is an empty state, which says what the emptiness means rather than "no items" and distinguishes an unfiltered emptiness from a filtered one.
An empty state INSIDE AN OVERLAY the product has already drawn a boundary around — a picker popover, a suggestion list — is a note rather than a panel: one quiet line at that overlay's own scale, with no border, no fill and no icon tile, because a second bordered box inside a bordered panel reads as a card the GM could act on.

A number a GM can change is a stepper and never a stat box.
A continuous scale cut into named regions is a range bar whose spans tile; an ordered set of named tiers with a position marker is a tier track.
`StageBars` is the progress instrument, and `StageNav` chooses the stage on screen.
`StageNav` is a shared primitive: the run detail's stage browser and the Workpiece view's step browser both draw it, each with its own copy.
`RunProgress` is the same implementation as `StageBars` rather than a neighbour of it: it is `StageBars` under a run heading, and `<RunProgress>` keeps its own entry in the run-surface block, `shipped` since its kicker adopted `Kicker`.
A counter's card is a composition of `Well`, `Kicker`, a `Meter` with marks and a `Chip`, so `<CounterGauge>` is ruled out.
A `RuleRow` edits one condition→effect rule, or one condition the caller combines (All/Any): a Check Breakage trigger, a gathering condition modifier's condition and drop-chance change, or an iterative counter predicate.
A one-line `RuleRow` (one with no `collapsible`) whose `head.title` is a connective, such as an iterative counter predicate's "When", passes `head.connective`, which draws the title in `--fab-text-muted` at weight 500 and 0.72rem rather than as a weight-600 heading; the collapsible form ignores it.
A one-line `RuleRow` whose schema sets `boxed` draws its line as a `Well`, with the field chain left-aligned, no glyph unless `head` gives one, and its remove a 24px ghost-danger `IconButton` cross at the end in place of the danger trash.
It is never a policy record (Gathering Rules, Advantage Rule), a Check Modifier or any other row of the World › Rules & Resources route.
`Typeahead` is a trigger-less input whose list the query drives; each choice commits immediately, into a single slot, a filter, or one id appended to a short list the CALLER renders, and it owns no token run, no bound and no staging.
`SetPicker` is a bounded trigger opening a staged panel committed on Apply, and its `choose` form exists only for the session control "Set membership is edited through a bounded, staged picker" exempts; a control that commits one choice into a single slot, a filter or a short list its caller renders is not a set picker.
The deciding test is the widget and when the write lands, never how the control looks.
A `Search` narrows a list already on screen and never commits a choice; a field that also commits a choice is a typeahead combobox, which `Typeahead` implements save the requirement row's name cell.
A search field never submits the form it is in: Enter in its input, outside IME composition, cancels the form's implicit submission.
`Rail` is ONE SECTION of a right-hand inspector column, the library's inspector rail section: never the column itself, never the nav rail's `.manager-rail-block`, which carries the Rail Marker Family, and never `NavSidebar`'s `icon` variant.
`DataTable` is for records compared down columns and `ListRow` for records scanned one at a time; a ladder of tiers is `OutcomeLadder`, never a table.
`TreeTable` is for nested rows compared down columns, `DataTable` for flat records, and `SortableList` `expandable` for a reorderable list with no columns or check.
A BROWSE CARD is a `ListRow` at `layout="card"`, the same row model on one track, and the grid around the cards owns their track.
`NavSidebar`'s variants are routed by shape, never by consumer, and its ARIA follows the variant.
The `icon` variant MUST render a vertical tablist that keeps one tab stop, consistent with "A tab strip always keeps a tab stop", with `aria-selected` on the current tab, `aria-controls` naming the panel, each tooltip a sibling of the tablist referenced by `aria-describedby`, and Up, Down, Home and End moving the selection and focus.
An `icon` item's count pip that carries a name is a badge: it renders `role="img"` with that name and joins the tooltip in the tab's `aria-describedby`, so it describes the tab and never names it.
The `labelled` variant MUST render a `nav` with `aria-current` on the current row, a group parent's separate chevron carrying `aria-expanded` and `aria-controls`, and a disabled row or locked chevron carrying `disabled`, `aria-disabled` and its reason through `aria-describedby` to a visually hidden element, its `title` kept.
Neither variant is the inspector `Rail`, the nav rail's `.manager-rail-block` or a Rail Marker Family vehicle.
A GRIP is the pointer's drag handle and the keyboard's move control, one per ordered row; a ROCKER is the stacked up and down chevron PAIR that steps a row one position, and neither word names the other's affordance.

#### Scenario: A list row and an editor both show the same record state

- **WHEN** the same record's enabled state appears in a browse list and in that record's own editor
- **THEN** the list row renders a status button
- **AND** the editor renders a toggle

#### Scenario: A list is filtered by any combination of a fixed set of values

- **WHEN** a filter narrows a list to any combination of a fixed, named set of values
- **THEN** it renders the shared picker's multi-select, whose trigger summarises the combination
- **AND** each choice applies as it is made, with no query field where the set is short

#### Scenario: A rail item is an icon well

- **WHEN** a navigation item's only visible content is a glyph
- **THEN** its count is the filled pip on the well's outer corner
- **AND** a labelled row's count renders as a bare numeral

#### Scenario: The icon nav keeps one tab stop

- **WHEN** `NavSidebar`'s `icon` variant renders
- **THEN** exactly one item has `tabindex="0"`
- **AND** the arrow keys move the selection and the focus

#### Scenario: A locked chevron announces its reason

- **WHEN** `NavSidebar`'s `labelled` variant renders a disabled chevron
- **THEN** its reason is announced through `aria-describedby`
- **AND** the chevron keeps its `title`

#### Scenario: A tier-gated tab carries the premium padlock

- **WHEN** a manager caller marks a tab `tierGated`
- **THEN** the strip draws one padlock in that tab, hidden from assistive technology
- **AND** the tab stays selectable
- **AND** no call site supplies the glyph or its class

#### Scenario: A tab strip draws its issue summary

- **WHEN** a tab strip draws an issue summary under any caller's badge class
- **THEN** it renders the shared chip at its `inspector` density in the mono face at weight 500
- **AND** a record count on the same strip renders as the bare mono numeral, never as a chip
- **AND** a named record count names its tab with the unit it counts, such as "Contents, 3 linked recipes"
- **AND** no rule in the module sheet names that badge's class, or changes its face, size or box

#### Scenario: A field draws its caption and its value

- **WHEN** a `<Field>` outside a `RuleRow` body renders a first-child `<span>` caption above a text input, in the manager or in a host carrying no application root
- **THEN** the caption computes 8.5px at weight 700, `0.11em` tracking, upper case and the muted ink, and the input computes 12.5px at weight 500
- **AND** a caption whose own class declares any of those properties keeps that class's value, and a span that is not the first child takes none of them

### Requirement: Option cards choose several up to a stated cap

Option cards' `multiple` MUST draw the selection box in each card in place of the radio, so a pick of several among a few options that each need a sentence is the option cards' own mode and never a second card component.
Each box is named by its option's title alone and described as the radio is, its value is an array, and a press appends the option's value or removes it.
Under `max`, once the value holds that many entries or more, every card it does not hold MUST be disabled and dim as a disabled card does, and each card it holds MUST stay enabled, so a pick is cleared before another is made.
A value already past the cap is drawn as given, with every further pick disabled.
A card's own `disabledOptions` reason is drawn on that card and wins over the cap reason, and a card the cap alone disables draws no reason of its own.
The count note, filled from `countTemplate` over `{picked}` and `{max}` while a cap is set, and the cap reason while the cap disables a card with no reason of its own, are the group's description, drawn above the cards and announced politely and whole as they change, because a disabled box leaves the tab order and its reason is reached through the group; a capped box is described by the note too, and an empty note stays in the accessibility tree, hidden from view.
`{picked}` and the cap count each entry of `value` that names an option once.
`activation` does nothing under `multiple`, whose boxes are each a tab stop, and the published seam refuses the two together.
The box's keyboard ring is the radio's, a 2px accent outline 2px clear, drawn around the box (`option-cards-multiple-mounted.test.js`, `radio-card-group-multiple-rendered.test.js`).

#### Scenario: A pick at the cap

- **WHEN** a `multiple` group with `max` 2 holds two values
- **THEN** every unchosen card is disabled and refuses a press, and each chosen card stays enabled
- **AND** the group's description carries the count and the cap reason
- **AND** clearing a chosen card enables the others again

#### Scenario: A value past the cap

- **WHEN** a `multiple` group with `max` 2 is given three values
- **THEN** all three cards are drawn chosen and every other card is disabled

### Requirement: A tab strip always keeps a tab stop, and names and describes a tab from its own entry

The tab-strip primitive's roving tab stop is the selected tab, or the first rendered tab when the selected id names no rendered tab, while `aria-selected` stays bound to the selected id.
A tab entry MAY override its accessible name, and an overriding name MUST contain the tab's visible label.
A tab entry MAY carry a description that the strip renders as a `role="tooltip"` element beside the tablist rather than inside it — a tablist owns only tabs — referenced by the tab's `aria-describedby`.
The strip reads an entry's name override, description and `tierGated` only when its caller passes `annotated`; without it each tab is drawn from its id, glyph and label alone.
A description is placed above its tab, start-aligned to it, clamped inside the positioned ancestor, and falls back to that ancestor's top end when its tab cannot be measured.
The strip shows the hovered tab's description, else the focused tab's when no tab is hovered, and a hovered tab that carries none shows none; Escape hides it until that tab is next hovered or focused, without moving focus or selection.
A description stays shown while the pointer is over it, and Escape hides a description shown by hover even when focus is outside the strip, without closing the window that holds it.
Only a tab that carries a description shows one, and the strip listens for that Escape only while a description shows, on the document that holds the strip when it binds, so with the pointer over a tab that carries none the strip stops no Escape.
A pointer activation focuses the tab it selects.
A tier-gated tab stays focusable and selectable, carrying neither `disabled` nor `aria-disabled`.
The strip does not move focus when the focused tab is removed; the caller that removed it owns the recovery.
Apart from that fallback, an entry naming none of these renders exactly what it rendered before they existed.
Under `forced-colors: active` the selected tab's indicator MUST be drawn in `Highlight` and 4px thick against the other tabs' 2px, in a box of the same height, because the reader's colours repaint every tab's transparent border in the text colour and the selected tab would otherwise differ by weight alone.

#### Scenario: The selected id names no rendered tab

- **WHEN** a strip's selected id matches none of its tabs
- **THEN** the first tab carries `tabindex="0"` and every other tab `-1`
- **AND** no tab reports `aria-selected="true"`

#### Scenario: The focused tab becomes tier-gated

- **WHEN** the focused, selected tab re-renders `tierGated`
- **THEN** it keeps `tabindex="0"` and `aria-selected="true"`
- **AND** it carries neither `disabled` nor `aria-disabled`

#### Scenario: Escape hides a hover-shown description with focus outside the strip

- **WHEN** a description is shown by hover and focus is outside the strip
- **THEN** Escape hides it
- **AND** the window stays open

#### Scenario: Escape passes a strip that shows no description

- **WHEN** the pointer rests on a tab that carries no description and focus is outside the strip
- **THEN** Escape reaches a `keydown` listener on the strip's document

### Requirement: An ordered row opens in place to its editing body

Where a record is authored inside the list that orders it — recipe steps, component complications, recipe result groups, check DC tiers — the row MUST expand in place rather than opening a separate editor.
The list owns three disclosure modes: a single-open accordion, an always-open mode that renders every body and drops the disclosure control, and the plain collapsed list where rows carry no body at all.
The always-open mode is REQUIRED wherever the body is the entire subject of the surface, because a single-expand accordion on such a surface defaults to showing nothing and ships unseen.

`SortableList` is the one LIST implementation of this requirement.
`SortableList`'s published `row` item slot MUST draw a companion's host on the row's own line in place of the label and detail, MUST leave a press or a key in the host's controls from starting a drag, moving a row or toggling one, and MUST let that host's line wrap where the content's minimum cannot sit beside the controls, its rocker and delete moving to a second line at the row's end and its grip staying inside the row.
A list drawing no such host MUST keep its line on one row, its content shrinking instead, so a long record name is cut and never doubles the row's height.
Where the opener is a chevron beside the row's content, `RowDisclosure` is that control; where the opener is the whole header, the header is itself the button and cannot nest the component, because a button may not contain a button.
The three modes MUST be encoded as the two booleans the list already declares rather than as a mode enum: `expandable` with `alwaysOpen` false is the accordion, `alwaysOpen` is the always-open mode, and `expandable` false is the plain collapsed list.
A row that opens in place but carries no order of its own renders the list with its reorder disabled — no grip, no rocker, no reorder callback required — rather than a grip that reorders nothing.
The list's own `gap` is the only spacing between its rows: a row carries no margin of its own, so Foundry's `ul li` margin never adds to it.
A collection that a GM row's body lists IN FULL and READ-ONLY — a GM progressive stage row's complications — is a nested `SortableList` in the plain collapsed mode (`expandable` false), declared non-reorderable and unnumbered, with no remove: each record is one of the nested list's own rows, and the caller draws no frame, band, fill, accent rule or eyebrow around those rows and no control inside them.
The nested list carries an accessible name stating what it lists, because it is a list of its own rather than more rows of the list around it, and it sits inside its owner's list item, so the outer list's count is unchanged.
A body that SUMMARISES a collection rather than listing it is not bound by this: the player progressive stage band draws the first entry plus "+N more" in a tensed band (`ui-crafting-app/spec.md` § Progressive Stage List).

The row itself MUST remain non-focusable, and not a button, and the disclosure MUST be the only control in it that opens the row.
A whole-row button nests the row's own grip, chevrons, delete and menu controls, which is invalid DOM that `createElement` accepts and no mounted test detects.
The disclosure carries `aria-expanded` and an `aria-controls` pointing at the body region, and its accessible name is the record it opens.
Where the disclosure is the whole header, that header is the one button, every other control of the row is its SIBLING, and the chevron inside it is decorative.
Such a header takes its name from its OWN CONTENT plus a visually hidden phrase that states the disclosure and names the record, and never from an `aria-labelledby` pointing at that phrase: measured in Chromium, the referenced form replaced the content instead of appending to it, dropping a realm row's state chip and leaving a drop row with no record in its name at all.
It emits `aria-controls` only while the body it names is mounted, because a whole-header row unmounts its body and a dangling IDREF is the defect "The Foundry contract binds every primitive" already forbids.

This requirement's subject is a row that OPENS.
A row whose whole area only SELECTS a record into a panel beside it has no body, no disclosure and no region to point `aria-controls` at, so nothing here binds it beyond the naming, focus and hit-target obligations.
Its keyboard path is a real, named `<button>` INSIDE the row declaring `data-keyboard-focus="true"` in every branch, including the branch a newly added record is born in, while the row itself MAY stay a pointer-only target carrying the selection state — a row that already holds its own controls cannot become a button around them.

A collection whose rows are compared DOWN a column stays a table under "A table is used only where columns are compared", and its reorder controls are held to the input and announcement obligations without adopting the list.
A paginated table is the clearest case: a reorder callback expressed over a page cannot state a move within the whole ordered set.

Disclosure state and drag state MUST live in the list and be keyed by record id, not lifted into the store the list renders from.
The key MUST be the item's own `id` field, read by the list, rather than a key function the caller supplies: the expanded id is bindable, so the list and its caller must agree on ONE derivation.
This binds the state key only: a caller whose records may share an id MAY pass `itemKey` so each row's render key is unique, and disclosure state stays keyed by `id`.
A caller whose records carry no stable id supplies one before it renders them.
Every persisted edit refreshes that store, and state held there collapses the row the GM is editing.

A collapsed body that the LIST renders STAYS IN THE DOM under `display: none` rather than being unmounted, and its controls leave the tab order with it.
One markup tree is easier to reason about than a second rendering path, and retention holds the uncommitted field state that unmounting discards.
This MUST be one switch in one component: no caller chooses it and no prop exposes it.
A whole-header row outside the list is not yet bound by this, and that debt is recorded in the non-conformance list under `ui-visual-style`'s "Shared product UI primitives" rather than treated as a conforming case.

Reorder answers BOTH inputs, and the list owns both halves because no shared action supports either one for a reorder.
The grip is the pointer's drag handle and the row's only drag source — a drag begun on any other element inside the row arms no move — and a real button that moves its row with the up and down arrow keys, since HTML5 drag and drop has no keyboard path at all.
A visible up and down chevron rocker renders in every disclosure mode wherever the list orders; a list declared non-reorderable draws neither grip nor rocker, and at the ends the unavailable chevron is disabled rather than hidden.
The grip LEADS and the rocker TRAILS: the rocker's two controls are named for the direction they move the row and for the record they move ("Move {name} up") and sit in the trailing cluster, and the disclosure sits leading, so the two chevron pairs are never adjacent.
The row being dragged carries a state class so the GM can see which row is travelling.
The move is announced through a polite live region by the shared reorder helper, AFTER focus has landed on the control that made the move — the grip for its own arrow keys, the pressed chevron for a rocker click, and the grip again where that chevron has disabled itself at an end.
The moved item's name is read BEFORE the move, because the caller round-trips the array and the item at that index afterwards is a different record.
A caller MAY announce an outcome the list cannot see — a rejected write reverting the order, a reset — through the list's own live region by passing it as `announcement`; the list speaks each new non-empty value it receives after mounting, never the value it mounts with, and never clears its region for an empty one.
A pointer drop that moves a row notifies the caller that its move has settled (`onReorderSettled`); a keyboard or rocker move does not, because those arrive in bursts a caller may coalesce.
A list declared non-reorderable keeps its live region mounted and emits nothing of its own; a caller's `announcement` is still spoken, and toggling reorder never clears the region, because a caller that toggles reorder during a save would otherwise unmount it mid-announcement.
`SortableList` renders the player application's progressive stage lists as well as the manager's; no player surface hand-rolls an ordered list.

An adder for the collection MUST render as the list's own footer rather than as a sibling of the list, so it stays in flow with the collection it extends.
Where a surface replaces the list entirely with an empty message, the adder follows the message it now sits under, because a footer of a list that is not rendered cannot render either.
A surface whose prototype pins the adder outside the list in the POPULATED state records that deviation at its call site with the prototype frame named.

#### Scenario: A GM edits a field inside an expanded row

- **WHEN** a GM changes a field in an expanded row and the edit persists
- **THEN** the store refreshes
- **AND** the row stays open, because the disclosure state is keyed by record id in the list

#### Scenario: A surface exists only to show the row bodies

- **WHEN** a tab's entire subject is the content of each row body
- **THEN** the list renders in always-open mode
- **AND** it drops the disclosure control rather than defaulting every row to collapsed

#### Scenario: A GM collapses a row carrying an uncommitted edit

- **WHEN** a GM types into a field in an expanded row and collapses the row without persisting
- **THEN** the body stays in the DOM and keeps what was typed
- **AND** every control in it leaves the tab order

#### Scenario: A GM reorders a row from the keyboard

- **WHEN** a GM focuses a row's grip and presses the down arrow
- **THEN** the row moves one position and focus follows it
- **AND** the new position is announced after the focus lands, not before

#### Scenario: A rejected order write is announced through the list

- **WHEN** a caller's order write is rejected and the caller passes the revert sentence as `announcement`
- **THEN** the list's live region speaks it
- **AND** exactly one live region follows the list

#### Scenario: A whole-row control only selects a record

- **WHEN** a row's whole area selects a record into a panel beside it and opens no body
- **THEN** its keyboard path is a real button with an accessible name and a hit target, declaring `data-keyboard-focus="true"`, while the row itself carries the selection state
- **AND** it is not held to the disclosure, retention or reorder rules above, because it discloses nothing

#### Scenario: A stage row's body lists records the GM cannot edit there

- **WHEN** a GM progressive stage row's body shows the complications of the component the row references
- **THEN** each complication renders as a row of a nested non-reorderable, unnumbered `SortableList` named for what it lists, drawing no grip, rocker, ordinal, delete or disclosure
- **AND** the body draws no band, fill or accent rule around those rows

### Requirement: Set membership is edited through a bounded, staged picker

Where a record belongs to a set too large to render inline — its tags, the books it appears in, the recipes a book carries — the control MUST be searchable, MUST bound what it renders in place, and MUST stage its selections rather than writing on click.
`SetPicker` is the one implementation, and its default `staged` commit is this control: the recipe-item editor's contents tab edits a book's recipes through it.

THIS REQUIREMENT'S SUBJECT IS A SET A RECORD BELONGS TO, and a control that chooses which records a SESSION reads from is a different thing that happens to look identical.
The session control is NOT bound by the two obligations above: it commits on choose rather than staging, because the surfaces that read its selection re-derive live and deferring the write removes the answer from the moment of the question, and it is not required to bound its trigger, because the selection is the working set the reader is holding in mind rather than a record's membership they are auditing.
What binds both is the ANNOUNCEMENT: a panel that marks several entries at once says so, whichever of the two it serves.
A change proposing to stage such a control states which of the two it is, and the answer is decided by what reads the selection, not by how the control looks.
The session form is `SetPicker`'s `commit="choose"`: it writes each choice as it is made, announces a multi-selectable list, and draws no token run, because the session control draws its working set itself; the crafting component sources bar is that control.
A session form may draw a footer with a polite count of the chosen members and one Done button, by passing `doneLabel`, and Done only closes the panel and returns focus to what opened it, because each choice is already written.
A `Typeahead` that appends one id per choice to a short list its caller renders — the recipe-item limits tab's required-knowledge and character-prerequisite fields, appending through `patchLearn`, and the gathering modifier editor's character-modifier search — is outside this requirement's subject for the same reason the session control is: it owns no token run, no bound and no staging.
Two look-alikes are adjudicated out by their widgets.
The recipe editor's Books & Scrolls tab renders remove-only rows that write per row, because a recipe joins a book only from the book's editor, so nothing in it is searched, bounded or staged.
The access inspector's two rosters are each searchable and paged at six, and each row toggle persists the whole access snapshot and is its own reversal, so the inspector's content IS the set, already bounded by its pager, and a trigger would hide the grant state in a column whose only job is showing it.
The requirement row's tag adder is outside this requirement too: its set is the row's own chip run, which the row draws and removes from itself, and each choice writes one add or one remove at once, so it is the shared picker's multi-select panel rather than `SetPicker`; what binds it is the announcement, which `multiple` makes.
One record's membership is this control's; a MULTI-RECORD edit is the staging inset's, and the requirement below states what that one owns.

The trigger renders a FIXED maximum number of selected tokens and then an overflow count.
It MUST NOT grow with the size of the set: a record in forty books renders a few tokens and a count, because a control that renders every member pushes the editor that contains it off the screen.
The picker panel scrolls internally at a fixed maximum height and states how many entries the query matched against the total, so a GM can tell when to refine the search rather than keep scrolling.

Every selection MUST be reversible before it is committed.
The panel stages changes and applies them on an explicit action, and a Clear action is reachable at all times.
A caller MAY opt in to removable tokens (`removableTokens`): each token is then an `info` chip at the `tag-run` density whose cross removes that one member at once, announced by a polite status line, because removing a member the run already shows is its own gesture rather than a panel selection.
Without the opt-in a token is a read-only `row` chip and the panel is the one way to remove a member.
A caller MAY put the Add first (`addPlacement="start"`): the Add then precedes the tokens and the overflow count in the token group's DOM and Tab order, and the default, `end`, draws it after them.
The Crafting Action editor's categories and Character Prerequisites, and the iterative rule lists' status and circumstance members, opt in.
Escape, an outside press, focus leaving the panel and the trigger itself close the panel and DISCARD what it staged, and Apply writes only the members it adds and the members it removes.
While the panel holds staged choices its footer states what Apply will add and remove rather than the size of the set, so a GM can see that a dismissal would discard something.

Where the control edits several entries at once, the panel STAYS OPEN across choices and announces a multi-selectable list.

#### Scenario: A record belongs to many members of the set

- **WHEN** a record belongs to more members than the trigger renders inline
- **THEN** the trigger shows its bounded token run followed by an overflow count
- **AND** the host editor does not grow with the size of the set

#### Scenario: A caller puts the Add first

- **WHEN** a staged picker is given `addPlacement="start"`
- **THEN** its Add precedes every token in the token group, and is the first stop Tab reaches there

#### Scenario: A GM dismisses a panel holding staged choices

- **WHEN** a GM toggles members in the panel and presses Escape
- **THEN** nothing is written
- **AND** focus returns to the trigger, and reopening the panel shows the committed set

#### Scenario: A session-scope multi-select

- **WHEN** a control chooses which records a session reads from
- **THEN** the panel stays open across choices and marks every chosen entry
- **AND** each choice reaches the session immediately
- **AND** the surfaces that read the selection re-derive from it without a further action

### Requirement: A bulk staging inset carries a third state, because "unchecked" cannot mean two things

The inset a GM stages a multi-record edit through renders a search well, a FIXED window of rows and a pager, and its per-entry control MUST carry three states — add, remove, and leave unchanged — and MUST NOT be a two-state checkbox.
An unchecked two-state box cannot distinguish "remove this from every selected record" from "do not touch this one", so the two-state form silently strips membership from records the GM never intended to change.
The PANEL THAT COMMITS the inset's staging names the number of records it writes to.
The commit action belongs to the bulk panel, not to the inset, which stages and does not write.
`BulkEditPanelShell` carries that number as `subjectCount`, lists the records Apply will skip with their reasons before the write, and reports what the write changed after it.

The third state is drawn as ONE CYCLING CONTROL rather than as a three-way segmented control, which is a decision taken on the reference and not a free choice: the row is a list entry inside a scrolling window, and a segmented control per row spends the row's whole width on a control the GM reads rather than operates.

Where a product draws more than one such inset, they are the same object over different data.

#### Scenario: A GM bulk-edits membership across selected records

- **WHEN** a GM stages a membership change across a multi-record selection
- **THEN** each entry offers add, remove and leave unchanged
- **AND** entries left unchanged are not written to any selected record

### Requirement: A picker announces the panel it opens, and a look-alike is adjudicated rather than converted

A trigger that opens a catalogue picker MUST state what will open, and the shared picker MUST take that value as a declared capability rather than hard-coding one.
`aria-haspopup` is `dialog` when the panel renders a query field and `listbox` when it renders a bare option list, and a caller asking for `listbox` MUST suppress the search field, because a trigger promising a listbox over a panel that contains one inside a dialog promises a control the GM never gets.
The difference between the two is INFORMATIONAL — it tells assistive technology what is about to appear — so it is absorbed as a prop on the shared picker and is never a reason to hand-roll a second one.

`Select` IS THE SEARCH-SUPPRESSED SHAPE OF THIS SAME PICKER: it announces `aria-haspopup="listbox"`, renders no query field, and uses the primitive's OWN trigger rather than a `trigger` snippet, so the combobox contract, the attribute-omission rule below and the naming route are the primitive's throughout.
A caller composing the primitive's own trigger INHERITS the primitive's whole class family and its paint, so a composing primitive states its own shell against that inherited cascade rather than assuming a bare element — including the panel's inherited width floor and its inherited corner, neither of which a width PROP alone can change, because a floor declared in the sheet outranks an inline width.
A per-call-site deviation from that shell — a caller's own fill, its own width floor — is stated as a DESCENDANT RULE from the caller's surviving wrapper class rather than as a new prop, because the trigger's box belongs to the row it sits in and not to the control.
The one exception is filling the slot: `Select`'s `fill` stretches the trigger to the width of the box it sits in, so the row still states the width, on that box, and a companion, which writes no rule naming a published component's part, gets a trigger that keeps one width whichever option is chosen; the select publishes no width of its own.
`Select`'s published `icon` draws a hidden Font Awesome glyph before the closed trigger's label at every rung, and none when absent or blank; an option's own `icon` draws in the list.
And the panel is PORTALED to the nearest application root, so every driver that clicks an option — a capture step, a mounted test, a smoke step — addresses it from that root rather than from the trigger's own subtree, and a mounted suite declares the application root its production mount really has.

The picker MUST name both surfaces it renders.
The portaled panel and the option list inside it take one accessible name from the caller, so a caller that omits it produces a dialog with no name wrapping a list with no name.
Neither is visible in a frame, neither is a compiler error and no lint rule covers it, so the naming obligation is enforced at the source.
That name is taken as a STRING or as a POINTER at a caption the caller already renders, because a caller whose control is named by a visible caption has no string to pass and would otherwise resolve the panel's name to nothing; where both are given the pointer is emitted and the string is omitted, so the two surfaces cannot be named twice or differently.
A source read alone cannot discharge the obligation once a PRIMITIVE composes the primitive: a forwarded expression is present in the text of the call site and still resolves to the empty string at runtime, so a composing primitive owes a MOUNTED assertion of the rendered names as well.

There is a THIRD NAMING ROUTE for the trigger, and it exists because a caller that supplies a trigger SNIPPET renders its own button and the primitive renders none.
Such a caller does not name the trigger through the primitive's label prop; it names it on the element it spreads the primitive's attributes onto.
A MECHANICAL HAZARD makes this more than a convention: the caller spreads the primitive's attributes LAST so the primitive's contract cannot be overridden, and Svelte REMOVES an attribute whose spread value is `undefined`.
So the primitive MUST omit undefined-valued keys from the object it hands a snippet, and MUST ADDITIONALLY omit the disabled pair, because `false` is not undefined and would silently re-enable a control the caller disabled.
Without both halves the spread erases the very name this clause requires and re-arms a trigger mid-save.
The gate therefore reads the SOURCE route AND a mounted assertion of the rendered name and disabled state, because a source read alone would pass over a nameless, enabled DOM.

A control that resembles the picker MUST be adjudicated against it by its WIDGET rather than by its markup, and the verdict MUST be recorded with the measurement that produced it.
Three families have been adjudicated against it, and each verdict is recorded in `scripts/lib/designSystemPrimitives.json` with the measurement that produced it; two are NON-MEMBERS and the third is a MODE of this picker rather than a separate widget:

- A TYPEAHEAD COMBOBOX is not a picker.
Its shared implementation is `Typeahead` (`src/ui/svelte/components/Typeahead.svelte`), whose field is the search field; the requirement row's name cell is the one other holder, keeping the holder contract below directly, because it is an inline name cell in a fixed-height row rather than a search shell.
It has no trigger, its suggestion list hangs off an input whose expanded state is driven by the query rather than by a control, and it therefore has no closed state to open from.
Being a non-member exempts it from the PICKER and from nothing else.
Its suggestion list is a floating surface, so it is portalled to the nearest application root and positioned through the `anchoredPopover` action, directly beneath its field, sharing the field's left edge, at least as wide as the field, and flipped above it only where the root has no room below.
A suggestion list positioned inside its own row is clipped by that row's scrolling ancestor and lengthens the ancestor's scroll area instead of floating over the page.
Its input is the HOLDER of the listbox contract above: DOM focus never leaves it, the holder's key map moves an active option it names through `aria-activedescendant`, and each suggestion is a `role="option"` row with `tabindex="-1"`.
The list is open only while the input holds focus and its query is non-empty, and a choice closes it until the query is edited.
In the data form, `openOnEmpty` at the literal `true` opens it on a blank query too, on focus or on `ArrowDown` once Escape, a choice or an outside press closed it, with no option active, so a short set is shown whole before any typing; Fabricate's own typeaheads never pass it.
The requirement row's name cell takes the same opt-in as `PickerRow`'s `openOnEmpty`, off by default, where a click on the focused field reopens a closed list too and Escape closes a shown list before it empties the query; the d100 drop rule's component search is its one caller.
A field a script focuses through `focusQuietly` keeps that list shut until a click, a down arrow or an edit, so a list never opens under a pointer that pressed another control, and an opened list on an empty query states its count once through a polite status the opted-in field draws.
Each edit of the query leaves no option active, so a query typed again never brings an active option back, and `Enter` at the query a choice was made at commits nothing more.
`Escape` empties the query from the holder rather than from the document, because without `openOnEmpty` an empty query is the only closed state this widget has; under `openOnEmpty` the emptied query keeps the list closed until focus, an edit or `ArrowDown`, as a choice does.
`Enter` commits the active option, and with none active it commits nothing unless the call site's own requirement names what it commits.
Its data form is the one `game.fabricate.api.ui` publishes: it takes its rows as `options` of `{ value, label, icon?, detail? }` in place of `source`, `itemLabel`, `itemIcon` and `onChoose`, reports a choice through `onChange` with the row's own `value`, and marks the row matching `value` with a tick and `aria-checked`, leaving `aria-selected` to the active option.
With no option active, `Enter` in the data form commits the trimmed query through `onFreeText` only where `allowFree` asks, and `error` draws `Select`'s invalid face on its field with the message beneath it, named by `aria-describedby`, the list then opening below the message.
In the data form `Escape` first closes a shown list and keeps the query, and empties the query only once nothing is shown.
A key Safari reports with `keyCode` 229 counts as composing.
The current option also takes `Select`'s chosen fill.
And the list closes when the field leaves its document.
The data form always draws a polite status region beside its field and writes its no-match line into it when the line shows, so the line is announced in a region that already exists; the panel's own line is then not a second region.
Under forced colours its active option's ring is the system highlight, so the active option stays apart from the current option's tick by shape.
Every rule the data form adds hangs on a class only the data form writes, so Fabricate's own typeaheads draw and behave as before.
- An ACTION MENU is not a picker.
`role="menu"` with `role="menuitem"` children announces a list of things to DO, while the picker announces `role="listbox"` with `role="option"` children, a list of things to BE — converting one to the other changes what a screen reader says about the widget, not how it looks.
It is a SET MEMBER in its own right rather than merely a non-member, and the requirement below states what it owns.
- A MULTI-SELECT CHECKLIST is not the SINGLE-VALUE picker.
It toggles membership, stays open across choices and marks several options selected at once, which a single-value listbox cannot announce.
It is the shared picker's own MULTI-SELECT MODE rather than a fourth family, so a control of this shape is ROUTED onto that mode rather than hand-rolled; what stays a non-member is the SITE, recorded on its caller count, and a row that rested on the missing mode records that the mode now exists.

A picker whose class family is scoped to one application root MUST NOT be adopted by a surface outside that root until the family is unscoped.
`SearchablePopover`'s family has been unscoped onto the primitive's own `fabricate-picker` and `fabricate-picker-popover` roots, so it satisfies this and is adoptable outside the manager.
It has been adopted: the player window's `ActorSelectTopBar` renders its actor picker through the primitive, which is the shipped surface the unscoping and the portal-host resolver are now proved by rather than merely permitted for.

`IconPicker` and `EssenceSourceSelector` render THROUGH the shared picker and are no longer look-alikes.
Each keeps its own TRIGGER through a snippet and its own CLASS FAMILY through declared class props, and the family is preserved rather than folded for a measured reason: the View Lab case registry's own walk, the live Foundry smoke and about thirty assertions address those trigger classes by name, so a rename would edit all three to change nothing a GM sees and belongs to the family-rename change instead.
Which specimen capabilities remain UNBUILT is recorded with the measurement that says so: an async source and its loading and error states have ZERO shipped callers, because no importer passes a promise.
`multiple` is BUILT and no longer among them; it ships with the caller that needed it, and the checklist family it serves is routed onto it rather than adjudicated out.
A primitive that has cleared this bar BELONGS in the shared directory, as the picker in `src/ui/svelte/components/` does; a shared primitive left under one application's directory tells every reader, and the View Lab's broad-signal routing, that it is that application's component.
The bar runs the other way too, and moved out of the same directory in the same change: a 506-line screen region with one caller is not a shared component, whichever primitives it reuses.
`IconPicker`'s trigger, list and query-field names, its placeholder and its no-match line are the caller's whenever it passes `ariaLabel`, `listLabel`, `searchLabel`, `searchPlaceholder` and `noMatchesText`; a caller that passes none draws Fabricate's copy, localized by the app root's localizer, and a tree mounted without one draws its English and no placeholder.
Its vocabulary follows the Foundry release Fabricate registers when its entry script loads, so the picker's closure reads no `game`, and it reads its list's measures from the window that holds the panel.
`IconPicker` is published through `game.fabricate.api.ui`.
`IconPicker` MUST name each glyph, its caption and its list row, in sentence case: the first word capitalised and every other word lower case, but `TV`, `PC`, `3D` and `ID`, which stay in capitals wherever they stand, so `arrow-up` reads "Arrow up" and a stored glyph outside the vocabulary is named the same way.
Its `tint` MUST be one of `Avatar`'s thirteen tint keys and MUST recolour the trigger's glyph alone, through `is-tinted` and the `--fab-tag-*` colour the key names, leaving its tile, name, caret and the list's rows as they are; any other value tints nothing, and no in-app caller passes it.
A captioned `IconPicker` trigger's accessible name and native tooltip MUST hold the caption it draws, in every mount: `ariaLabel`, less any spacing, `:`, `;`, `,`, `.` or `-` that ends it, then a comma and a space, then the caption, or `ariaLabel` alone where it already holds the caption's words as one run of whole words by the published seam's M22 comparison, so its name holds its visible label (WCAG 2.5.3) without the caller rebuilding Fabricate's caption.
In every mount, a published one included, an icon-only `IconPicker` trigger's `aria-describedby` MUST name the chosen glyph by its caption, so its value is exposed (WCAG 4.1.2), and names nothing while `value` holds no glyph; its name stays `ariaLabel`, and a captioned trigger describes nothing, its caption being in its name.
`IconPicker`'s published `iconOnly`, literal `true` alone, MUST draw the glyph's tile alone, a square with no caption and no caret, sized to the tile rather than to its target, on the captioned trigger's fill and module ring, and a target of at least 24 by 24 (WCAG 2.5.8); the sheet's own icon-only rule sits at the trigger rule's weight through `:where()`, so every in-app icon-only caller's rule still wins over it.

The shared picker's grid form and anchored open are SHAPES OF THIS SAME PICKER, so they are absorbed as props, not hand-rolled:
The grid form draws two to six cells to a row by `columns`; any other value draws one column and the cursor maps one, so the drawn grid and the key map cannot disagree.
A vertical key keeps the cursor's column, as the grid pattern's vertical arrows do, and wraps at an edge as this picker's linear ring does: ArrowDown on the last cell of a column wraps to the first cell of the same column, and ArrowUp on the first cell wraps to the last cell of that column.
A column is the cells at one offset in each row, so in a ragged last row a column the row lacks is wrapped past, and the wrap lands on the nearest cell above the gap rather than on a cell of another column.
A disabled cell is skipped along its column, and a column with no other enabled cell leaves the cursor where it is: the active option is unchanged, so nothing is announced, and the key is still consumed.
ArrowLeft, ArrowRight, Home and End keep their flat-order meaning, and a list of one column keeps its single flat ring.
With `squareTiles`, each option is a square, text-free tile whose label is both its `title` and its `aria-label`, the tile's size following from the panel width; its states are those of the square-tile rule.
`keyHints` is off by default and adds the primitive's shared footer row beneath any caller footer: the key hints for the cursor's real key map, in `--fab-text-muted` in either form, and at its end the caller's one plain `footerAction`, handed the panel's `close`.
A `footerAction` MAY instead take the query-aware form `{ template, offer(query), onActivate({ close, query, focusSearch }), keepOpen }`, which offers the caller a create row in the list area rather than in the hint row.
The row is a focus stop drawn only while `offer(query)` answers for a non-empty trimmed query: falsy hides it, `true` names it by the trimmed query, and a string names it by that string, `{name}` in the caller's localized `template` being the name.
A press hands `onActivate` the panel's `close`, the trimmed query and a call that focuses the query field; with `keepOpen` focus returns to the query and the panel stays open, and without it the panel closes after `onActivate` and focus returns to the trigger.
The caller owns busy and failure states, and the plain `{ label, onActivate }` form is unchanged.
The picker's own copy, its loading, error and no-match lines and its key hints, is localized by the localizer a Fabricate app root mounts its tree with as Svelte context, and is drawn as its English fallback in a tree mounted with none, so the primitive imports no Foundry bridge and a published mount calls no `game.i18n`.
A panel MAY open from an `anchor` the caller owns rather than from a trigger of its own, for a control whose opening gesture belongs to another control: the primitive then renders no trigger, so the trigger-naming and `aria-haspopup` clauses do not apply; the PANEL's own naming obligation still does.
It positions the panel against the anchor, counts the anchor inside for outside-click and focus-leave dismissal, and returns focus to it on close; an anchor the resolver can no longer answer closes the panel, and focus then goes to the nearest `[tabindex]` container when one exists, else is left to the browser.

#### Scenario: A converted menu renders no query field

- **WHEN** a caller opens the shared picker with its search field suppressed
- **THEN** the trigger announces `aria-haspopup="listbox"`
- **AND** the panel renders an option list with no query field

#### Scenario: An action menu is proposed as a picker conversion

- **WHEN** a `role="menu"` control is proposed for conversion onto the shared picker
- **THEN** it is recorded as an adjudicated non-member with its role and child roles measured
- **AND** it keeps its menu semantics rather than being announced as a listbox

#### Scenario: A multi-select membership control is proposed for conversion

- **WHEN** a control toggles several entries and stays open across choices
- **THEN** it is routed onto the picker's multi-select mode rather than hand-rolled or recorded as a non-member
- **AND** its panel announces a multi-selectable list
- **AND** any register row that rested on the mode's absence records the measurement that settled it

#### Scenario: A square tile is named without text

- **WHEN** a caller opens the picker with `as="grid"` and `squareTiles`
- **THEN** each option renders no text node and carries its label as both `aria-label` and `title`
- **AND** ArrowDown, from a row that has a cell below, moves the cursor by `columns` options

#### Scenario: A vertical key wraps within its column

- **WHEN** a grid of ten tiles draws four columns, so the last row holds two tiles
- **AND** the cursor is on the first tile and the GM presses ArrowUp
- **THEN** the cursor lands on the ninth tile, the last of the first column
- **AND** ArrowUp from the fourth tile lands on the eighth, because the last row has no fourth column
- **AND** ArrowDown from the ninth tile returns to the first

#### Scenario: A panel opens from a caller's anchor

- **WHEN** a caller binds `open` and passes an `anchor`
- **THEN** no trigger renders and a pointer press on the anchor does not dismiss the panel
- **AND** the primitive writes no `aria-haspopup` or `aria-expanded`, because no trigger exists
- **AND** closing the panel returns focus to the anchor

#### Scenario: A GM picks a tint from the popover

- **WHEN** a GM moves the cursor to a tile in an open tint popover and presses Enter
- **THEN** that colour is committed, the panel closes and focus returns to the trigger that opened it
- **AND** focus returns to the anchor instead when the panel was opened from one
- **AND** a Space typed into the query moves no tile and commits nothing

#### Scenario: A column count outside the supported range

- **WHEN** a caller passes `as="grid"` with `columns` outside 2 to 6
- **THEN** the grid draws one column and the cursor maps one column

### Requirement: The overflow action menu is a primitive of its own, and never a mode of the picker

An OVERFLOW ACTION MENU — a trigger that opens a short list of COMMANDS to run against the record beside it — MUST be one shared primitive, and that primitive MUST NOT be the shared picker with a `role` prop.

The two are separated by ANNOUNCED SEMANTICS and by FOCUS MODEL, and only the first is cosmetic enough to look absorbable.
A menu announces `aria-haspopup="menu"` over `role="menu"` and `role="menuitem"`, carries NO `aria-selected`, and MOVES DOM FOCUS to its items; a picker announces a `dialog` or a `listbox` over `role="option"` rows, marks the current value with `aria-selected`, and keeps DOM focus on one element while pointing at its options with `aria-activedescendant`.
Those focus models are mutually exclusive, so a component offering both would have to branch its entire keyboard implementation on a prop — and a caller reading only that prop's name would not learn which of two widgets it had asked for.

That reading is not hypothetical and the register carries both halves of it.
A `role="menu"` control was correctly adjudicated as NOT convertible onto the picker; at the same time a sibling had ALREADY been built the forbidden way, so a component's two source commands were announced as selectable options in a listbox and its destructive verb was announced as something to select rather than to run.
Neither a frame, a computed-style probe nor a `data-*` selector can distinguish the two, which is why the separation is stated here rather than left to review.

The menu's keyboard contract is the W3C ARIA Authoring Practices Guide's MENU BUTTON pattern: Enter, Space and ArrowDown open onto the first item, ArrowUp opens onto the last, the arrows move focus with wrapping, Home and End reach the ends, and Escape closes and RETURNS FOCUS TO THE TRIGGER.
Where the shipped primitive departs from that pattern it MUST say so at the source: an item disabled without a reason is natively `disabled`, not focusable and therefore skipped rather than landed on, and Tab returns focus to the trigger rather than continuing the tab sequence, as Tab in a picker's query field does, a published behaviour kept so a companion's Tab handling does not change.
An item disabled WITH a non-blank reason is UNAVAILABLE rather than disabled, as the APG prefers: it is `aria-disabled`, the arrow keys, Home and End land on it, its reason is drawn as a muted second line beneath the label that is also its description and no part of its name, and Enter, Space or a press on it chooses nothing and leaves the menu open.
Its glyph and label take the disabled item's dimmed face and its hover takes no fill, while its focus takes the item's ordinary mark; its reason stays at full strength in `--fab-text-muted`, which clears 4.5:1 on the menu's ground and on the focus fill over it in every palette (`action-menu-reason-contrast.test.js`).
Under forced colours, where the dim does not show, its glyph and label MUST take `GrayText`, as a natively disabled item's do (`selection-bar-and-unavailable-item-rendered.test.js`).

Its items hold focus and are buttons outside a form, so each MUST carry `data-keyboard-focus="true"` — the same obligation the Foundry contract places on any focusable non-form element, and the reason the listbox prohibition above does not reach a menu.
The panel MUST be portaled through the shared overlay-host resolver rather than positioned inside its trigger's own container: an absolutely positioned menu is clipped by any scrolling ancestor, and a clipped panel reports its full box, so the failure is invisible to every geometric assertion and has to be proved by hit test.

A caller MAY supply its own labelled trigger and a heading, and the primitive keeps the menu contract on both.
The caller's trigger receives `aria-haspopup="menu"`, `aria-expanded`, the primitive's handlers and the binding that lets the primitive measure it and return focus to it, so a caller writes no ARIA of its own.
A heading renders in the same portaled panel OUTSIDE the `role="menu"` element and names it through `aria-labelledby`, so the menu's children stay its items.
An item MAY carry a tone, which tints its glyph and never its label.
A danger item inks its label, and its glyph unless a tone tints it, in `--fab-danger-text`, which clears 4.5:1 on the menu's `--fab-bg-0` ground and on its `--fab-surface-raised` hover and focus fill over that ground in every palette.
The panel lines up with its trigger's END edge, which suits a kebab at the end of a row, and a caller MAY align it with the START edge instead (`align`), which suits an adder at the start of a list; either alignment is clamped inside the portal host.
The requirement row's kind menu is this primitive: the `or…` control opens it under the heading that states what choosing does, each kind's item toned with that kind.
The panel MUST be radius 11 and each item radius 7, concentric with its 4px padding; this binds `ActionMenu` and the requirement row's kind menu.
`ActionMenu` is published through `game.fabricate.api.ui` with only `items`, `ariaLabel`, `align` and `onSelect`, as its group in `ui-extension-points` states.
Each focus the menu moves, to an item or to the menu itself when it holds no item to choose, MUST carry the marker the programmatic-focus rule above requires, set when that element is focused and cleared when it loses focus, and the menu's own rules paint it as they paint `:focus-visible`.

#### Scenario: A surface needs a kebab over two or more commands

- **WHEN** a surface needs an overflow menu of commands
- **THEN** it renders the shared action-menu primitive
- **AND** the trigger announces `aria-haspopup="menu"` over a `role="menu"` of `role="menuitem"` rows carrying no `aria-selected`

#### Scenario: A menu is opened from a caller's own trigger and headed

- **WHEN** a caller renders the action menu with its own trigger and a heading
- **THEN** the trigger announces `aria-haspopup="menu"` and its expanded state without the caller writing either
- **AND** the heading sits outside the `role="menu"` element and names it through `aria-labelledby`

#### Scenario: A menu offers a command that is unavailable for a stated reason

- **WHEN** a caller passes an item with `disabled: true` and a non-blank `disabledReason`, and the user presses ArrowDown onto it and then Enter
- **THEN** focus lands on the item, which is `aria-disabled` and described by its reason, drawn beneath its label
- **AND** `onSelect` is not called and the menu stays open, while an item disabled without a reason is still skipped

#### Scenario: A caller asks the picker to announce a menu

- **WHEN** a change proposes a `role` prop on the shared picker so one component can render both widgets
- **THEN** it is refused
- **AND** the action-menu primitive is used instead, because the two differ in focus model and not only in what they announce

### Requirement: One requirement row serves both sides of a recipe

The row that authors what a craft CONSUMES and the row that authors what it PRODUCES are one primitive, `PickerRow`, and the choice group built from them is one component.
There is no "result" kind and no "ingredient" kind: the row does not name which side it is on.
The CONTEXT the row is rendered in decides which kinds its select offers, and that is the only difference between the two sides.

The kind vocabulary is closed, eight kinds in the row's kind order:

- `component` — both sides.
- `tag` — INGREDIENT only.
- `essence` — INGREDIENT only.
- `currency` — both sides.
- `tool` — a held tool, drawn only where a caller offers it.
- `knowledge` — recipe knowledge, RESULT only.
- `standing` — a faction standing, both sides: consumed, it names a faction and an optional `level` drawn from the faction's ordered `levels` (`[{ id, label }]`) in a 140px level cell at the inline rung's face, 34px tall like the row's kind select and name field, and counts nothing; awarded, it names a faction and a signed amount.
  The row draws the awarding side when the caller's `amount.format` is `'signed'`.
- `activity` — a completed activity, INGREDIENT only: it names an activity and counts nothing.

No core surface offers `standing` or `activity`: the companion that owns factions and activities offers them through its own `kinds`, and they lead with the butter and azure families, each at least ΔE 10 from every other kind tint in every theme.
A signed amount reads `quantity` verbatim, draws a gain after a `+`, is bounded to −999…999 unless the caller states its own bounds, and draws 0 invalid, because a change of nothing is a no-op the GM did not mean.

`tag` and `essence` are ingredient-only because each describes a CLASS of thing to consume rather than a record, and a craft cannot produce a class.
`knowledge` is result-only because knowing a recipe is something a craft grants and never something it consumes.
At the commit that promoted the row, the shipped ingredient side offered `component`, `currency`, `essence` and `tag`; the shipped result side offered `component` alone, as did gathering task results and salvage.
A recipe's non-progressive result set offers `component`, `currency` where the system takes part in currency and world units exist, and `knowledge` where learned knowledge is observable; a progressive result set and salvage offer `component` alone.
A gathering task's Simple sets, Routed sets and d100 Failure set offer `component`, and `currency` on the same terms as a recipe's; a d100 drop row and a Progressive step offer `component` alone.

The row's core kinds map to the persisted model in one module and nowhere else; a companion kind is persisted by the companion that offers it.
On the ingredient side the kind IS `Ingredient.match.type`, the row's `tag` being the model's `tags`; the subject is `match.componentId`, `match.essenceId` or `match.unit`, and the amount is `match.amount` for `currency` and `essence` and `Ingredient.quantity` otherwise.
On the result side the kind is `Result.kind`, an absent `kind` being `component` as `data-models` specifies, and the amount is `quantity` beside `quantityFormula`.
The result subject is `componentId`, `unit` or `recipeId` by kind.
The row writes a result's kind through that one module when the GM picks a kind, clearing the previous kind's value, and an unrecognised kind is rendered as a misconfiguration rather than as a component.

Every row leads with a kind-tinted chip, and the tint is what makes a list of eight rows scannable before any label is read.
`tag` MUST take the purple family, because it is the one kind in the set that matches any item carrying a value rather than naming one record, and that abstraction is the distinction the reader most needs at a glance.
A kind that names a record renders its subject in a neutral bordered subject cell 34px tall and never narrower than 180px, holding the subject's image or glyph on a 26px subject plate at radius 6, its name and its clear, so names align down the list.
The row's lead chip is a 26px lead plate at radius 6.
`tag` renders no subject cell, because a tag row holds SEVERAL tags rather than one record: it carries a run of individually removable chips followed by a dashed adder that opens the tag catalogue.
Each chip is the shared chip at its `tag-run` scale in the tag family's lit emphasis, a 28px pill at 11px/600, and the adder a 28px dashed pill in the same hue, with no word before the run.
Each chip reads the tag as it is stored with a `#` before it — `solvent` reads `#solvent`, never `#Solvent` — and the catalogue's rows list each tag the same way; its new-tag footer names the tag as it will be stored.
The `#` is drawn and never stored, so a tag's id, the comparison a requirement matches with and its normalization are unchanged.
The catalogue lists every tag in the site's vocabulary, those already on the row included, each with the number of components already carrying it wherever the site supplies those counts, which is what distinguishes a real tag from a typo of one.
That number is how many of the site's components carry the tag exactly, the comparison a tag requirement matches with, and a tag no component carries reads zero; a site that supplies no counts draws none rather than a zero.
A tag already on the row that the vocabulary holds is listed SELECTED — the shared picker's multi-select state, announced as selected and marked with a check — so the panel doubles as the row's current state, and choosing a selected tag takes it off the row exactly as its chip's remove does.
Each choice writes at once, and the list keeps vocabulary order, so a choice moves no row.
The panel stays open across choices.
The panel opens at a 300px minimum rather than the picker's 240px floor, so a held tag's name, its count and its check read whole at ordinary tag lengths; a longer name ellipsizes and keeps its full spelling as the row's title.
Creating an absent tag is offered from the catalogue's own footer rather than by accepting a free value typed into the row — the vocabulary stays a catalogue.
The footer offers to create the typed name while the query, trimmed, lower-cased and less one leading `#`, names no tag the site's vocabulary holds under the same comparison and none the row already holds.
Creating it adds the tag to the site's vocabulary and to the row at once and keeps the panel open with focus in its query field, and a refused write takes the tag back off the row, the caller saying so.
A site that offers no way to add a tag draws no footer.
The row's create seam is `onCreate(kind, name)`, each kind's footer text being the caller's `createTemplates[kind]` with `{name}` the typed name.
The tag picker's create adds the tag to the row at once, and a refused `onCreate` write rejects, the row taking the tag back off.
Any other kind offers its create as the last option of the subject's suggestions, only where the caller states `createTemplates[kind]` and the typed name matches no suggestion; the row writes nothing for it, and the caller adds the record and updates the row's `value` itself.
No core surface states a non-tag template, so a core row offers no other create.
The any-of / all-of control MUST be present at every tag count, none and one included, and its place MUST NOT depend on the count.
Against a single tag both settings select the same items, but the setting is the row's own and governs the next tag added, and a control that appeared with the second tag would reflow the row at the moment the GM extends it.

Every STANDALONE row CARRIES the control that converts it into a choice group, because any requirement can acquire an alternative.
It sits immediately before the remove action, which is always last.
It is a 28px dashed control, level with the quantity stepper, and no divider stands before it.
In the recipe Ingredients and Results tabs, under a resolution mode whose recipes may hold an All-of Alternative, a member row of a choice group MUST render the control that converts it into an All-of Alternative, except an essence row and a member of a rolled result group; every other surface (Tool repair, action materials, iterative recipes, gathering tasks) renders none, and a row inside an All-of Alternative MUST render no convert control.
On the result side that control's menu is headed "Awarded with" the row's name and offers the set's result kinds.

The purple treatment of `tag` is the whole row and not just its chip: the lead chip's glyph once the row holds a tag, the value chip and the any-of / all-of control all take the purple family, inside a choice group exactly as outside it, because the tint names the KIND and a group does not change what kind a row is.
The group’s own accent border and header pill name the STATE — that this value is one of several the crafter may choose — so the two tints stay readable as two different facts.

The any-of / all-of control is RIGHT-ALIGNED with the row’s quantity rather than trailing its value, so that a column of mixed rows keeps its controls in one place.

A unit renders to the RIGHT of the stepper it qualifies and never beneath the value’s name.
A unit is a property of the amount, not of the thing: `currency` has one, and an `essence` amount is a bare number with no unit at all.

A RESULT amount is either a fixed positive integer or a ROLLED expression, and the row toggles between the two in place.
A gathering drop row's amount is an award and follows the same model; the task editor draws no toggle for it, and shows a rolled drop amount read-only, as its expression.
A REQUIREMENT amount is always FIXED, and an ingredient row MUST NOT offer the toggle.
This is deliberate, because that a rolled requirement has no coherent moment to resolve.
Resolve it at craft time and a crafter holding two of a thing is failed by a `1d4` that came up three, having been given no way to know what to bring.
Resolve it when the recipe is first read and it either changes under the reader on the next look, or is re-rolled per look and means nothing.
A result has one unambiguous moment — the award — which is why the toggle belongs to that side alone.
Authoring has no previewed actor, so the rolled form shows NO resolved value: a number there would be fiction.
The same expression control resolves against an actor wherever a real one is in scope, such as a player-side preview, and the presence of a resolved value is therefore a property of the surface rather than of the control.
The rolled form is the shared expression control: dice plus optional actor data paths.
The toggle selects which control occupies the quantity slot and MUST NOT be modelled as a third kind of quantity, so the amount keeps one meaning and one position in the row.
A rolled result amount resolves ONCE, when the craft is awarded, and is not re-rolled while it is being read.
The persisted shape of an amount is out of scope for this capability: it is `quantity` beside a `quantityFormula` on `Result`, specified in the `data-models` capability.

A row with a kind but no value MUST render the catalogue search IN PLACE OF the subject cell, at the cell's 34px height and 180px minimum and edged in the accent border at rest, and that search is the only element in the row permitted to stretch, because it is the one thing the row is waiting for.
The lead chip stays untinted — a dashed neutral outline around a subtle glyph — until a value resolves, a named subject or a tag row's first tag, and the quantity and convert controls remain live so a GM can set an amount before choosing the thing.
When a value is picked the search is replaced by the subject cell at the same 34px height and 180px minimum, so the row does not jump once it is complete.
A row whose value names a subject its catalogue no longer holds has a value: it draws the missing face, a disabled Missing tag, beside the id it holds read-only on a component or currency row, with its kind, amount and remove, never the search; over an empty catalogue a component or currency row keeps the empty-catalogue field instead, since nothing is offered in its place.

The control that converts a standalone row into a choice group and the control that adds an alternative to an existing group MUST open the SAME menu, with the same options in the same order, because both answer the same question: what kind is the next alternative.
That menu lists the offered kinds for the row’s context, each with its kind tint, and choosing one appends an EMPTY ROW OF THAT KIND rather than a blank the GM has to interpret.

The offered subset belongs to the SURFACE and not to the row, and the kind select, the convert menu and the set's adder MUST all state the same subset; the All of convert menu and an All-of Alternative's adder MUST state that subset less essence and tool.
A downtime activity awards what a patron can hand over, so it offers `component`, `currency` and `knowledge` — teaching a recipe is a reward a patron can give.
A gathering task's result set offers `component`, and `currency` while the system takes part in currency and world units exist; its d100 drop rows and Progressive steps offer `component` alone.
A currency row it holds while currency is off is drawn read-only, with gathering's own hint that no attempt can start until Currency is switched back on under System Overview's Optional features or the row is removed.
Its set's adder reads **Result** whichever kinds it offers.
It hands over material the character carried back, and neither recipe knowledge nor a completed activity is something a wilderness task produces.
A row that offers a kind its surface cannot award is authoring that validation has to reject later.

A `currency` row on the RESULT side opens a body for what the reward is CALLED and why the player gets it, because an amount of a currency states a quantity and no meaning.
Both fields are OPTIONAL and the row is complete without them.
The body states what the player will see, and where neither field is filled it says so plainly rather than showing an empty preview.
NO OTHER KIND opens this body: a component, an essence and a piece of recipe knowledge each name a record whose own name is the label, and a second name for them would be two names for one thing.

An adder is named for WHAT IT ADDS rather than for the kinds it offers — `Alternative` inside a choice group, `Ingredient` in an ingredient set, `Result` in a result set — and it opens the same kind menu the convert control opens.
Naming the adders after the kinds would state the menu's own list twice.

#### Scenario: The same authoring surface is used for results

- **WHEN** the row is rendered in a result context
- **THEN** its kind select offers only the result kinds its surface awards — in a recipe, component, currency and knowledge
- **AND** it offers neither tag nor essence

#### Scenario: A tag requirement matches on more than one tag

- **WHEN** a GM adds a second tag to a tag row
- **THEN** the row renders both as removable chips followed by the adder
- **AND** the any-of / all-of control stays where it stood while one tag was held

#### Scenario: A tag requirement names its tags

- **WHEN** a tag row holds the stored tag `solvent`
- **THEN** its chip and its catalogue row read `#solvent`
- **AND** the row still stores and matches `solvent`

#### Scenario: A GM looks for a rolled amount on a requirement

- **WHEN** a row is rendered in an ingredient context
- **THEN** its amount is a fixed integer and no fixed-or-rolled control is offered
- **AND** the rolled form remains available on the result side alone

#### Scenario: A GM adds a requirement before choosing what it is

- **WHEN** a new requirement row is added
- **THEN** the catalogue search occupies the subject cell and stretches
- **AND** the quantity control is usable before a value is chosen

#### Scenario: A requirement gains an alternative

- **WHEN** a GM uses a standalone row’s convert control
- **THEN** the row becomes the first member of a choice group
- **AND** neither that row nor any sibling member renders the convert control again

#### Scenario: A reader scans a list of mixed requirement kinds

- **WHEN** a step lists requirements of several kinds
- **THEN** each row leads with its kind-tinted chip
- **AND** a tag row is purple, distinguishing the one abstract kind from the concrete ones

#### Scenario: A GM awards a sum of money for a stated reason

- **WHEN** a GM sets a result row's kind to currency
- **THEN** the row opens a body for what the reward is called and why it is given
- **AND** the row is complete whether or not either field is filled

#### Scenario: A gathering task offers fewer kinds than a downtime activity

- **WHEN** a result row is rendered inside a gathering task's Simple or Routed set, or its d100 Failure set, while the system takes part in currency and world units exist
- **THEN** its set's adder offers component and currency, and never knowledge
- **AND** a d100 drop row or a Progressive step offers component alone
- **AND** a currency row held while currency is off is drawn read-only with gathering's own hint

#### Scenario: Both triggers open one kind menu

- **WHEN** a GM opens the kind menu from a standalone row's convert control and from a choice group's `Alternative` adder
- **THEN** both menus carry the same heading and the same kinds in the same order, the heading being "Accept instead" on the ingredient side and "Add an alternative" on the result side
- **AND** choosing a kind from either appends an empty row of that kind and moves focus to its name field

### Requirement: Simple and alchemy carry a reserved failure set

`simple` and alchemy-simple do not route: one ingredient set, one success result set, and nothing to assign.
They MAY carry a second result set selected BY ROLE — the results a failed check awards — and it is optional in both directions: absent, or authored and left empty, a failed check produces nothing.

The GM opts in through one toggle, "Award results on a failed check", wherever the recipe's check can fail: `simple` with the crafting check enabled, and alchemy's simple check mode.
The opt-in IS the presence of the `role: 'failure'` group, so the persisted shape gains nothing: turning the toggle on adds that group empty, and turning it off removes it, with any results it holds, from the draft as removing any set does.
The surface MUST NOT draw or synthesize the failure set while the group is absent, and an edit to the success set MUST NOT create it.
Where the system's failure-result policy forbids results on failure, the toggle cannot add the group: it is disabled while off, states why and links to the Checks Studio, because only the policy can make the set award anything.
A group already present under such a policy stays drawn with that reason and awards nothing, and the toggle still removes it.

A role-selected set carries NO source list and cannot be assigned to anything, because a role is not a mapping; the surface says what produces it in words rather than offering a control that would imply otherwise.
It is also NOT RENAMEABLE: nothing refers to it by name, so a rename would change nothing, and offering the control would imply a reference that does not exist.
The surface marks which sets those are — rather than shipping a name field that silently does nothing — so a GM can tell a role-selected set from an authored one at a glance.

Validation counts only the non-failure set toward the exactly-one-success-set rule, so carrying a failure set never makes a simple recipe invalid.

An AUTHORED result set name MUST NOT be a reserved failure keyword, because the routed modes match an outcome against those words and a set borrowing one would be selected by the failure path rather than by its tier.
`progressive` has no reserved failure set at all.

#### Scenario: A GM allows results on a failed craft

- **WHEN** a GM turns on "Award results on a failed check" on a simple or alchemy recipe
- **THEN** a `role: 'failure'` group is added and its set appears, marked as filled by role rather than by assignment
- **AND** it offers no source list and no rename, because nothing routes to it and nothing refers to it by name

#### Scenario: A recipe has not opted into failure results

- **WHEN** a simple or alchemy recipe carries no `role: 'failure'` group
- **THEN** the surface draws no failure set and the toggle reads off
- **AND** an edit to the success set leaves the recipe without the group

### Requirement: Sets and groups are the container layer above the row

A SET is the parent container: an INGREDIENT SET holds what a craft consumes and a RESULT SET holds what it produces.

The vocabulary is stated because the model and the interface differ, and the difference has already produced drift.
`DOMAIN.md` names the parent on the ingredient side an **Ingredient Set** and the OR-alternative bundle inside it an **Ingredient Group**, so on that side `group` is the CHILD level.
The result-side parent carries the model identifier `ResultGroup`, which reuses `group` at the PARENT level and is the source of the confusion.
The interface therefore says **result set** for the parent, matching its ingredient-side twin, and reserves **choice group** for the OR-alternative bundle on either side.
User-facing strings in `lang/en.json` say result set; engine-authored validation messages and default set names still say result group, recorded as a migration.
The persisted identifier is out of scope for this capability and does not change.
Both hold the SAME TWO ELEMENTS — picker rows and choice groups — and the authoring surface MUST render them as the same shape so the two sides of a recipe read as one model.
There is no separate result row: what differs between the two sets is the ROLE the set carries, which restricts the kinds a row may offer, and nothing else about the row changes.

A set MUST be renameable in the surface that shows it, because every other surface refers to a set by its name — a routing select, a validation message, a tier assignment.
A set addressable only by position is what makes reordering dangerous.

A CHOICE GROUP is this document's name for the OR-alternative bundle `DOMAIN.md` calls an Ingredient Group, widened because the same bundle is valid on the result side where "ingredient" would be wrong.
It ships as `ChoiceGroup` in both forms, the result-side form adding the award header, and its one `Alternative` adder opens the kind menu a standalone row's convert control opens.
On the ingredient side it is exactly that OR: the crafter spends one alternative and the rest are untouched.
On the ingredient side, an All-of Alternative MUST be valid only as a choice-group member, hold two or more requirement rows and rows only, and be drawn as one All of group whose header carries the pill, Ungroup and remove.
The All of group is the shared `<Well>` at its own geometry, 12px in on `--fab-bg-1`, and not a hand-drawn box at the brief's 9px on `--fab-bg-2`.
On the result side, an All-of Alternative MUST be valid only as a choice-group member and hold two or more result rows; it is drawn as the ingredient side draws it, except that under a rolled chooser its header carries the range cell, the one documented divergence.
Its hint reads "awarded together", its adder is the set's `Result` adder over the set's result kinds, and each row keeps its Fixed | Rolled amount and a currency row its naming body.
An All of group with a row naming nothing, or fewer than two rows, MUST draw a 1px edge in the solid `--fab-danger` and a one-line caption under its header in `--fab-danger-text` saying what is wrong ("Choose every requirement" or "Needs two or more requirements", and "result" on the result side), which describes the group by `aria-describedby`.
The empty row's search field MUST carry `aria-invalid="true"`, and the incomplete group blocks enabling, never saving.
On the RESULT side the bundle is not always exclusive — its award strategy states how many of its alternatives are handed over — so the name is retained for the shape the two sides share, which is a set of alternatives authored as one thing, rather than for the cardinality, which differs by side.
Where the two documents are read together, they name one thing.
`<ChoiceGroup>` takes `offer`, `{ kinds, readonlyKinds, catalogue }`, which its caller builds through `src/ui/presenters/ingredientOffer.js` from a system's records, whose `kindsAllowed` is an allow-list intersected with the kinds it offers, so the action editor's materials offer component and currency only; and it takes `orHint`, the bare row's `or…` tooltip, absent saying what it always has.
`<ChoiceGroup>` takes `optionDetail`, a snippet `(option, index)` drawn beneath each ingredient-side row in both the bare and the box forms, so an iterative recipe states each component row's Starting counters there.
`<ChoiceGroup>` also takes `memberDetail`, a snippet `(index)` drawn last inside each member's own `PickerRow` card on both sides, in a full-width box of its own after the remove button, which the published `memberDetail` item slot fills by position.
A `PickerRow`'s kind slot MUST be wide enough for the longest kind word it offers, a row whose words fit keeping its width, and its published `leading` slot MUST draw first in its controls, before the amount.
A `PickerRow`'s controls MUST wrap within the row, right-aligned with the remove button last, when their width passes the row's, and a row whose controls fit MUST be drawn unchanged.
Absent, the group draws exactly what it drew before.
`<ChoiceOptionList>` takes `ariaLabel`, which names its radiogroup without drawing the visible heading; absent, `label` names it.
`<ListRow>` takes `asideControls`, under which the aside's own controls, and the whole box of a `radiogroup`, sit above the open control and take their own clicks, so a click between two radios presses neither, while the rest of the aside still opens the row; absent, the aside lies wholly beneath it.
A choice group is valid in BOTH containers and means something different in each, which the surface MUST make legible.
In an ingredient set it is the crafter deciding what to spend.
In a result set it is the REWARD being selected — by the player, or by the roll, as the requirement "A result-side choice group states who chooses and how many it awards" specifies.
A design that treats choice as ingredient-only cannot express a recipe that offers a reward the player picks.

The ROUTED modes select exactly one result set per craft attempt, which is what makes the result set and not the individual result row their unit of routing.
That is a property of those modes and not of the model: `progressive` awards EVERY result set whose difficulty threshold the roll meets or exceeds, which is the stated distinction between it and the routed modes.
A surface that assumes single selection everywhere renders progressive wrongly.

Under `routedByIngredients` the set the crafter satisfies names exactly one result set, and several ingredient sets MAY name the same result set.
A set MUST NOT name more than one result set: the engine would have no basis to choose between them.
Under `routedByCheck` the check outcome tier names the result set, several tiers MAY name the same result set, and the check is required.
A failure-marked tier is offered for assignment only where the system's failure-result policy permits results on failure, as `ui-system-studio` specifies.
Where the policy forbids it, the tier is not offered, an assignment already authored stays on disk and stops routing, and the overview's row for that tier reads "routing not permitted by this system" in place of its select.

A result set is a CONTAINER in every mode, and the routed modes MUST NOT reduce it to a routing target.
Wherever a result set appears it holds the rows and choice groups it produces AND states what routes into it, so a GM authoring what a tier awards does so in one place rather than assigning in one surface and editing in another.
Assignment is possible from EITHER end — the set or tier names its result set, or the result set takes a source — because a GM arrives at the relation from both directions.

The routing relation MUST be stated in BOTH directions.
The thing that routes names its result set, and the RESULT SET names its sources: the ingredient sets that select it, or the outcome tiers that do.
Without the inbound direction a GM editing a result set cannot tell what reaches it, and cannot tell that editing it changes what two sets or two tiers award.
Where several sources share a result set, each source says the target is shared and how many sources hold it.
A result set with NO inbound route states that in place, with the action that fixes it, rather than waiting for validation to report it.

Each source MUST show the set a craft EFFECTIVELY awards, not only an explicit assignment.
Where nothing names its target explicitly, the target is the mode's fallback and the source marks it with a "default" hint, so an inherited target reads differently from a chosen one.
Under `routedByIngredients` the fallback is the result sets the set's legacy `resultMapping` names where it carries one, else the scope's first result set.
Under `routedByCheck` a fallback exists only where no result set in the scope carries a tier assignment: the target is then the scope's only result set or, among several, the result set whose name matches the tier, and a tier named by a reserved failure keyword reaches nothing.
Where any result set in the scope carries a tier assignment there is no fallback, and a success tier that no result set lists is unrouted rather than defaulted.
A failure-marked tier never takes a fallback, because a failed check awards only through an explicit assignment the policy permits.
The shared marker, its count and the unreachable state MUST be computed from that effective routing, so a set a fallback reaches is never reported unreachable.
A set's own source list names a source that reaches it by fallback too, with the same hint, so the two directions agree.

The routing surface MUST surface two authoring hazards rather than leaving them to be discovered at play.
A value between two fixed tiers that no tier claims is a GAP: the roll matches nothing, the craft is rolled but unrouted, and it fails outright rather than degrading.
The overview draws a gap in place as a blocked row naming the unclaimed values, with no target select and with the "Edit outcome tiers" action, because the fix belongs to the system's tiers rather than to the recipe.
Its blocking severity is owned by the Checks Studio, which reports it as the readiness issue `rangeGap` that `resolution-modes` specifies, and recipe readiness MUST NOT raise it a second time.
A result set that no ingredient set and no tier reaches, explicitly or by fallback, is UNREACHABLE: authored, valid, and never producible.

The routing is authored in TWO surfaces, and neither is a copy of the other.

A ROUTING OVERVIEW lists every source with the set it produces, one row each, and belongs on the record’s overview: it answers what the recipe does in one screen and lets a GM re-point routing without opening a set, which is the common edit.
It ships as `RoutingOverview`; the recipe Overview draws one per step scope, and the component Salvage card draws its outcome routing with it.
The SET CARD holds the set’s own contents and states what routes into it, which is where the rarer edit happens.
It ships as `SetCard`, and the line naming what routes into the set as `RouteSources`.
On the set card, an assignment that stays on disk but does not route is listed struck rather than hidden, and the GM can remove it there.
Both write the same field, and assignment therefore works from either end.

An overview row reserves a fixed trailing column for its shared-target marker, so the control naming the set sits at one position down the list and a marker on one row does not move the control on another.
Creating an ingredient set or a result set is an adder beneath that list, and a newly created result set is immediately selectable from every row above it.
Under `routedByCheck` the tier list belongs to the SYSTEM rather than to the recipe, so the surface states that the recipe assigns result sets to those tiers and edits the tiers themselves in the Checks Studio, which an "Edit outcome tiers" action beside the list opens.

A mode change that would reduce the permitted cardinality MUST state what it will delete before the switch rather than reporting it afterwards.

#### Scenario: A recipe offers the player a choice of reward

- **WHEN** a GM authors alternatives inside a result set
- **THEN** the result set renders the same choice group used on the ingredient side
- **AND** the player picks at award time: one under any one of, up to N under up to N

#### Scenario: A GM opens a result set two tiers share

- **WHEN** a GM opens a result set that two outcome tiers route to
- **THEN** the result set names both tiers as its sources
- **AND** each of those tiers states that its target is shared

#### Scenario: A result set has no inbound route

- **WHEN** a result set is reached by no ingredient set and no outcome tier, explicitly or by fallback
- **THEN** the result set states that it is unreachable, in place
- **AND** it offers the action that routes something to it

#### Scenario: Two outcome tiers award the same thing

- **WHEN** two check outcome tiers should produce the same reward
- **THEN** both tiers name the same result set
- **AND** the result set is not duplicated to serve them

#### Scenario: An ingredient set names no result set

- **WHEN** a recipe routed by ingredients holds an ingredient set that names no result set
- **THEN** its overview row shows the result set resolution would award, with a "default" hint
- **AND** that result set is not reported unreachable

#### Scenario: Fixed tiers leave a gap

- **WHEN** the system's fixed outcome tiers leave a value between two tiers unclaimed
- **THEN** the overview draws a blocked row for it with no target select and the "Edit outcome tiers" action
- **AND** recipe readiness raises no issue for it, the Checks Studio's `rangeGap` being its report

### Requirement: A result-side choice group states who chooses and how many it awards

A choice group in a RESULT set carries two settings its ingredient-side twin does not, and both belong to the GROUP rather than to its rows.
An ingredient-side group is always one-of and always the crafter's decision, so neither setting has anything to select there and an ingredient-side group MUST NOT render either one.
Offering a choice the model does not have is worse than offering none.

THE CHOOSER names who picks the alternative, and it has exactly two values: the PLAYER chooses, or the ROLL decides.
It is a different mechanism from `playerPicks`, which names who selects a check MODIFIER and is specified by the resolution-modes capability, and the two MUST NOT be unified: they decide over different objects, at different points, with different cardinalities.
It MUST be a segmented control and MUST NOT be a toggle.
Both values are live behaviour and neither is the absence of the other, so a two-state switch would state one of them as an off position it does not have.
It sits in the group HEADER because it governs the whole bundle, and a copy on each row would invite a reader to set it per alternative.

The chooser decides which controls the rows carry, and the surface MUST show only the ones the current value can fire.
Under `rolled` the group states its SELECTION EXPRESSION in the header and each alternative carries a RANGE cell naming the values that select it.
The range cell stands at the row's end, in the convert control's slot after the amount and before the remove: a divider that wraps with it, a die glyph, then the lowest and the highest roll.
Under player-chooses both are hidden, because a range with no roll behind it is authoring that can never fire.
The rows are otherwise the same row in both states: only the range cell appears and disappears.

On a rolled result-side choice group each alternative MUST carry one range cell, an All-of Alternative in its header and a plain row in its row.
A member of a rolled group MUST NOT carry the All of convert control, because the range cell holds that slot; a GM bundles one by switching to player-chooses, converting it and switching back, and switching the chooser keeps every All-of Alternative and its range.

A range cell and an amount are different facts and MUST stay separately controlled.
The range says WHICH alternative the roll selects; the amount says HOW MANY of it are awarded, and keeps the fixed-or-rolled control every result amount carries.

A result-side choice group MAY forward a `subjectControls` snippet to each of its rows, a member and an All-of part alike, and a progressive stage list forwards it to each stage.
`PickerRow` draws it right after the name field and the level cell on the row's first line, and the row's `trailing` and `detail` stay their owners'.
The same row opens a hidden result's body, "Call it" and "Describe it", beneath it when `PickerRow` is given `hiddenResult`, and the body draws for no other kind.
Both props are unpublished.

THE AWARD STRATEGY states how many alternatives the group hands over, and it is a closed set of two:

- `any one of` awards exactly one.
- `up to N` awards more than one, bounded by N.

It is called a STRATEGY and not an award mode deliberately: `awardMode` is already canon on `progressive`, where it carries `partial`, `equal` and `exceed` and decides how a check-value budget is spent across an ordered result list.
Two policies about what gets awarded, sharing one name, is a collision the persisted shape would inherit.

`up to N` is a CEILING and never more than N, whatever else is set.
Under player-chooses it is the player's ceiling and fewer is a legal outcome.
Under a roll it is a ceiling for the reason the pool can run out — an N above the alternative count awards all of them — unless repeats are allowed, where the pool never runs out and N is exact.

A REPEATED DRAW IS NOT A THIRD STRATEGY, and MUST NOT be modelled as one.
A draw of N is `up to N` under a roll: the same count, the same ceiling, differing only in whether the same alternative may come up twice — which is one setting, not one operation.
Two ways to author one behaviour is the drift the closed set exists to prevent.

N takes the SAME fixed-or-rolled control a result amount takes — a stepper, or the shared expression control — switched in place in one slot.
A rolled N states its expression and NO resolved value, for the reason a rolled amount does: the header has no actor in scope.

Every Award Strategy (`anyOne`, `upTo`, with or without replacement) MUST count an All-of Alternative as one alternative and award all of its rows.

REPEATS are a setting of ONE CELL of the matrix: `up to N` under a roll, and nowhere else.
Under `any one of` there is nothing to repeat, and under player-chooses a person picking twice from a list of things they can see is not a repeat but a mistake the surface should not offer.
A setting with no behaviour behind it invites a GM to hunt for a difference that does not exist, so it is ABSENT rather than disabled in the three cells that cannot use it.

It defaults to NO REPEATS, and it states its own current value in plain terms rather than being read as a checked box or as the statistical name for it.
It is a quiet status button that names its own value — a `···` mark, then the word, on no edge — and never a bordered button or a checkbox.
A GM reads "up to 3, unique" and "up to 3, repeats allowed" without help; "with replacement" asks them to translate.
With repeats allowed the same alternative may be awarded more than once and N is exact; without, the awards are distinct and an N above the alternative count exhausts the bundle rather than erroring.

NO STRATEGY PINS THE CHOOSER.
Every cell of the two-by-two is authorable, which is the point of folding the repeated draw into the one it duplicated: there is no combination left that needs forbidding, and so no control that has to be locked or hidden to keep one out.

The group header reads LEFT TO RIGHT as one sentence — award strategy, N, repeats, chooser — with a help line beneath it restating the resolved behaviour in prose.
Four controls in a row are read faster as a sentence than as a form.
A setting the current combination cannot use is ABSENT rather than rendered inert, and every setting it can use sits where it sat before, so the controls a reader has learned stay put.
The header states each setting ONCE, in the control that owns it.
A badge or pill restating a value the control beside it already carries is FORBIDDEN: it says the same thing twice, and because its width tracks the value, editing N or the strategy moves every control after it.
A caption that reads back the state is a help line beneath the header, where nothing is aligned to it.

The SELECTION EXPRESSION is the group's OWN roll and not the craft's check.
A routed craft has already rolled once to reach this set, and reading that same total here would leave the group's authored expression with nothing to do.
It resolves against the CRAFTING CHARACTER, the actor every other rolled amount in the craft resolves against, so a group is authored once and reads correctly for whoever crafts.

Where a roll awards more than one alternative, the selection expression is rolled ONCE PER AWARD rather than once for the group.
A single roll would select the same alternative every time, which is not a selection at all.

A roll that lands below every range start selects the lowest alternative, and one above the highest end selects the highest.
A roll selects the member with the highest range start at or below it, and a roll below every start selects the lowest, so no authored group can produce nothing.
This is deliberately unlike outcome-tier routing, where a value no tier claims is a blocking GAP — a craft that has already succeeded must still award what it was routed to, so the group clamps rather than failing at the last step.

A result-side choice group is NOT legal inside a `progressive` result group, and the surface MUST NOT offer its controls there.
Progressive walks an ordered result list against a check-value budget and awards every entry the roll affords, with no per-entry choice and no per-entry quantity.
A bundle that states who chooses and how many it hands over has nothing to mean inside that walk, so offering the chooser or the award strategy would author a setting the engine cannot honour.
The other four modes are unaffected: each routes to exactly one result set, and what a group inside that set awards is a within-group concern.

A FAILURE-ROLE result set MAY carry a chooser and an award strategy on the same terms as any other result set.
What a failed check awards is as authorable as what a successful one does, and the reserved role is a statement about ROUTING — that the set is selected by role rather than named by a tier — rather than about the shape of what the set holds.

A container-level group adder MUST NOT exist.
A set's adders create ROWS, and a group is always something an existing row BECAME, reached through the convert control that row already carries.
An "add group" button beside "add result" would ask a GM to state what the alternatives are before stating what the first one replaces, and would leave two paths to one construct.

The persisted shape of the chooser, the award strategy, N and replacement is out of scope for this capability: it is `Result.chooser`, `Result.awardStrategy`, `Result.awardCount`/`awardCountFormula` and `Result.withReplacement`, specified under §Result in the `data-models` capability.

#### Scenario: A GM lets the dice decide which reward is awarded

- **WHEN** a GM sets a result-side choice group's chooser to rolled
- **THEN** the group states its selection expression in its header
- **AND** each alternative carries, at its row's end after its amount, the range cell that names the values selecting it

#### Scenario: A GM offers the player a choice of two rewards

- **WHEN** a GM sets that same group's chooser back to player-chooses
- **THEN** the selection expression and every range cell are hidden
- **AND** each alternative keeps its own fixed-or-rolled amount

#### Scenario: A player is offered more than one reward

- **WHEN** a GM sets a result-side group to up to N with the player choosing
- **THEN** the header states N through the same fixed-or-rolled control an amount uses
- **AND** the group renders no repeats setting, because a person picking from a visible list cannot repeat

#### Scenario: A roll may award the same reward twice

- **WHEN** a GM sets a result-side group to up to N and hands the choice to the roll
- **THEN** the group offers the repeats setting, defaulting to unique
- **AND** allowing repeats makes N exact rather than a ceiling

#### Scenario: A rolled result group holds an All-of Alternative

- **WHEN** a result-side choice group's chooser is rolled and one alternative is an All-of Alternative
- **THEN** that All-of carries one range cell in its header and its rows carry none
- **AND** no member of the group renders the All of convert control

#### Scenario: A GM authors an ingredient-side choice group

- **WHEN** a choice group is rendered inside an ingredient set
- **THEN** it renders neither a chooser nor an award strategy
- **AND** it resolves as one-of, decided by the crafter

#### Scenario: A selection roll lands outside every authored range

- **WHEN** a rolled choice group's selection expression returns a value above its highest authored range
- **THEN** the group awards the alternative that range names
- **AND** it does not report a gap, because a craft that has been routed here still awards something

#### Scenario: A rolled group of three selects three times

- **WHEN** a group set to up to 3 resolves under a roll
- **THEN** its selection expression is rolled once for each award
- **AND** the awards may land on different alternatives

#### Scenario: A GM authors a progressive recipe

- **WHEN** a result group belongs to a recipe resolving in progressive mode
- **THEN** the surface offers neither a chooser nor an award strategy inside it
- **AND** it states that progressive awards every entry the roll affords rather than selecting one

#### Scenario: A failed check awards one of several things

- **WHEN** a GM adds alternatives to a failure-role result set
- **THEN** the group carries the chooser and the award strategy any other result set carries
- **AND** the set stays selected by role rather than named by a tier

#### Scenario: A player picks a reward at award time

- **WHEN** a craft awards a group set to player-chooses
- **THEN** nothing from it is awarded until the player picks
- **AND** the pick renders through the requirement chooser's award face

#### Scenario: A player picks fewer than N

- **WHEN** the group is up to 2 under player-chooses
- **THEN** the face accepts one or two picks
- **AND** it refuses a third

#### Scenario: A selection roll lands between two ranges

- **WHEN** the roll falls in a hole between two authored ranges
- **THEN** the group awards the member whose range start is highest at or below it

#### Scenario: A rolled count comes up zero

- **WHEN** N resolves to 0
- **THEN** the group awards nothing
- **AND** no choice is left pending

### Requirement: Every select renders the app’s own option list

A native `select` popup is drawn by the operating system, so it ignores the theme, differs between browsers and platforms, and can carry no tick, group heading, description, badge, or reason for being unavailable.
Every select in the product MUST therefore render the app’s own option list, using the floating-surface geometry, whether or not the options need any of those affordances.
Consistency across machines is the reason, so a surface MUST NOT opt back into the native popup merely because a list is short.

THE IMPLEMENTATION IS `src/ui/svelte/components/Select.svelte`, composed over `SearchablePopover` with the query field suppressed unless the caller asks for search, and a surface that needs a one-of-N choice MUST render through it rather than restate its markup.

A select whose list is long enough to search takes `showSearch`, and the searchable form is the picker's own searchable shape rather than a second widget.
Its trigger announces `aria-haspopup="dialog"` and is no combobox, because the query field is the holder: opening moves focus into the field, which carries `role="combobox"`, `aria-controls` and `aria-activedescendant`, Escape closes the panel and returns focus to the trigger, and Tab moves through the panel's own stops — the field, then the create row while it is drawn — and from the last closes the panel without choosing, as every picker's Tab does.
Roving focus into the rows stays forbidden, so "into the list" is the cursor the field drives and the create row the list area draws, never a focused option.
The caller names the field (`searchLabel`) and the filtered emptiness (`noMatchesHint`) in its own words, and a `filteredCountTemplate` adds the matched count in a polite live region that the panel keeps mounted while it is open.
The form without `showSearch` keeps every word of the contract above it: the trigger is the combobox, announces a `listbox` and holds focus throughout.

An option may carry an `icon`, a glyph drawn before its label and hidden from its name, and a `level` of 0 or 1 that draws the list as a two-level tree.
A level-1 option is indented under the nearest level-0 option above it, and its accessible description names that parent by its label, so a screen reader hears where a child sits without the indent; a numeric `level` of `1` or more draws at `1`, any other value draws at 0, and a level-1 option with no parent above it draws at 0, so the tree is capped at two levels.
An option may carry a `valueLabel`, final display text such as its parent's label and its own: while the option is chosen the trigger draws it, and reads it as the value, in place of `label`, which the open list still draws, and a query matches it as well as `label`, so typing a parent's name finds its children.
An option may carry a `group`, final display text: options that share one are drawn under one heading of that text, in the order the groups first appear, and an option whose `group` is not text or is blank sits under none.
A query that keeps a level-1 option and drops its parent still lists the parent above it, so a child never draws under another parent, and the polite count counts only the options the query matches.
Such a context parent is drawn muted and skipped by the cursor, while a pointer can still choose it.
The level is drawn by `SelectOptionLevel.svelte`, a part beside the panel, so the panel does not grow for a select-only concept.

A searchable select may offer a create row: `createTemplate`, whose `{name}` is the trimmed query, and `onCreate(query)`, over the panel's query-aware footer action.
The row is a focus stop in the list area, drawn only while the trimmed query names no option's label, ignoring case and runs of white space, and only for a `createTemplate` that is not white space alone, and a press hands the caller the query, closes the panel and returns focus to the trigger, choosing nothing.

The query matches an option's label and nothing else unless the caller opts in with `matchHint`, which also matches its `hint`, so a caller whose hints were written as descriptions never sees a row survive a query its label does not hold.
The shared CONTROLS that hosted a native select — `Pagination` from the primitive set (on `SegmentedControl`), `BulkEditSelect`, an adjudicated non-member with a single caller, and `EntityListInspectorFrame`, a shared component still on the unregistered-shared ledger — are converted, so no member of the shared primitive set renders an operating-system popup.

A converted control keeps the identity handles its drivers address it by, and there are TWO of them rather than one.
The `data-*` hook a capture step, a mounted test and the smoke drive the control by moves onto the control's TRIGGER, because a hook forwarded to the wrapper around it would still resolve and would silently point one element too high.
And each option ROW carries its own identity handle — including a sentinel whose value is the empty string, because a picker that omits the handle on a falsy value leaves its default row unaddressable, which is the one row a "leave unchanged" list most needs a driver to be able to click.

A WRAPPING `<label>` IS DEMOTED TO A NON-LABELLING WRAPPER carrying the same class when the select it contains converts — a `<span>` where the class already sets `display`, a `<div>` or `Field as="div"` where it does not — and the trigger is named by `aria-labelledby` pointed at that same caption — unless the select carried its own `aria-label`, in which case that string is preserved verbatim as `ariaLabel`, because the wrapping label was never its accessible name.
The reason is the click, not the name: a `<label>` forwards a caption click into the control it wraps, the converted control is a `<button>` whose activation toggles a portaled panel, and that panel's outside-click dismissal listens on `mousedown` while it is open — so with the list open, the caption's own `mousedown` dismisses it and the forwarded click re-opens it, and the caption can never close the list.
The caption keeps its class and its layout and stops being a hit target, which is the accepted cost.
This rule REPLACES an earlier explanation that said a `<label>` cannot name a `<button>` at all; a `<button>` is labelable and the primitive's own labelled form relies on exactly that containment, so the conclusion was right and the ground beneath it was not.

AN `inline` CALLER STATES A PANEL `minWidth` whenever its widest option LABEL needs more than the panel's resolved width less the row's chrome, measured at 52px for a ticked row and 32px for an unticked one, and the trigger's own width floor is not that figure.
The two are different boxes: the panel draws every label at a fixed 12px where the `inline` trigger reads at 11.5px, and a ticked row adds a tick gutter and a row gap the trigger has no counterpart for, so a floor sized to the widest VALUE leaves the widest OPTION ellipsised — which is what the first shipping of the player app's conversion did at some of its sites.

A shared skin that a conversion appears to strand is NARROWED onto its remaining native carrier rather than deleted, until the last carrier converts.
Deleting it early drops a still-shipping control to the platform's own treatment, which is the defect this requirement exists to remove.
The player app's shared select skin is the first one to reach the end of that rule rather than to be narrowed by it.
The rules under `.fabricate-app` that themed the closed control, its option list and its focus ring are DELETED with the app's last native select, because no select is rendered under `.fabricate-app` any more — the shared play-surface class the player window and the interactables windows all emit.
That is the rule's reach and therefore the right test: the manager's remaining selects and the three `DialogV2` bodies carry their own skins, and neither ever inherited this one.
The manager's skin renders no native select: its element-level baseline, option list and `base-select` picker, the `.form-group` and gathering event editor `select` legs, and the `select` leg of the module focus pair are DELETED, because none of the three `DialogV2` bodies carries a Fabricate root for any of them to reach.
The carriers a root's skin answers for are this repository's own markup under that root; a companion module renders its own DOM inside the player host and styles it itself.
Deletion is right exactly when no carrier is left, and the check is the carrier rather than the calendar.

There is ONE exception, and it is structural rather than discretionary: a select inside a Foundry-owned dialog body.
`DialogV2` cleans its content and re-serialises it through `innerHTML`, so no mounted component and no attached listener survives, its callers read their value back through `form.elements`, and its `dialog` element has no application root to portal into.
A select there stays native, and the surrounding stylesheet gives the control a themed background, because `color-scheme` alone does not reach the popup.
There is no second exception by prose.
A component that states a reason of its own in a docblock is NOT exempt: the precedence order above no longer puts a shipped component's reasoning over this capability, and a reason nothing reads is not a decision anything can act on.
An element is exempted only by the mechanism `tests/components/design-system-debt-ratchets.test.js` reads — a `<!-- ratchet-exempt(design-system): reason -->` marker on the line above it — or, where the component is a set member, by a `divergent` entry naming the decision that keeps it native.
The gate compares with the base commit rather than with a recorded count, so a change may not add a native select, in a template or in a JavaScript dialog body, unless the element carries that marker; converting one is reported and never required.

A select whose trigger must not change width as its value changes takes `fill` and sits in a box the caller sizes: the trigger takes the box's width at every rung, a label longer than it ends in an ellipsis with the chevron at the trailing edge, and the list measures the filled trigger as it measures any.
Absent, the trigger hugs its label.

The selected tick is CONFIGURABLE and is a property of the list rather than of an option: it earns its column where options are close cousins and a reader must confirm which is live AND the trigger's own label does not settle it, and is dropped where the trigger already states the value and the list is short.
It ships and is exercised in BOTH polarities: kept for the scoped catalogue's lane filters and sort key, and for the bulk panel's check-tier list where two INSTRUCTIONS sit beside named tiers; dropped for the bulk panel's category axis.
It is a PROP rather than a variant so a caller states that judgement at the call site, which is why a component wrapping the select for several callers FORWARDS it rather than fixing it.

A select's trigger lets Tab and Shift+Tab through, closing an open list without choosing as focus moves on, lets an Escape through to the `Modal` that holds it when its list is closed, and stops every other key, and its list also closes once focus moves outside the trigger and the list, so a keyboard user never leaves an open list behind.
A `Select` with no option chosen inks its `placeholder` in `--fab-text-muted`, which clears 4.5:1 on each size's fill in all seven themes.
While the `Select` is disabled or invalid the placeholder takes the trigger's own ink instead.

A select's trigger marks keyboard focus with the module's 2px accent ring, 2px clear of the trigger so it reaches 4px beyond it on every side, beside the 1px edge turning to `--fab-accent-border`.
The edge alone differs from the unfocused edge by 1.56:1 to 2.58:1 across the seven palettes, under the 3:1 of WCAG 2.2 success criteria 1.4.11 and 2.4.13, so the ring is what marks focus.
The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and against each rung's own fill over them, at every size and in the read-only and invalid shapes.
A pointer press draws no ring, and under forced colours the ring is drawn in a system colour apart from the ground.
Because the ring is outset, a host that clips its descendants MUST leave 4px between a trigger and its clip edge, which is the reason the older inset ring on a flush `<select>` existed: the manager's environments filter bar and the roll prompt's scroll box now do, and `tests/components/select-ring-clip-rendered.test.js` measures every manager-select fixture subject against that reach.
One case is a known limit: a Select that sits flush to a manager editor tab panel's left edge is not covered by the fixture subjects.
The rail scope card's clearance is measured by `tests/components/manager-rail-ds-rendered.test.js`.

#### Scenario: A select offers three plain options

- **WHEN** a surface needs a one-of-N choice with no descriptions or badges
- **THEN** it still renders the app’s option list rather than a native popup

#### Scenario: A keyboard user tabs past an open select

- **WHEN** a select's list is open and the user presses Tab
- **THEN** the list closes without choosing and the trigger reads `aria-expanded="false"`
- **AND** focus moves to the next control, and a `keydown` listener above the select hears the Tab

#### Scenario: A searchable select offers to create what the query names

- **WHEN** a GM opens a searchable select of factions with a create row and types a name no faction has
- **THEN** focus is in the query field, the polite count reads the matched number, and the create row names the typed query
- **AND** pressing the row hands the caller the trimmed query, closes the list without choosing, and returns focus to the trigger

#### Scenario: A nested option names its parent

- **WHEN** a select draws a level-1 option under a level-0 option
- **THEN** the nested option is indented and its accessible description is the level-0 option's label

#### Scenario: A chosen nested option reads by its path

- **WHEN** a select's chosen option carries a `valueLabel`
- **THEN** the trigger draws the `valueLabel`, the open list draws the option's `label`, and a query naming its parent lists it

#### Scenario: A filled select keeps its width as its value changes

- **WHEN** a select with `fill` sits in a 240px box and the user chooses a label longer than the box
- **THEN** the trigger stays 240px wide, the label ends in an ellipsis and the chevron stays at the trailing edge
- **AND** the same select without `fill` widens to its new label

### Requirement: A duration is edited through DurationField

A recipe's duration, a step's duration and an iterative step's rest MUST be edited through `src/ui/svelte/components/DurationField.svelte`, a member of the shared primitive set, rather than a surface's own steppers.
The requirement binds those three editors; a count paired with a unit select, as the gathering regeneration interval is, is outside it.
It draws one vertical `Stepper` per unit the caller names, inline or in the shared `Popover` that a `Chip` trigger opens, and a companion draws it for a span of its own through the published seam.
It is a MEMBER and not a composition, because it owns three decisions no caller may restate: a value whose every unit counts zero is `null` once no key outside the duration units remains, a key outside the units drawn passes through unchanged, and no count is ever converted into another unit.
Each count reads as a whole number of zero or more, and a right-click on the trigger zeroes the drawn units and keeps every other key.
A bounds input drawn as two steppers stays ruled out; a duration is one field.
The units are `years`, `months`, `weeks`, `days`, `hours` and `minutes`, drawn in that descending order, and a caller that names none draws core's five, which leave `weeks` out, so a recipe's stored duration never gains a key it did not hold.
A step adds a drawn unit the value lacks in ascending order; that is the field's own rule, not a stored one.
A recipe or a step saved through the field stores the same `timeRequirement` it stored through the editors the field replaced, and a rest the same `rest.time`, because `Recipe`'s normalizer and the rest's rebuild the value in their own order whatever order the field emits.

Its family is rooted at `.fabricate-duration-field` and its panel at `.fabricate-duration-field-panel`, never under `.fabricate-manager`, so it draws alike under any root and under the standalone style root.
The trigger is a `Chip` at its `action` density, 34px high at radius 9, truncated with the full words in its `title`, and no rule outside the chip sets its height or corner.
The panel is the shared `Popover`, so its focus, Escape and outside-press rules are that primitive's; its unit cards are the inline form's, in equal `minmax(0, 1fr)` columns whose labels truncate, and it is at least 56px a unit, growing with its widest label up to the popover's 360px cap.
Its words come from the app localizer, and a caller outside the app reads the same formatters bound to Foundry's own, so no formatter of the unit words imports Foundry.

#### Scenario: A GM zeroes a recipe's duration

- **WHEN** a GM steps the last non-zero unit of a recipe's duration down to zero
- **THEN** the field reports `null`, and the recipe stores no duration

#### Scenario: A caller draws weeks

- **WHEN** a caller names `months`, `weeks`, `days` and `hours` and the value holds `{ weeks: 1, years: 2 }`
- **THEN** four columns draw, `weeks` reads 1, and a step of `days` reports a value that still holds `years: 2`

#### Scenario: A recipe saved through the field keeps its stored duration

- **WHEN** a recipe holding `{ minutes: 30, hours: 2, days: 0, months: 0, years: 0 }` is edited through the field and stepped back to the same counts
- **THEN** the saved `timeRequirement` equals the one it held, key for key and in the same order, because the recipe normalizer rebuilds it

#### Scenario: A keyboard user opens the popover form

- **WHEN** a keyboard user presses the trigger, tabs through the panel and presses Escape
- **THEN** focus enters the panel, Tab and Shift+Tab stay inside it, and Escape closes it with focus back on the trigger

### Requirement: Art that is an identity is picked as a picture

Where art IS the identity of a record — a recipe, a gathering task, a gathering event, an environment — the control MUST render the picture itself at a size worth looking at and MUST NOT render the stored path.
That control is `ArtPicker`.
The filled state MUST carry an explicit edit affordance — a pencil — because a picture with nothing on it does not read as a control, and the empty slot is legible as actionable while the filled one is not.
Empty is a dashed square holding a muted picture glyph, so it reads as a slot that takes a picture.
Filled is the art carrying an edit affordance present at rest and emphasised on hover and on focus.
Locked is the art with a padlock and no control.
Clear is an optional action.
Where art is an attribute rather than the identity (a gathering task’s depleted-marker art), the same control is used.

### Requirement: A table is used only where columns are compared

A headed, paged table is the right shape only where a reader compares the same field DOWN a column, such as a date, an amount or a name.
A record carrying art, a status and actions is a list row, and forcing it into columns costs those affordances and buys nothing; the test is whether the columns would be worth sorting.

A table states its record count in its heading rather than leaving it to be inferred from the pager, and scrolls horizontally inside its own container so the page never does.
It closes with the standard pagination bar WHEN the record count can exceed a page; a table whose rows are bounded and few — a craft’s inputs and outputs — carries no pager, and adding one to reach a uniform shape would be furniture.
A column header MUST NOT appear sortable unless sorting it is meaningful.
A column header, `DataTable`'s and `TreeTable`'s alike, MUST ink `--fab-text-muted` and clear 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, because it is small text.
An empty table keeps its heading and count, drops the header row, and says what would put a row in it.

Its one implementation is `src/ui/svelte/components/DataTable.svelte`, the library's `<DataTable>`, whose `heading` and `count` are the table's visible `<caption>`; it closes with the shipped pager only when it pages and its total exceeds the smallest page.
`DataTable` gains `hint` and `footer`, and a caller that passes neither renders the HTML it rendered before.
`DataTable` gains `pagerDensity`, `default` or `compact`, which it forwards to its pager's `density`; an omitted or unknown value reads `default`.
`DataTable` gains `rowTone(row)`, answering `''`, `info` or `danger`, which writes `is-tone-info` or `is-tone-danger` on that row's `<tr>`; any other answer writes nothing, so a caller that passes none renders the HTML it rendered before.
A toned row's cells take the tone's soft ground and its first cell a 3px bar in the tone's border colour, drawn as the selected row's bar is, so the row never moves; a selected row's face wins.
The tone never states the state alone: the row's text or a control's name carries it.
`DataTable` gains `total`, the pager's numeric row total, so a caller whose `count` is a string such as "4 of 36 characters" still pages; it defaults to `count` when that is a number, else to the rows passed.
A compact pager closes the table's frame as its `edge`, so it carries the section inset rather than meeting the frame's border.
`hint` is a second caption line, outside the table's accessible name, that describes the table through `aria-describedby`.
`footer` draws inside the frame after the scroll container and, when the table pages, after the pager, so an adder and its notes sit under the rows.
A `chip` cell, and a `text` cell's `chip`, take an array of chips as well as one, drawn in order as a run of `row`-density chips 4px apart that wraps onto further lines where the column is too narrow, so a 38px row grows to hold the run and no chip is cut or overlaps another; one chip draws exactly as it did before the run existed.
An available action's `description` is its accessible description, as an unavailable one's `disabledReason` is, and is never drawn as a tooltip.
`onRowsDrawn(keys)` is called in a microtask after the flush that drew a mount's rows, or an update's that changed which rows are drawn or their order, outside any effect, with the key of every row drawn, in order, so a caller can reach each row's `<tr>` through the attributes its `data` writes; with no `onRowsDrawn` it does no work, and one first passed later hears the rows then drawn.
Both are painted from the component's own style block, as `:global` rules rooted at `fabricate-data-table`, so the root's class and the family in the module sheet do not move.
`TreeTable` is the shape where the rows nest to two or three levels; a flat record list is a `DataTable`.
`IoTable`'s essence, tool and output groups in the crafting detail are tables, bounded and with no pager.
The gathering task editor's drop rules are an ordered `SortableList` of `PickerRow`s, unpaged, with the opened rule shown by its own disclosure.
The crafting detail's ingredient rail stays the requirement chooser's, and `OutcomeTierTable` is a ladder rather than a table, owned by `OutcomeLadder`.
A table whose rows hold controls keeps a taller row than the specimen's text rows, because its controls set the row's height.
A drop rule with a dice amount draws its expression in its row's Rolled field, and read-only in the opened rule's inspector through the amount slot's static read-only form.

A column's cells are declarative: a column's `cell` is `text`, the default, `chip`, `figure`, `progress`, `identity` or `actions`, each read from the row's member under the column's `key`, so a table needs no snippet of its own for a status, a figure or a row's verbs.
A chip cell is the shared `Chip` at the `row` density, on one of the tones a companion may pass, `positive`, `warning`, `info`, `danger`, `neutral` or `accent`, and any other tone draws the untoned chip.
A figure cell sits at the column's end in the mono face, and the caller formats it.
A text cell also takes `{ text, chip }`, a chip cell's value as `chip`, drawn after the words on their line at the chip cell's density and tones, so a count can carry its state; a blank chip draws the words alone, and a row header's selection button and the column's sorting are unchanged (`data-table-fill-mounted.test.js`).
A progress cell is `{ bars: [{ label, value, tone, tag }], more, empty }`: it draws at most three compact `FillBar`s, each a `progressbar` named by `aria-labelledby` its label's own span, so the label is read once, that carries `aria-valuemin`, `aria-valuemax` and `aria-valuenow` as its whole-number percentage, `value` being 0 to 1 and clamped, with the percentage drawn after the track and hidden from assistive technology.
A bar's optional `tag` is `{ label, title, tone }`: a `list`-density `Chip` before the label, neutral unless `tone` is a chip cell tone, whose `title` is its tooltip, and the bar's `aria-describedby` names a hidden line of the tag's label and title; a `tag` with a blank `label` draws nothing, and the chip MUST NOT overlap the track at any cell width, so the label gives way first.
No bar part has a zero minimum, so the cell's min-content is each bar's chip, shortest track and percentage, and no percentage leaves its cell at any table width: the table scrolls first (`data-table-hide-below-rendered.test.js`).
A progress value's optional `empty`, final display text, MUST be drawn as one muted line in the "+N more" line's ink when the cell draws no bar and counts no further bar, so a row with nothing underway reads as such.
A bar with a blank `label` is dropped, and a label wider than its share is cut with an ellipsis and carries its full text as a `title`.
It then draws one muted line, "+N more", where N is `more` plus every bar past the third, in the column's `moreTemplate` or else the localized English, and draws no line at 0.
The table sorts nothing, so a sortable progress column's order is the mean of every bar's clamped `value`, a row with no bar counting 0, which the caller computes.
An identity cell is `{ label, sub, art, icon }`: a 28px tile, then the label at weight 600 in `--fab-text` over `sub`, and a value that is not a plain object with a label draws nothing.
`sub` MUST read at 4.5:1 on every row ground: `--fab-text-muted` on the table's own ground, and `--fab-text-secondary` on a selected, hovered, info- or danger-toned row, where the muted ink falls short; the progress cell's percentage and "+N more" line follow the same rule (`text-muted-ground-contrast.test.js`).
A long label or `sub` MUST NOT widen its column: each MUST wrap onto further lines, breaking a word too long for the column, carrying its full text as a `title` and cutting nothing, before the column goes below its `minWidth`, because the lines add nothing to the column's min-content; without a floor the column MAY narrow to the tile (`data-table-identity-rendered.test.js`).
The tile is an `Avatar` of `art`, or of the label's initials, unless the value names an `icon`, which marks a record: then it is a `Medallion` of `art`, or of the glyph.
Art that cannot draw MUST fall back to the initials or the glyph: a video path is never drawn, and an image whose load fails is replaced until `art` names another path.
The tile is decoration, so the label and `sub` are the cell's words, and the initials MUST NOT join the name.
On the `rowHeader` column it stays the selection button, whose focus ring encloses the tile and both lines; the table sorts nothing, so a sortable identity column's order is its labels', which the caller applies.
A narrow window MUST be able to drop the columns it can spare, and a column's floor MUST be kept rather than crushed.
A column's `hideBelow` takes 480, 640, 900 or 1024: while the box the table scrolls in is narrower than the rung, the column's header and every one of its cells MUST NOT be drawn, leaving the layout and the accessibility tree together, so every drawn cell stays under its own header; at the rung's width and above it MUST be drawn (`data-table-hide-below-rendered.test.js`).
The `rowHeader` column and the first column MUST NOT hide, whatever rung they state, because the first cell draws the row's padding and its selected or toned bar, and a table always keeps one column; any other value reads as absent.
Each rung is a static container rule, the column's `col`, `th` and `td`s `display:none`, and only a table with a rung is a size container, filling the box it sits in, a block or its share of a flex row; a caller that passes neither an identity cell, a rung nor a floor renders the HTML it rendered before.
A column's `width` is the width it prefers, which the table's automatic layout may narrow; its `minWidth` MUST hold the whole column, padding included, in every engine, so it is written on the `col` and on each of the column's cells with `border-box` sizing, and the table scrolls in its own wrapper to keep it.
A column its rung hides MUST add no floor.
An actions cell holds the row's verbs at the column's end, each `{ id, label, ariaLabel, icon, role, disabled, disabledReason }`: one with a glyph is an `IconButton` named by its `ariaLabel`, else its label, one without a `Button` showing it, both at the 28px rung, so a row of actions keeps a row's height and clears the 24px pointer floor.
An action's `ariaLabel` MUST contain its visible label where it has no glyph (WCAG 2.5.3), and a blank or non-text one MUST leave the name as the label.
A disabled action is unavailable rather than disabled: it stays in the tab order, writes `aria-disabled`, and its `disabledReason` is its description, so a keyboard user who reaches it is told why; an icon action's tooltip shows its label and then the reason, and a worded one's the reason alone.
Each action is also described by its row's header cell, so a user tabbing through a column of repeated verbs hears whose row each acts on.
An action's id is unique among its row's actions by its text form, and a later repeat is dropped; a row's key is unique among the rows the same way.
A press or focus anywhere in an actions cell, its padding included, is the action's and never selects the row, and the press calls `onCellAction(rowKey, actionId)`.
Each action button's id is the table's `idStem`, the row's key and the action's id joined by `-`, each key writing every byte of a character outside `[A-Za-z0-9]` as `_` and two hex digits, the underscore included, so no two actions collide and each id is a CSS selector as written.
A row's attributes travel on its `data` member, spread on its `<tr>`, and its tone on its own `tone` member unless the caller passes `rowTone`; `rowKey` names the member keying each row, or is a function of the row and its index.
Sorting is the header's alone: a sortable column's header is the sort control, and its `sortLabels` describe the order its press applies.
A sortable header's glyph MUST follow its `aria-sort`: a caret up when ascending, a caret down when descending, and an idle double caret (`fa-sort`) while the column is not the sorted one, so an idle header never reads as ascending (`data-table-mounted.test.js`).
`paginationLabels`, `sortLabels` and `actionsLabel` carry the table's copy, and every word the caller does not pass localizes through the app's localizer.
The empty state's `{ label, icon }` action draws its glyph before the label, as `Button` draws one.
`headingHidden` MUST keep the heading and count as the table's accessible name while drawing neither; a caption holding no search and no hint then takes no room.
With no caption drawn, the header row MUST take the third spacing step above and below its labels, a loading, error or empty state MUST take it above, and a table that draws its heading MUST keep both as they were (`data-table-fill-rendered.test.js`).
`pagerPersistent` MUST draw the pager while `perPage` is set however few rows there are, as `Pagination`'s `persistent` does.
`pagerShowPage` MUST be the literal `true` alone and hand `showPage` to the table's own `Pagination`, so a compact pager draws "Page 1 of 3" and the default density, which always draws it, is unchanged.
`fill` MUST make the table take the height of the box it is placed in, a block with a height, a flex column or a grid row, and set no height of its own: its rows scroll inside the frame between a header row that stays at the top and the pager and footer, which stay at the bottom, and few rows leave the frame full height with the pager at its foot, each row at its own height (`data-table-fill-rendered.test.js`).
The caption, when drawn, scrolls up with the rows.
While the table scrolls sideways its caption MUST keep the width of the scroll box and stay at its left edge, so the heading, the count and the search stay in view, and a table that does not scroll sideways MUST draw it as before (`data-table-polish-rendered.test.js`).
A filled table's empty state MUST fill the room the frame has under the caption and above the pager and footer, and any other table's MUST keep its own height.
A text column's `muted` `true`, and only the literal, MUST ink its words in `--fab-text-muted`, and a text value's `sub` MUST draw a second line under the words in `--fab-text-muted`; on a selected, hovered or toned row both MUST take `--fab-text-secondary`, where the muted ink falls under 4.5:1.
The header row MUST hold the frame's opaque ground over every row scrolled beneath it, selected and toned rows included.
While its rows overflow, the scroll box MUST be a region named by the heading and count and a Tab stop drawing the accent ring inside the frame on all four sides, over the held header row, so the keyboard scrolls it; while they fit it MUST add no Tab stop, except that a region holding focus stays one until focus leaves it.
A table that states none of `fill`, `pagerPersistent`, `headingHidden`, a text cell's chip or an action's glyph MUST render the HTML it rendered before (`data-table-mounted.test.js`).

#### Scenario: A narrow window drops a spare column at its rung

- **WHEN** a table's Awaiting column states `hideBelow: 640`, and the box the table scrolls in is 639px wide
- **THEN** the column's header and cells are not drawn, and leave the accessibility tree together
- **AND** at 640px they are drawn again, each cell under its own header

#### Scenario: The row header and the first column never hide

- **WHEN** the `rowHeader` column, or the first column, states a `hideBelow` rung, and the table is narrower than it
- **THEN** that column is still drawn, with the row's padding and its selected or toned bar

#### Scenario: Floors scroll rather than crush

- **WHEN** the drawn columns' `minWidth` floors add up to more than the box the table scrolls in
- **THEN** every drawn column keeps its floor and the table scrolls sideways
- **AND** a long identity name wraps inside its column's floor rather than widen it

#### Scenario: A filled table keeps its frame and pager over few rows

- **WHEN** a table with `fill`, `perPage` 10 and `pagerPersistent` holds three rows in a box 420px tall
- **THEN** its frame is 420px tall, the pager sits on its bottom border and the rows keep their own height

#### Scenario: A filled table scrolls many rows under its header

- **WHEN** a filled table's rows overflow its box and are scrolled halfway
- **THEN** the header row stays at the top on its opaque ground and the pager stays at the bottom
- **AND** the scroll box is a Tab stop named as the table, which the keyboard scrolls

### Requirement: Validation is one screen everywhere

Every editor’s validation surface MUST use one arrangement: a verdict stating in the product’s own words what the blocking issues prevent, then the pass, warning and blocking counts in that order, then the issues grouped by the part of the record they belong to, in the order the editor’s own tabs run.
It is a full-width screen with no inspector rail, because the issues are the content.
The manager's shell selects full width per view, or per editor state where a predicate reads one (the gathering task editor's Validation tab, and its Results and Failure tabs in every mode that draws no rail body there; Routed keeps the rail on Results for its try-out roll, and d100 on Drops and Failure).
An editor whose validation is a tab is full width there or states why it keeps its third column: the Tool editor keeps it for its own content (`self-owned-3-track`), and the essence editor keeps the shared rail for its behaviour preview, which is recorded debt.
A passing group still renders, so a GM sees what was checked rather than inferring it from silence, and blocking issues sort above warnings inside a group.
A site MAY pass `issuesFirst` to lift warnings above passes as well, so every issue precedes every pass; the Checks validation route does, after the GM Checks Studio prototype's Validation frames.
Each issue offers an action that moves focus to the offending control.

- the action has ONE implementation, `src/ui/svelte/apps/manager/validationFocus.js`;
- an issue names TWO things — the route that brings its subject into view, and the subject itself, which is EITHER a control carrying `data-validation-target` or a record the route selects.
  The route is applied first and the subject is resolved after the destination has rendered, because a validation surface and its destination are mutually exclusive branches of one tab chain;
- a control that can be the subject takes `validationTarget` and writes it as `data-validation-target` on its one focusable element, never on a wrapper that takes no focus: `Select` on its trigger, `Stepper` on its input, `DurationField` on its trigger or first unit input, `RadioCardGroup` on the radio that holds the roving tab stop (the checked enabled one, else the first enabled one), and `SetPicker` on its Add button, as `ChoiceGroup` and `SegmentedControl` do;
- where the action reaches no control — the row named none, the one it named resolved to nothing, or the resolved element was refused — the action still moves focus to the destination panel, which declares `tabindex="-1"` and `data-keyboard-focus="true"`, so no activation leaves focus on the document body;
- the action refuses a destination it cannot, or must not, move the keyboard into rather than appearing to focus it.
  A disabled control is the one case this refusal reaches in ordinary use, so the row still changes route and simply leaves focus where it was;
- the destination is marked visibly however it was reached: the module's `:focus-visible` repaint covers the keyboard path, and because a programmatic focus following a pointer activation matches `:focus` but not `:focus-visible` — and the module's `:focus` reset strips the platform ring — the action additionally marks the focused control for the pointer path.
  That mark is rooted at the module, not at the validation family, which declares no focus rule of its own and must not begin to;
- the action's OUTCOME — where the GM landed and what now holds focus — is announced through a polite live region hosted by the editor shell rather than by the validation surface, because the surface is unmounted by the very route change it would announce.
  Focus moves first and the announcement follows.

The arrangement is fixed because validation is where a GM goes when something is wrong, which is the worst moment to make them learn a second layout.
Its one implementation is `src/ui/svelte/components/EditorValidationSurface.svelte`, the library's `<ValidationSummary>`: the verdict and the grouped rows are one entry, not two.
Each row's status pill MUST be the shared `Chip` in its severity's tone: `positive` for pass, `warning` for warn, `danger` for block, and its status icon and the summary's medallion ink in that severity's `-text` token.
A row title MUST draw at 12px and weight 600 in the default ink, its detail at 10.5px, the verdict's serif line at 15px, and each group's label as a `Kicker` beside its icon.
`EditorValidationSurface` is published through `game.fabricate.api.ui` under a Fabricate root with only the keys the ui-extension-points capability states: a published row is `{ target, address, status, subject, text, viewLabel }`, its `viewLabel` final text, and carries no action, because `onAction` is a function; its muted copy is the surface's own `fabricate-validation-muted`, and a published mount, which has no localizer, draws Fabricate's English wherever the companion passes none of its words.

A row MAY carry one action of its own, `{ labelKey, descriptionKey?, onAction }`, for an issue whose fix is a single staged edit.
It is drawn by the same button IN PLACE OF View, so each row still offers one verb; its accessible name composes as View's does, from the verb and the row's title, `descriptionKey` becomes its accessible description, and activating it runs the action instead of the focus move.
The button carries `data-validation-row-action`.
A `Notice` that carries the same action takes the same accessible description, so the section notice and the Validation row describe one action one way.

The arrangement has ONE implementation, `src/ui/svelte/components/EditorValidationSurface.svelte`, and an editor that draws it MUST render through that component rather than restate its markup.
That is what makes the sentence above enforceable rather than aspirational: while a second copy of the markup exists, "the same arrangement" is a convention each copy is free to drift from, and the two class families the sheet paints it with have more than one writer.
A site whose DOM hooks, root classes, status words or reported counts differ passes them as props, and a site needing something the surface does not draw extends the surface rather than forking it.
The shared count, status and verdict vocabulary lives once, under `FABRICATE.Admin.Manager.Validation.*`, and a surface localizes only the words that are genuinely its own.
That shared wording is the ENABLE-GATED one — `Blocks enable`, `Cannot be enabled`, `Saves and enables` — because most of these records are things a GM enables.
A surface whose record has no enable gate localizes the words that gate colours, and only those: a recipe item is used rather than enabled, so it says `Block` and `Cannot be used` and takes every other word from the shared home.
A gathering task is gated by Save rather than by its enabled switch, so it says `Blocks save`, `Cannot be saved` and `Saves with warnings`.
The counts are a closed, ordered vocabulary the surface owns — pass, then warning, then blocking — and a site reports the subset it can answer rather than choosing an order or inventing a fourth.
The count rail, the verdict and the rendered rows are one reading of one state.
The surface is HANDED its counts, so the rule belongs to the site: the site derives the counts from the rows it renders, rather than reading the evaluation a second time, so a rail cannot report a state its own list contradicts.
"The subset it can answer" bars inventing a FIGURE as surely as it bars inventing a word: a count a surface's own report cannot derive is omitted, never shown as a zero or against a denominator the report does not hold.
The system overview route is an in-scope host and the worked case: it derives its passing, warning and blocking counts from the rows it draws, passing groups included, so a tile never reads the evaluation a second time.
A severity outside the closed vocabulary, such as `info`, is drawn in its group as a warning row but is not counted, so the tiles agree with the tab and nav badges, which count only `warning`.

The three world scoped entry pages render the shared surface but their producers name no route, so they offer no focus action yet.
That is outstanding debt against this requirement rather than an exemption.
The system overview route is in this requirement's scope: it collects every issue across a whole crafting system and groups them by the kind of record that owns each one, in a route rather than an editor's tab, through the one surface.
A site's `data-*-validation-summary` hook value is deliberately the CALLER's own word while the emitted CLASS is the surface's resolved one, so the divergence is not re-proposed as a defect.
The environment editor's validation tab is not a different surface, because this requirement admits no second renderer.

#### Scenario: A GM opens validation on a different editor

- **WHEN** a GM opens the validation surface of an editor they have not used before
- **THEN** the verdict, counts and grouped issues appear in the same arrangement as every other editor

#### Scenario: An editor's validation tab needs a hook or a label the surface does not emit

- **WHEN** an editor's validation tab needs its own DOM hooks, root classes, status words or a count it does not report
- **THEN** it renders the shared surface and passes them as props
- **AND** it does not restate the surface's markup in its own template

#### Scenario: A GM activates an issue's action

- **WHEN** a GM activates the action on a validation issue
- **THEN** the editor shows the part of the record the issue belongs to
- **AND** focus lands on the offending control
- **AND** the control is visibly marked whether the GM used a pointer or the keyboard
- **AND** where they landed is announced after focus has moved

#### Scenario: An issue's row carries its own action

- **WHEN** a validation row carries an action, such as converting a summing formula that counts successes
- **THEN** the row draws that action in place of View, named with the row's title
- **AND** activating it runs the action rather than moving focus to a control

#### Scenario: An issue names a control that cannot hold focus

- **WHEN** the named control is neither natively focusable nor made focusable
- **THEN** the editor still shows the part of the record the issue belongs to
- **AND** it does not report a focus move it did not make

#### Scenario: A GM opens the environment editor's validation tab

- **WHEN** a GM opens it
- **THEN** they see the same verdict, counts and grouped issues as every other editor

### Requirement: A player chooses the item, not just the requirement

A requirement renders as a slot, and a slot is `fixed`, a `choice` or an essence slot.
Its state is `met`, `partial` or `short`.
At most one slot's chooser is open at a time.
An `award` slot is a reward pick bounded by a ceiling; it has no met, partial or short state, and tiles past the ceiling are `disabled`.

Where a requirement names a CLASS rather than a record — a tag requirement — the player still chooses which held item satisfies it, so every held item carrying the tag renders as a candidate.
A candidate whose count falls short renders dimmed rather than hidden, because knowing what almost works is what tells a player what to go and find.
A short alternative is dimmed, still offered, and stated in words as well as in danger ink.
Inside a Choose one band the player chooses the option and the solver picks each part's held stack.
A tag requirement outside a band keeps every held candidate.

An essence requirement has no single source: several components each contribute, so the surface states the TOTAL against the requirement and shows which items make it up and by how much.
An overshoot is stated rather than hidden, because spending more of an essence than the requirement asks is a real cost the player is choosing.
It is stated in words beneath the source list, never in a requirement's ratio and never clamped away.
A bar's fill may clamp at full, because a fill has no state above full; the stated count may not.

A held-versus-needed count renders on a SOLID ground rather than a soft wash: it is read at a glance against artwork of unknown colour, and a translucent fill cannot be relied on to stay legible over it.
The shared chip states that ground as its `solid` emphasis, which a held-versus-needed chip takes: an opaque theme token under every tone, with a coloured tone filled in its own colour and inked to read on that fill.

#### Scenario: Several held items carry the required tag

- **WHEN** a player resolves a tag requirement and holds four items carrying it
- **THEN** all four render as candidates
- **AND** the ones that cannot meet the count are dimmed rather than omitted

#### Scenario: A threshold is exceeded

- **WHEN** an essence's delivered total exceeds what its requirement asks
- **THEN** a sentence beneath the source list names the essence and the surplus
- **AND** the ratio beside the requirement states neither

#### Scenario: A player reaches the reward ceiling

- **WHEN** a player has picked N of an up-to-N award
- **THEN** the unpicked tiles are disabled
- **AND** a visible sentence states why

### Requirement: A choice group of component, currency or All-of options renders as a Choose one band

A choice group of two or more component, currency or All-of options MUST render as a Choose one band of fixed-height option frames.
A frame is the UI word for an alternative.
An All-of Alternative MUST be one frame with one tile per part.
Each tile MUST show the stock spare after every claim above the band over the stock needed.
A claim above the band is one made by a group outside every band, by a band authored earlier, or by an earlier part of the same frame.
Every frame's state, and each part's, MUST agree with the solver: the chosen frame's from the selection, and every other frame's from the selection resolved with that option chosen.
A frame the solver refuses without a part short by count MUST say so in general words, never as a need of zero.
The band is one single-select `radiogroup` of `radio` frames, named by its group's authored name or by "Choose one" alone when it has none, never by one of its options, with one tab stop on the chosen frame, whose arrow, Home and End keys move focus only and whose Enter or Space chooses the focused frame.
Every chosen frame MUST carry the `--fab-surface-active` fill and an accent edge drawn inside its box: a `--fab-accent` border plus a 1px inset `--fab-accent` shadow, or, when the frame is short, its `--fab-danger-border` border with the same 1px inset accent shadow.
It draws no outline of its own, locked or live.
Keyboard focus is the module focus ring alone, a 2px `--fab-accent` outline at offset 2, so focus and choice are told apart by an attached edge against a detached ring without the fill, and a focused chosen frame shows both.
The band's hint and every frame's foot line and detail ink the first of `--fab-text-muted` and `--fab-text-secondary` that clears 4.5:1 on its ground (the band's for the hint, the frame's fill for a foot) in every palette; a chosen foot keeps `--fab-accent-text` and a short foot keeps `--fab-danger-text`.
A short frame stays pressable, and its foot states in words what it needs.
While a command is pending the band stays a `radiogroup`, marked `aria-busy`, and ignores presses.
A locked band is a named group of inert frames, the chosen one drawn and the others dimmed to 'Not used'; a locked chosen short frame states its shortage in words beneath 'Chosen'.
`ChoiceBand` is the shared primitive that draws it, so the crafting rail and the journal stage use one band.

#### Scenario: The band opens on the solver's default frame

- **WHEN** a player opens a recipe whose choice group renders as a band
- **THEN** the frame the solver picked by default is the chosen frame
- **AND** choosing between frames moves nothing in the band or the rail

#### Scenario: A short frame is chosen

- **WHEN** a player presses a frame one of whose parts is short
- **THEN** that frame becomes the chosen frame
- **AND** the craft refuses with a reason naming its first short part with that part's have and need

#### Scenario: A currency frame the purse cannot pay beside the currency above it

- **WHEN** a recipe's fixed requirements already claim currency and a band frame costs more than the purse has left
- **THEN** that frame's currency tile reads its spare over its need, its foot reads the currency still needed in its unit, and its detail reads the currency used above

#### Scenario: Focus and choice are told apart without the fill

- **WHEN** a player moves keyboard focus onto an unchosen frame
- **THEN** that frame shows the detached focus ring and no inner accent edge
- **AND** the chosen frame keeps its inner accent edge and shows no detached ring

### Requirement: A multi-step flow inside the manager uses the shared modal

A flow that must finish before anything else continues, and that carries its own state across more than one step, renders in the manager’s shared modal chrome rather than in a bespoke overlay.
The import flow — mapping folders, then reading the reference report — is the shipped case.

This is distinct from a one-shot confirmation, which stays `confirmDialog`, and from a Foundry-owned dialog, whose body is a cleaned HTML string rather than a mounted component.

The modal portals into the application root, or into the host the overlay chain picks for a published mount, so it stacks above the window rather than beneath it, and its close control is named by `closeLabel`, which every Fabricate caller passes and the published entry requires, because it renders as an icon alone.
It dismisses on an outside click, of the primary button, pressed down and released outside it, and on Escape; a press with another button or one dragged across its edge dismisses nothing.
An Escape inside the dialog stops there in every mode, so Foundry's dismiss keybinding never hears it.
An Escape outside it, which dismisses it only with `closeOnOutsideClick`, goes on to Foundry.
An expanded control inside it, judged as the key goes down, keeps its own Escape.
An Escape on a closed `Select` or `IconPicker` trigger inside it dismisses it, as on any other control, in a companion's published dialog too, because the trigger lets through an Escape that no open panel used.
A panel a control in the dialog opens counts as inside it wherever it is portaled, as a `Select`'s list and a `SetPicker`'s query field do, so a press or an Escape there does not dismiss the modal.
The dialog element is a focus target, `tabindex="-1"` carrying `data-keyboard-focus="true"`, so a pointer press on its surface outside every control focuses the dialog, Foundry's keybindings stay held off, and Tab or Shift+Tab from it moves to its first or its last control, the close control being the first; it keeps its elevation and draws no focus ring.
The dialog carries `aria-modal="true"` only with `trapFocus`, which keeps Tab inside it and owns every key while it is open; without it Tab can move focus out of the dialog, though Tab from a picker's panel opened inside it moves on from the picker's trigger, and the window behind still takes keyboard input, so it is a `role="dialog"` named by its title and is not announced as modal.
The import report, the import folder mapping and the add-from-catalogue picker take `trapFocus`, so each is `aria-modal`.
Focus enters on the report's close control, the mapping's match-by-name checkbox and the picker's search field, Tab stays inside, and Escape closes it.
On close focus returns to the control that opened it, or to the manager window when there is none.
The return lands a frame after the close and is skipped when focus is by then on an element other than the page, so a trapped dialog opened in that frame keeps the focus it took.
The picker's apply action is busy rather than disabled while its run is in flight, so a refused run leaves focus on it inside the dialog.
A step that would lose work confirms first.
`Modal` is published through `game.fabricate.api.ui` with only `open`, `title`, `subtitle`, `icon`, `size`, `closeLabel`, `closeOnOutsideClick`, `trapFocus`, `initialFocus`, `footerLayout`, `scrim`, `onClose`, `body` and `footer`, as its group in `ui-extension-points` states.
A Fabricate caller may pass `footerStatus`, a leading line of text that fills the footer rail before its actions, inked muted, or danger when `footerStatusTone` is `danger`.
It is not published, so the published prop list is unchanged.
The library's Modal specimen shows it.
`icon` draws an optional decorative glyph in the header band before the title, inked `--fab-accent-text`, which clears 4.5:1 on the `--fab-bg-2` header band in every palette, and absent it draws no element.
`size` names the dialog's width as `sm` 500px, `md` 560px, the default, or `lg` 620px, set through a class and clamped to 48px short of the width of the box it is centred in, the padding box of the nearest ancestor that is the containing block of fixed content, a host region or a window Foundry scales with a `transform` among them, and otherwise the browser window's viewport; the roll prompt's own 500px, the import report's 620px and the catalogue picker's 580px stay their callers' `width`.
The dialog draws no scrim unless `scrim` is `dim`.
The Modal's height is capped at min(640px, 100% − 64px) of its containing window, as its width is.
The dialog clips what overflows it and never scrolls, so its header band and footer rail stay in place while focus moves; a body taller than the dialog owns its own scroll region, which is the only box in the dialog that scrolls.
It is centred in the nearest element above it that makes itself the containing block of fixed content, and in the viewport otherwise, as the `Modal` group in `ui-extension-points` states for a companion's region.
`scrim` `dim` draws a `position: fixed` scrim with `inset: 0` in `--fab-overlay-dark-78`, the dialog's previous sibling in its host at the dialog's `z-index` of 100, so it covers exactly the box the dialog is centred in and paints under the dialog by document order; any other value, the default `none` among them, draws no element, and no in-app caller passes the key.
It has no fade and no transition, takes the pointer, prevents a press's default so focus stays where it was, cancels a wheel or a touch drag through non-passive listeners so a scrolling host does not scroll under it, is `aria-hidden="true"` and carries no `tabindex`, and leaves `aria-modal` to `trapFocus`.
A press on the scrim of a dimmed `Modal` opened inside another dialog counts as inside that other dialog, as a press on any panel opened from it does.
Over the seven palettes and the four page grounds `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, the dialog's 1px `--fab-border-strong` edge over its own `--fab-bg-1` measures 1.66:1 (`foundry-native` over `--fab-bg-2`) to 2.51:1 (`hearth-herb` over `--fab-bg-0`) against the dimmed window, never below the same edge against the undimmed window, and under 3:1 in every cell, so the dialog's own controls, not its boundary, carry its identification, while the `--fab-bg-1` surface measures 1.01:1 to 1.15:1 against it.
In six palettes, all but `mythwright`, `--fab-overlay-dark-78` is `--fab-bg-0` at 78%, so it leaves a `--fab-bg-0` ground unchanged and moves any other ground by at most 1.32:1; the dim sets the dialog apart by fading what is drawn on the window, `--fab-text` falling from 10.15–17.72:1 to 1.68–1.91:1 against its ground, not by separating grounds, and over a `--fab-bg-2` window it brings the ground nearer the dialog's own surface.
It fades a focus ring behind it as much: the `--fab-accent` ring measures 1.35:1 to 1.69:1 against the dimmed grounds, under the 3:1 a focus indicator needs, which is why the contract asks a companion to pass `trapFocus` with `dim`.
Under forced colours the scrim is drawn in the system `Canvas` colour at the same opacity and the dialog's edge in `CanvasText`, above it.
`initialFocus` names where a trapped dialog's focus enters by the `data-initial-focus` value of an element in the dialog, compared as text, and a Fabricate caller that needs a selector passes `initialFocusSelector`, which is never published.
`footerLayout` `equal` lays the footer out as a grid of equal columns, so a footer child under a `display: contents` wrapper, as a published slot's, takes its share.
`Modal`'s subtitle inks `--fab-text-muted` and clears 4.5:1 on the `--fab-bg-2` header band in every palette, because it is small text and `--fab-text-subtle` falls under that floor in six of seven palettes.
`Modal`'s subtitle carries no `manager-muted` class, so no `.fabricate-manager` view rule restyles it and it is drawn alike in the Manager and the player window.

The interactive roll prompt also renders in this chrome, and it is a decision rather than a flow: one header, a scrolling body and a footer rail of equal actions, drawn as the library's banded Modal.
The shared `Modal` draws ONE frame, the library's banded Modal specimen, with no unbanded option: the import report, the import folder mapping and the add-from-catalogue picker draw it too, so every Fabricate dialog shares one header, body and footer treatment.
It mounts over the Fabricate window the player started the roll from — the one the starting control recorded, whether it was clicked or activated from the keyboard, with focus and then, when focus is nowhere, the pointer as fallbacks — and otherwise over a themed standalone layer on the page, which stays frontmost; it answers as a dismissal when the window hosting it closes.
Its behavioural differences from the flow are additive `Modal` props whose defaults leave every other caller unchanged: a stray outside click never dismisses it, focus enters it, Tab stays inside it, wrapping from its last control to its first, a Tab that a picker's panel opened inside it moves on from a trigger that is the dialog's last control included, save that a Tab from a search-free picker's trigger enters its panel's footer first, a Tab with focus fallen to the page, as when the focused control is removed, enters it, it owns every key while open, and focus returns to the opener, or to the window hosting it while the opener is still disabled.

#### Scenario: An import needs two steps

- **WHEN** a flow spans more than one step and must complete before the manager continues
- **THEN** it renders in the shared modal chrome
- **AND** its close control carries an accessible name

#### Scenario: Escape inside an import modal

- **WHEN** the import folder mapping is open and the user presses Escape on its match-by-name checkbox
- **THEN** the modal is dismissed once and Foundry's dismiss keybinding closes no window
- **AND** Escape on an open category list closes that list and leaves the modal open
- **AND** Escape on a closed category select's trigger dismisses the modal once

#### Scenario: An import or catalogue dialog opens

- **WHEN** the GM opens the import report, the import folder mapping or the add-from-catalogue picker
- **THEN** focus is inside the dialog, and Tab from its last control wraps to its close control
- **AND** Escape closes it once and focus returns to the opener, or to the manager window when there is none

#### Scenario: A trapped dialog opens as another closes

- **WHEN** a trapped dialog closes and another trapped dialog opens before the next frame
- **THEN** focus stays in the dialog that opened
- **AND** the closed dialog's opener is not focused
- **AND** focus the app moved to a control in that frame is not taken back

#### Scenario: A picker dialog takes a header glyph and a width rung

- **WHEN** a caller draws `Modal` with `icon` `fas fa-plus` and `size` `sm`
- **THEN** the header band draws a hidden glyph before the title in `--fab-accent-text`, and the dialog is 500px wide
- **AND** a caller that passes neither draws the 560px dialog with no glyph, as before

#### Scenario: A press on the dialog's surface

- **WHEN** the import report is open and the user presses its header band outside the close control
- **THEN** focus is on the dialog and no keyboard ring and no elevation change is drawn
- **AND** a following Escape dismisses the modal once and Foundry's dismiss keybinding closes no window
- **AND** the import report's dialog carries `aria-modal="true"`, as the roll prompt's does, because both take `trapFocus`

#### Scenario: A roll prompt opens outside every Fabricate window

- **WHEN** a companion or macro opens the roll prompt while focus is outside every Fabricate window
- **THEN** the prompt renders in the shared modal chrome on a themed standalone layer
- **AND** closing it removes the layer and returns focus to where it was

#### Scenario: The window hosting a roll prompt closes

- **WHEN** the Fabricate window a roll prompt opened over closes while the prompt is open
- **THEN** the prompt answers as a dismissal and unmounts

### Requirement: One blocking notice, and non-blocking notices stack

A page MUST show at most one BLOCKING notice at a time, and a second blocking notice replaces the first.
Non-blocking notices MUST stack in a region beneath it, because a save can produce independent simultaneous outcomes — an unsaved-changes warning and a validation failure are both true at once, and a rule that forbids stacking cannot render them.
A notice that appears without a focus change MUST be announced through a live region.
The notice is the unit that carries that distinction: a blocking notice takes the page position, a non-blocking one takes the stacking region, and either announces itself through the live region when it appears without a focus change.

Grouped, navigable validation output is NOT a notice: it is the validation surface, which carries passing, warning and blocking counts simultaneously and drives the count on its own tab.

UNTIL THE SHARED REGION SHIPS, A NOTICE RENDERS STANDALONE AT ITS OWN SITE, and stating that interim is what keeps this requirement honest about the tree it governs.
A standalone notice satisfies the ANNOUNCEMENT clause through its OWN role — `role="alert"` when blocking, `role="status"` with `aria-live="polite"` otherwise — because a live-region role is recognised on insertion and a notice inserted together with its text has no later update to announce.
The published `Notice`'s `assertive` is the companion's blocking form: `role="alert"` at the `danger` tone alone, fixed at mount so no update swaps a live node's role, and the companion that mounts it owes the arbitration clause for its own page.
The published `Notice`'s `secondAction` is a decision's other way out: it MUST be drawn under the action's own rule, a non-blank label and a press to call, BEFORE the action, so the action keeps the trailing edge; with both drawn the action is the main act and MUST take the primary `Button`'s filled `--fab-success` face in `--fab-on-success` ink while the second stays plain, the two MUST wrap beneath the body as one group and between themselves in a notice too narrow for both, and a notice with one action MUST draw it plain, as before.
The published `Notice`'s `action` and `secondAction` MAY each carry an `ariaLabel`, which MUST contain the visible label as the label-in-name rule asks, and `disabled` with a `disabledReason`: an unavailable button MUST keep focus and its place in the tab order, state `aria-disabled`, describe its reason to assistive technology, show it on hover and on keyboard focus, call nothing on a press, and keep the same element across an update that changes the state.
An in-app `Notice`'s `action` MAY carry an `icon`, drawn as a hidden glyph before its label, so an action keeps the glyph its verb carries elsewhere on the screen; the published seam does not pass it.
It does NOT satisfy the ARBITRATION clause, so a screen rendering standalone notices MUST NOT put two blocking notices on the page at once, and the arbitration stays the region's to enforce when it lands.

A BANNER'S CURRENT ROLE DECIDES ITS PRIMITIVE, which is the routing rule a conversion needs and the one thing the pair of components did not state.
A banner already carrying `role="status"` routes to a NON-BLOCKING notice and never to a callout, because a callout emits `role="note"` or nothing and cannot express a live status region; a banner carrying `role="alert"` routes to a BLOCKING notice, which is the only form that keeps the role.
A ROLELESS strip is decided by its MEANING first and its role second, because rolelessness is the one reading that carries no information about which primitive the strip wants.
A roleless STANDING statement — true of the surface before and after the reader acts — routes to a callout, and gains `role="note"` only when it passes a title or actions, an addition the converting change records rather than absorbing.
A roleless strip reporting STATE — something that has just happened, such as a view that failed to load — routes to a NOTICE and GAINS the live-region role it lacked, because a strip that reports state and announces nothing is a defect the conversion repairs rather than a property it must preserve.
A row that would have to LOSE its role does not convert.

#### Scenario: Two independent problems are true at once

- **WHEN** a page has both a blocking validation failure and a non-blocking unsaved-changes state
- **THEN** the blocking notice owns the position beneath the page header
- **AND** the non-blocking notice renders in the stacking region rather than replacing it

### Requirement: Screens are composed from published recipes

Every product screen MUST be one of four archetypes — browse, editor, player, and validation — and its element order is fixed so that two screens of the same archetype are navigable in the same way.
A settings screen is an EDITOR without a breadcrumb or a back-and-save pair, because it edits a scope rather than a record; that is the one permitted departure from the editor order.

A BROWSE screen orders the app title bar, the navigation sidebar, a page header carrying at most one primary action, the filter bar, the list, and the pagination bar.
A blocking notice, when present, sits between the page header and the filter bar.
The selection bar is a BAND OF ITS OWN directly beneath the filter row, inside the filter bar's box, never a set of controls mixed into it.
The filter bar's composition MUST NOT change with selection state: a surface that adds selection controls to that row when rows are ticked, or narrows one of the row's own controls to make room for them, has made one bar mean two things and reads as a different screen in each.
Whether the band renders at rest is per surface, and a surface that renders it only while a selection is active MUST keep a per-row selection control as the way to open one, because otherwise the mode has no entry point.
The pagination bar sits OUTSIDE the scroll area so it never moves, and wherever it renders it never hides its disabled arrows.
The bar is TWO controls in one band, and each has its own second state: the page nav's exists only past one page, and the page-size control's exists only when the list holds more rows than the SMALLEST offered size.
Separately, the page-size control renders only when the sorted union of the offered sizes and the current size holds two or more values, an option-count gate on a different axis from the row count that decides whether the band renders at all.
A surface that says nothing renders the band whenever EITHER control has a reachable second state, which reduces to the smallest-offered-size threshold, because below it every offered size draws the same list and the nav can only ever say `Page 1 of 1`.
A surface MAY opt in to the STRICTER rule that the band renders only past one page, and MUST restore it the moment a second page exists.
That opt-in is bounded to the single-page case because that is the only state in which the bar can say nothing the rows do not — `Showing 1-6 of 6 - Page 1 of 1` under six rows is a control with no reachable second state.
Taking it also suppresses the page-size control, so a surface that takes it accepts that a pointer GM who has chosen a size covering the whole list cannot choose a smaller one again from that screen until they leave it.
A pager stays mounted while focus is inside it and hides on blur, so a keyboard GM, whose arrow keys on the page-size control each commit a size, is not unmounted under the keyboard by choosing one that covers the whole list.
A surface MAY instead opt OUT and render the band always, which is the choice for a surface whose footer is part of its frame rather than a control, and there the nav renders its disabled arrows rather than vanishing.
The two opt-ins are mutually exclusive by meaning and rendering-always wins if both are named.

An EDITOR screen orders the breadcrumb, the title block with its lede, the action pair with back before save, the tab bar, and then the body.
An inspector rail is OPTIONAL and several shipped editors have none; where one is present it is the third track, and where an editor repurposes that track for something else it says so.
Between the tab bar and the first card sit only the notices — the blocking notice in the page position, with non-blocking notices in the stacking region beneath it — and then, where the tab has one, its heading block: the tab's own heading and lede where it has them, distinct from the page's title block, and at most one callout, which documents the tab or identifies the record the tab edits.
An info strip precedes the cards it describes and is never nested inside them; before the first card, the only strip is that heading block's callout.
The inspector rail is READ-ONLY by convention: it shows consequences and links out, and never hosts editing controls.
`openspec/specs/ui-visual-style/spec.md` requires every GM studio's inspector to END in a stack of verbs rendered through the button primitive's roles, and the library's planned-migrations table reconciles the two: READ-ONLY means no editing INPUTS — nothing that edits the record in place — and a stack of verbs rendered through the shared button is permitted.
A query field that only narrows a rail's own list is not an editing input.
Read-only means no editing inputs, drop targets included.
A control that changes only a preview — the Checks Studio's Preview as and record selectors, and its progressive sandbox, whose persisted `preview.difficulties` no engine reads and export strips; the recipe item editor's Satisfied? switches — is permitted.
The Checks Studio's activation card is a declared exception, because its switch governs every section and its off state collapses the strip.
The environments screen's inspector rail is a declared repurposing of that third track: its gathering event leaf edits in place, in `environment/GatheringEventInspector.svelte` and the `environment/GatheringModifierEditor.svelte` it shares with a d100 drop rule's opened row.
This departure is a declared exception to the read-only convention rather than an open row in the library's planned-migrations table.
The system snapshot that the rail draws on Gathering Settings, `gathering-settings/GatheringSystemSnapshot.svelte`, is read-only and is not part of the exception.
The departure predates the extraction and is neither widened nor narrowed by it, and the read-only convention stands as the default for every other rail.
The exception is the two files named above and no other environment pane: the environment editor's record and summary panes are read-only, a composition row's overrides open in place in that row whatever its section, and the scene link is authored on the Overview tab's Linked scene card.
A d100 task's drop rule edits its chance modifiers in its own row, opened in place on the Drops tab beside the rail, which holds the player card and the try-out roll and draws no gathering task editing leaf.
The opened row draws its modifier groups as wells, because the row sits inside the Drop rules card and a card never contains a card, and its foot duplicates the rule.

A PLAYER screen orders the app rail, a browse column carrying search and filters, and a detail pane that leads with its identity header, then progress, then requirements.
The identity header carries at most one primary action: zero is correct, and two never is.
Its shipped composition is `apps/PlayerDetailHeader.svelte`, which renders the primary itself so that a caller cannot pass a second.
In a rail too narrow to hold the name and the primary side by side, the row wraps and the primary drops beneath the name; the name keeps a minimum width and is never broken to a letter a line.
A pane with no identity row of its own — the alchemy Workbench, the inventory bulk panel — still carries at most one primary, beside the flow it commits.
The player window carries NO premium signal in any state.
A player never authors a choice group, and MAY pick from a result-side choice group whose chooser is the player, at award time, through the requirement chooser's award face.
Where a player browse column closes with a pagination bar, the bar MUST be that column's footer: its outer box MUST meet the app rail, the window's bottom edge and the border of the pane beside it with no gutter, and the panes beside the browse column MUST be square pane sections divided from it by one rule, not floating cards (this governs the pane containers, not the rows or cards inside them).
In the stacked layout (below the 960px container breakpoint) the bar MUST span the window and the next pane's top rule MUST sit directly beneath it.
Where the browse column shows no bar, its own padding applies.
A compact pager (`density="compact"`) is not a player browse column's footer and is not governed by this rule, except that a compact pager closing a pane section draws its rule across that section's full width and carries the section's inline inset itself.
That closing form is the pager's `edge`, published so a companion's pager closes its own frame the same way; it takes effect only with `density="compact"` and the literal `true`.

#### Scenario: A new GM browse surface is built

- **WHEN** a new surface lists records a GM can filter and open
- **THEN** it follows the browse recipe's element order
- **AND** its row state renders as a status button rather than a toggle

#### Scenario: Two commit verbs

- **WHEN** a player pane can both start and continue a run
- **THEN** its identity header carries one primary
- **AND** the other verb renders as a ghost

#### Scenario: Primary unreachable

- **WHEN** a player pane's commit verb is unavailable
- **THEN** its identity header carries no primary, unless the screen's spec requires a disabled start action that names its blocker
- **AND** no second-choice verb takes its place

#### Scenario: A browse column closes with a pager

- **WHEN** a player browse column closes with a pagination bar
- **THEN** the bar meets the app rail, the window's bottom edge and the adjacent pane's border with no gutter
- **AND** the adjacent pane is a square pane section divided by one rule
- **AND** in the stacked layout the bar spans the window

#### Scenario: A compact pager closes a pane section

- **WHEN** a compact pager closes a pane section that is not a player browse column
- **THEN** its rule meets the section's edges
- **AND** the next section's top rule sits directly beneath it

### Requirement: The filter bar is a bordered box that every host insets

The filter bar is a bordered box — 1px `--fab-border`, radius 9, `--fab-bg-1`, `--fab-space-3` padding, `--fab-space-2` gap — that every host insets: the stylesheet by `--fab-space-3` where the host does not pad its content, and the host's own padding where it does; no route, caller or panel flattens it to a full-width band.
`<FilterBar>` is `shipped`, not `divergent`.
The stylesheet insets the box in the manager's main pane, a gathering panel and the scoped list column; the top inset applies only where the bar opens its host or follows the recipe notice slot.
A host that already pads its content, such as the Tools content column (its own `--fab-space-5`, 20px), the interactables column and the Vocabulary card, adds no inset of its own.
Its API is the slot API (`children`, `ariaLabel`, `class` and the rest spread); the library sketch's data props are declined.
The search field inside the bar is the 38px field and a select takes the `toolbar` rung at 34px unless the caller lifts it to the `form` rung (the Component Rules filters do).

#### Scenario: A browse bar sits in the manager's main pane

- **WHEN** a filter bar renders directly in the manager's main pane, a gathering panel or the scoped list column
- **THEN** it is a box bordered on all four sides at radius 9 on `--fab-bg-1`, inset `--fab-space-3` from the host's left and right edges, and from its top edge where the bar opens the host or follows the recipe notice slot (a drop zone, a column lead or a gap above the bar already spaces it, so its top margin is not doubled)

#### Scenario: A host that pads its content holds the bar

- **WHEN** a filter bar renders inside the Tools content column, the interactables column or the Vocabulary card
- **THEN** it is the same box, inset by the host's own padding (20px in the Tools content column), and no rule on the host restyles it

### Requirement: The application shell renders through the shell primitives

Every manager page header MUST render through `PageHeader` (`src/ui/svelte/components/PageHeader.svelte`): the Tool editor's, the Tool library's and the header every other manager route draws.
Each passes its trail as `breadcrumbs`, its title block as `title` and `subtitle` or as an `identity` snippet, and its action group as an `actions` snippet, and writes no breadcrumb markup of its own.
The manager's route trail is derived by `src/ui/svelte/apps/manager/headerBreadcrumbs.js`, one chain per route under the world root or the crafting-system root, and a crumb is a control only where pressing it leaves the screen.
The trail is a `nav` named "Breadcrumbs"; a crumb with `onSelect` is a button called with no argument and declared focused to Foundry, and the last crumb carries `aria-current="page"`.
Every caller MUST draw `PageHeader`'s specimen and MUST NOT restate its padding, trail, title, subtitle or action size; a caller rule MAY only place the header in its grid and keep its route's fill.
Its title MUST render at its `headingLevel`, an integer from 1 to 6, any other value drawing the default, which is level 1 on Fabricate's own screens and level 2 in a published mount; every level draws the same title.
It is published through `game.fabricate.api.ui` with its kicker, title, subtitle, heading level and actions only, so a companion's header draws no trail and no `identity` snippet.
The specimen draws a 1px bottom rule, 16 padding, the trail as its own first row at 12px/500 in `--fab-text-muted` with its leaf in `--fab-text-secondary`, a 22px title at line height `normal` (identity snippets included), a 12px/1.6 subtitle at most 74ch wide and 38px actions at the top of the title block.

The manager's title band MUST render through `AppTitleBar` (`src/ui/svelte/components/AppTitleBar.svelte`), above the page header and the rail on every manager route, the Tool routes included, and only `apps/manager/ManagerTitleBar.svelte` renders it.
`ManagerTitleBar` formats the summary the shell derives — the selected system's resolution mode, then its recipe count and name, as `{mode} · {count} recipes in {system}` with `recipe` at a count of one — and hands `AppTitleBar` that caption and whether a companion is installed; with no mode label, which is to say with no system selected, it hands no caption, so the band draws no status line.
`AppTitleBar` draws the band's own words, the `PREMIUM` mark, its read name and the status prefix, from the `FABRICATE.Admin.Manager.Titlebar` keys, and draws a caller's caption verbatim.
A caption wider than the band ellipsizes on one line and carries its full text as its `title`.
The status prefix ends in a separator, so a screen reader pauses between it and the caption instead of reading them as one run.
The band's content row is pinned to 16px under its padding and rule, so the band is the same height with and without the mark, the status line, or both.
The player window renders no `AppTitleBar`, because it carries no premium signal; its top bar is `ActorSelectTopBar`, a region beside its rail that MUST paint `--fab-bg-1`.
On the Journal tab the `.has-journal-clock` topbar that wraps it paints the same level, and the bar's own ground stays transparent there.
The bar draws Back beside the actor picker on every tab it appears on, as the shared `Button` named "Back to {screen}", or "Back" and disabled with no history.
Under 760px of shell width Back draws its arrow alone and keeps its full accessible name; its label ends in an ellipsis past about 18ch, and the button's tooltip carries the whole name.
Back returns to the previous tab and the scroll position of every scrolled element in its content panel, skips a tab that no longer exists, undoes no data change, and is not itself recorded.
The content panel is always recorded, even at the top, because every tab shares it.
Each scrolled element is addressed by its place in the panel and a signature; one that is missing or does not match yet is retried until a short deadline and never scrolled while it mismatches.
The retries stop at once when the player presses, types, wheels or touches anything in the shell, changes tab, presses Back again, or the window closes.
After Back, focus stays on a Back button that is still enabled; focus on a control that the return removed or disabled moves to the shell, so the next Alt+Left is still heard.
One visually hidden `role="status"` region in the shell announces "Showing {screen}" for each Back.
The history is per window, bounded, and starts empty each time the window opens; it lives in `navigationHistory.svelte.js`.
Alt+Left and mouse button 3 do the same, bound once on the application element in the bubble phase by `FabricateAppRoot`, never from `_onRender`, and removed on teardown.
Both are prevented, and Alt+Left is also stopped, with no history included, because a browser Back raises a native confirm in Foundry's game view.
Mouse button 3 goes back on `pointerup`, unless a modal is open, because Foundry cancels its `pointerdown` and no `mousedown` or `mouseup` then follows.
That `pointerup` is always prevented, which keeps the browser on the page, and still reaches Foundry, while the button's mouse events are consumed inside the app.
While a modal is open Alt+Left is consumed and goes nowhere, and while a text control has focus Alt+Left is left alone.
The shell root carries `tabindex="-1"`, so a press on empty space focuses it natively with no focus ring, and it does not declare `data-keyboard-focus`, which would silence Escape, Space and the movement keys.

The manager sidebar, its Downtime group included, and the player window's rail MUST render through `NavSidebar` (`src/ui/svelte/components/NavSidebar.svelte`): the manager rail as its `labelled` variant, whose rows come from `managerNavItems.js`, and the player rail as its `icon` variant.
Neither writes nav row, group or tab markup of its own, and the sidebar root carries `fabricate-nav`.
`NavSidebar`'s `labelled` variant MUST draw an expanded group on the expanded rail as one box (radius 9, soft ground, inset hairline, `--fab-space-2xs` padding) with the parent row unshifted, borderless and unplated unless the rail marks it active, and its children one `--fab-space-3` step in; the collapsed rail draws no box.
Its rows MUST stay 34px at radius 9 with a 12.5px label over a 24px icon column, and 47×34 at radius 9 on the collapsed rail (its 56px column less 8px of padding and the rail's 1px divider), and the library's `labelled` units are drawn to them.
Its `icon` variant MUST keep 8/0/6 item padding and the `--fab-success` pip, and MUST paint `--fab-bg-1` as the rail's ground.
On the six palettes where `--fab-surface` equals `--fab-bg-1` the rail sits flush with the content ground, divided by its `--fab-border` rule.

#### Scenario: A manager route draws its header

- **WHEN** a manager route, the Tool editor and the Tool library included, renders its header
- **THEN** it passes `breadcrumbs`, its title block and its actions, when it has any, to `PageHeader`
- **AND** it writes no breadcrumb markup
- **AND** the header root carries `fabricate-page-header`

#### Scenario: A published page header heads a companion's detail

- **WHEN** a companion mounts `PageHeader` with a `title` and no `headingLevel`
- **THEN** its title renders as an `<h2>`, in the type a manager route's `<h1>` title draws
- **AND** a `breadcrumbs` or `identity` prop is refused

#### Scenario: A player tab paints its rail and actor bar

- **WHEN** a player tab renders
- **THEN** its rail and actor bar paint `--fab-bg-1`
- **AND** the manager `labelled` rail is unchanged, its soft ground staying true

#### Scenario: A player goes back

- **WHEN** a player changes tab and then, with no modal open, presses Back, mouse button 3, or Alt+Left outside a text control
- **THEN** the previous tab returns with the scroll position of each scrolled element and nothing is undone
- **AND** the return adds nothing to the history
- **AND** a consumed key never reaches the window, and the browser never leaves the page

#### Scenario: A manager route draws the page header's specimen

- **WHEN** a manager route renders `PageHeader`
- **THEN** no caller rule sets its padding, trail, title, subtitle or action size
- **AND** any surviving caller rule only places it or fills it

#### Scenario: A GM expands a nav group

- **WHEN** a `labelled` parent's chevron expands its group
- **THEN** the parent and its rows draw inside one radius-9 box
- **AND** the parent's icon, label and chevron do not move
- **AND** on the collapsed rail the group draws no box and the parent's icon does not move

#### Scenario: A manager route draws its title band

- **WHEN** any manager route renders
- **THEN** its title band is `AppTitleBar`, rendered by `ManagerTitleBar` alone
- **AND** the band carries the PREMIUM mark while a companion is installed, and the selected system's resolution summary while a system is selected

#### Scenario: No system is selected

- **WHEN** the shell hands `ManagerTitleBar` no mode label, because no system is selected, whatever the recipe count
- **THEN** the band draws no status line

### Requirement: A window is registered in the View Lab before a change re-skins it

Screenshot evidence for a change to a window OUTSIDE the case registry is not merely absent; it is FALSELY POSITIVE, and that is why registration is a requirement rather than a courtesy.
`mapChangedFilesToCases` returns its fallback case id when nothing matched, the evidence matcher computes its expectation from the same selector, finds that id in it, and reports SATISFIED — so a conversion touching four windows can go green on a frame of a window it does not touch, automatically, with no human involved.
The smoke path fails differently and no better: its theme-or-global-ui fallback arms only when NOTHING matched, so a diff in which some windows have recipes and others do not leaves the others with zero frames while the gate reports a match.
There is a SECOND MECHANISM, and it is the one that arms for a file the registry already claims, because the fallback case id cannot: a case that NAMES the changed file reports SATISFIED whatever its frame contains, because the matcher computes its expectation from the same selection the pattern produced — so a change to a control STATE that no claiming case's steps reach is a false positive at smaller scale, with a fuller-looking evidence set than an unregistered window produces.

A change that re-skins an unregistered window therefore REGISTERS it as a phase of that same change, BEFORE the phases that alter what it looks like.
Registration is four artifacts: a chrome entry restating the window's real `DEFAULT_OPTIONS`, a mount path, the fixture state its screens read, and cases whose `reaches` and `smokeLabels` are ANSWERED per case rather than blanket-declared.
`screenshots-exempt` is not the answer here and is refused by name: an exemption on a change that deletes whole skin families is an exemption on exactly the case the gate exists for.

That obligation runs from a WINDOW down to a CONTROL STATE, because the second mechanism above arms at that scale.
A state no published frame renders is registered as a phase BEFORE the phases that alter it where the case can be written against the tree as it stands, and in the SAME COMMIT that creates it where the state does not yet exist.
A change states which of the two applies per site, because the two land at different points in its own phase order.

The requirement carries ONE exception, stated rather than left implicit.
A deletion whose no-op is proved by an ELEMENT-AND-RANK argument — the deleted rule and the surviving rule select the same elements at the same or lower rank, so no pixel can differ — needs no frame, and a change taking the exception invokes it BY NAME for the window concerned and publishes that argument.
The exception covers deletions proved redundant, never re-skins, and never a VARIANT mistaken for a copy; any deletion that cannot carry the argument registers its window like the rest.
It is PRESERVED by the extension above and now reads on control states on the same terms: a deletion inside a state no frame opens needs no frame where the element-and-rank argument holds for it.

#### Scenario: A change re-skins a window outside the View Lab's case registry

- **WHEN** a change alters the visual presentation of a window with no chrome entry or case
- **THEN** the change registers that window — chrome entry, mount path, fixture state, and cases with `reaches` and `smokeLabels` answered — as a phase before the phases that alter its appearance
- **AND** `screenshots-exempt` is refused for that change

#### Scenario: A change deletes a rule proved redundant in an unregistered window

- **WHEN** a deleted rule and a surviving rule select the same elements at the same or lower rank
- **THEN** the change may invoke the exception by naming the window and publishing the element-and-rank argument
- **AND** a rule declaring a DIFFERENT treatment is a variant rather than a copy and is not covered

#### Scenario: A change alters a panel no frame opens

- **WHEN** a change alters a control state that no published frame renders, including a state inside a file that claiming cases already name
- **THEN** a case that opens it is registered before the phase that alters it, or, where the state does not yet exist, in the same commit
- **AND** the change states which of the two applies per site

### Requirement: A view's loading, error and empty states are one composition, and a loading view says so

A screen-level view MUST render its not-yet-ready states through one shared composition rather than a per-view copy, and MUST set `aria-busy` on the view root while loading together with a VISIBLE label, because a spinner with no accessible name and no busy state is invisible to a screen reader and indistinguishable from an empty screen to everyone else.
The branch SET is the view's own — a view with no actor has a no-actor branch and a view that cannot have one does not — so the composition takes the set as data; a composition that hard-codes a branch count forces every view onto the widest one's vocabulary.
The composition MUST forward each branch's existing test and screenshot hook by NAME and VALUE verbatim, because the name differs per view and at least one view spells a no-actor branch `empty`; normalising either is a silent break of readers that HANG rather than fail.
It MUST declare its own fill in its own scoped block rather than through a global-sheet context class, so that adopting it does not put the module stylesheet on the change's path.

THE ERROR BRANCH IS NOT DRAWN AS THE EMPTY ONE, and the composition owns the difference rather than leaving it to each view.
A failed load is STATE, so the error branch MUST render a danger-toned notice carrying a live-region role, while the empty and no-actor branches render the no-state panel; a view whose failure reads quieter than its "select a character" prompt has told the reader the wrong thing about which of the two they can act on.

The composition's FILL is banked with it and is not universal, because the composition is a view ROOT's chrome.
A caller that is a PANE inside a tinted or bordered container MUST keep its own wrapper and nest the no-state panel directly rather than adopt the composition, since the composition carries the opaque view-root background and a pane that adopts it fills its container edge to edge in a colour that container did not choose.
Widening the composition with a background prop for one such caller is not the answer; the caller-owned wrapper already is.

#### Scenario: A view fails to load

- **WHEN** a view root is in its error state
- **THEN** the failure renders as a danger-toned notice with a live-region role
- **AND** it is not drawn with the same treatment as the view's empty or no-actor state

#### Scenario: Views draw the same chrome

- **WHEN** two or more views render the same loading, error or empty chrome up to a class-name prefix
- **THEN** that chrome is one composition with the branch set as a prop
- **AND** each view names only the branches it can reach
- **AND** each branch's hook name and value are unchanged

#### Scenario: A view is loading

- **WHEN** a view root is in its loading state
- **THEN** it carries `aria-busy`
- **AND** a visible label states what is loading

### Requirement: A browse list that loads separately from its view draws its loading and error through ListState

A browse list whose rows load separately from the view around it MUST render its loading and error states through `ListState` (`src/ui/svelte/components/ListState.svelte`), which replaces the list's body and leaves its header in place.
While `loading` is true, `ListState` MUST set `aria-busy` on the region it renders, MUST state what is loading in a visible line carrying `role="status"`, and MUST draw static skeleton rows at the ListRow geometry of the list's `density`, hidden from the accessibility tree; nothing in it MUST animate or take focus.
When `error` is set, `ListState` MUST render a danger-toned, non-blocking notice in the body.
A caller that can retry the load MAY pass `retryLabel` with `onRetry`, and the notice then draws one action carrying that label, which calls `onRetry` with no argument on each press; with either missing the notice draws no action.
Loading masks error, and when neither holds the list's own body renders with no element of `ListState`'s around it.
A list that declares `loading` MUST NOT draw its empty or no-match panel while it is true, and a list that declares `error` MUST NOT draw them for a failed load (for example a refused world-setting read).
A list declares only the states it can reach: one with no reachable failure, or whose failure a sibling pane reports, passes no `error`, and then draws no body in that state rather than an empty or no-match claim.
A list that loads together with its view takes the view's composition instead, and a pane that is not a list keeps its own no-state panel.
The manager's crafting system library, gathering environment browser and Knowledge roster are its first callers.
The gathering environment browser reads a synchronous setting, so it declares only `error`, and its detail names a next step beneath the raw error.

#### Scenario: A browse list is loading

- **WHEN** a list's `loading` is true
- **THEN** its header stays, and its body is a visible status line over static skeleton rows inside an `aria-busy` region
- **AND** no row, empty panel or no-match panel renders

#### Scenario: A browse list fails to load

- **WHEN** the list's load fails
- **THEN** its body is a danger-toned notice with a live-region role, and its header stays

#### Scenario: A failed browse list offers a retry

- **WHEN** the list's load fails and its caller passes `retryLabel` with `onRetry`
- **THEN** the danger notice draws one action named by `retryLabel`, and each press calls `onRetry` with no argument

#### Scenario: A list loads together with its view

- **WHEN** a player app view and its lists load together
- **THEN** the view's composition draws the loading and error, and none of those lists renders through `ListState`

### Requirement: A control caption is one muted line the control describes itself by

A one-line sentence documenting the control directly above it, what a player sees or why a press is refused, MUST be drawn by `<Caption>` (`src/ui/svelte/components/Caption.svelte`) wherever it is published to a companion, and MUST NOT be routed through `<Callout>`, whose standing statement is about the world.
`Caption` MUST draw one `<p>` with no margin in the library's `.k-hint` geometry, 10.5px at weight 400 on a 1.5 line, in `--fab-text-muted`, because the hint specimen's `--fab-text-subtle` falls under 4.5:1 for small text in six of the seven palettes.
It MUST draw its `text` as text and never as markup, MUST write its `id` only when it is a non-blank string, so the control can name it in `aria-describedby`, and MUST take two tones alone, `danger`, which inks a message about its own control in `--fab-danger-text`, and `warning`, which inks a consequence of its control that the user may still accept in `--fab-warning-text`, never the plain `--fab-danger` or `--fab-warning`, each clearing 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette (`caption-tone-contrast.test.js`); a caption that warns of the world is a `Callout` or a `Notice`.
`Caption` MAY take an `icon`, drawn before the text in its own ink and type size, hidden from assistive technology and adding no name, with the text in its own element so a wrapped line aligns under the text, and a caption without it MUST draw as before.
The shape was named when a second independent caller drew it: the premium companion's Rewards tab, through `game.fabricate.api.ui`; Fabricate's own captions MAY stay bare lines in the same face until they adopt it.

#### Scenario: A companion captions a control

- **WHEN** a companion mounts `Caption` with `text` and an `id`, and points its control's `aria-describedby` at that id
- **THEN** one `<p>` carrying the id draws the text at 10.5px in `--fab-text-muted` with no margin, and the control's accessible description is the text

### Requirement: A well is the one container level below a card

A nested container inside a card MUST be drawn by `<Well>` (`src/ui/svelte/components/Well.svelte`), the level below `<Card>` that the library specifies, and never hand-rolled at a call site.
Its geometry is fixed — a 1px `--fab-border` frame, radius 9 and `--fab-space-3` padding on `--fab-bg-1` — and it takes no radius or fill prop and no published padding prop (the unpublished `flush` drops the padding for a list that runs its own rules edge to edge), because a well a caller could re-shape would be the drift the pair exists to end.
On a modal body (the shared `Modal`), which is itself `--fab-bg-1`, the well takes the next background level, `--fab-bg-2`, by a rule `Well.svelte` scopes to the modal, so its fill and hairline stay distinct from the body.
Results taken together or chosen share one `Well` in the section card, one row per member, with an All-of member as one nested `Well` and no deeper.
An optional `label` draws a kicker at its head and names the well as a group; it renders a plain element, never a section, and its rest spread lands last so a caller's role, name and hooks win.
An optional `title` draws one plain text line after the kicker, never a heading and never a live region, which describes the well by `aria-describedby` and never names it; it takes the row-title rung, 12px and weight 600 in the default ink, and a well passed no `title` renders exactly the markup it rendered before.
Its `tone` takes the card's four ramps and draws them as the card does, outranking the modal fill, with its label in `--fab-text-secondary`, because the kicker's muted ink falls under 4.5:1 on a toned fill; it is a status tint and not a re-shaping, and the essences inspector's shared-definition note passes `info`.
The Checks Studio's titled option groups, the manager rail's crafting-system card, the roll prompt's additional-dice control, the player Workpiece's circumstance banner and the Crafting Action editor's difficulty row draw their frame through it.

#### Scenario: A Studio option group and the prompt's additional-dice control share one frame

- **WHEN** the Checks Studio renders "In the roll prompt" or the additional-dice group, or the roll prompt renders its additional-dice control
- **THEN** each frame is a `<Well>` with the same border, radius and padding
- **AND** the Studio's wells fill with `--fab-bg-1` and the prompt's, on a modal body, with `--fab-bg-2`
- **AND** no call site declares its own well geometry

#### Scenario: The Workpiece's circumstance banner is an untoned well

- **WHEN** the player Workpiece draws a circumstance banner
- **THEN** its root is a `<Well>` that carries no tone class in any state
- **AND** its kicker "This session" is drawn only while the step is worked, the circumstance name riding a tinted `Chip` as authored
- **AND** an ended, resting or due banner draws no kicker and no chip, states its state as the well's `title`, and the well is still named by `role="group"` and an `aria-label`

#### Scenario: A well's title describes it and never names it

- **WHEN** a caller passes `<Well>` a `title`
- **THEN** the well draws it as one plain line after its kicker, at 12px and weight 600 in `--fab-text`, neither a heading nor a live region
- **AND** the well's `aria-describedby` points at that line while its name stays its `label` or the caller's `aria-label`
- **AND** a well passed no `title` renders the markup it rendered before the prop

### Requirement: A look-alike of a container or a kicker fails outside the design system

A scoped `<style>` block in a `.svelte` file outside the design system MUST NOT re-create a container or a kicker by hand.
A rule re-creates a container when it declares a visible border, the card's radius 11 or the well's radius 9, a ground that is not transparent and a non-zero padding together, and a kicker when it declares upper case, non-zero letter-spacing and a font size at or below 10px together.
A file is inside the design system when it is a member row of `scripts/lib/designSystemPrimitives.json`, or a `notAPrimitive` row that names a library entry or whose one caller is a member row.
`tests/design-system-look-alike-gate.test.js` compares every such rule with the base commit and names the primitive to use: `<Card>` for a container at radius 11, `<Well>` for one at radius 9 whatever its ground, and `<Kicker>` for a kicker.
A container is named by its near neighbour instead when it has one: `<Button>`, `<Field>` or `<ListRow>` for a control (a pointer cursor, or a `height` or `min-height` of 26, 28, 30, 34, 38 or 44px), `<Empty>` for a dashed border, and a toned `<Well>` or `<Callout>` when its last border colour is a status family's `-border` or `-strong` and its last ground that family's `-soft`.
A rule matching more than one takes the first of control, dashed and toned, and each still fails.
A rule's declarations are read in source order, an `!important` one after the others, so a later `border`, `border-style`, `border-width`, `border-color`, `background`, `background-color`, `padding` or `font` declaration cancels or restores an earlier one of the same box within the rule: a border later set to `none`, zero width or a transparent colour draws no edge, a `border` shorthand with no style keyword draws none unless it is one `var()`, a ground later set to `transparent` is no ground, `padding` is read per physical side, and a `font` shorthand after `font-size` sets the size.
No other cascade is modelled: a declaration in another rule, selector or at-rule is not read.
A finding is identified by its file, kind, primitive and selector, so a rule whose classification changes at the same selector, such as a well taking radius 11 or a box gaining a pointer cursor, is a new finding rather than the carried one.
It sits beside "The card draws one box and its callers only place it" and "A well is the one container level below a card", which define the boxes it protects.
A finding fails unless it is carried at base or its rule carries a reasoned `ratchet-exempt(design-system)` marker, which also excuses a carried finding and removes it from the count, and a file absent at base meets the gate outright, with no marker accepted.

#### Scenario: A component hand-rolls a well

- **WHEN** a change adds a rule outside the design system with a border, radius, ground and padding
- **THEN** the gate fails and names `<Card>` at radius 11 or `<Well>` at radius 9
- **AND** `border: none` or a transparent ground does not count as re-creating it

#### Scenario: A later declaration cancels an earlier one

- **WHEN** a rule declares a border, radius, ground and padding and then sets `border-style: none`
- **THEN** the gate does not report it as a container

#### Scenario: A marked carried look-alike does not fund a new one

- **WHEN** a carried look-alike gains a reasoned marker and a rule of the same selector draws a different primitive without one
- **THEN** the gate fails the new rule

#### Scenario: A new component carries a marked look-alike

- **WHEN** a file absent at base carries a look-alike under a reasoned marker
- **THEN** the gate fails it as new

### Requirement: A token is read only in its role

A `--fab-*` token with a role MUST be read only by a property of that role.
The roles are ground (`--fab-bg-0` to `--fab-bg-3`, `--fab-surface` and its `-soft`, `-raised` and `-active`, and the `-soft` of the status families accent, success, info, warning, danger and purple), ink (`--fab-text*`, the `-text` of those families and `--fab-on-*`), edge (`--fab-border`, `--fab-border-strong`, the `-border` of accent, success, info, warning and danger, and `--fab-control-outline`), space (`--fab-space-*`) and face (`--fab-font-*`).
The properties with a role are ground (`background`, `background-color`), ink (`color`, `fill`, `stroke`, `caret-color`, `text-decoration-color`, `-webkit-text-fill-color`), edge (`border`, its side and logical forms and their `-color`, `outline`, `outline-color`, `column-rule`, `column-rule-color`), space (`padding*`, `margin*`, `gap`, `row-gap` and `column-gap`) and face (`font-family`).
A property with no role, a custom-property declaration and an unroled token are not judged.
`box-shadow` is held by `tests/components/design-system-debt-ratchets.test.js`, so an elevation token's property is not judged here.
A selector's final class is the first class of its last compound.
An edge token MAY ground a hairline drawn as a fill: a rule that sets a 1px `width`, `height`, `inline-size` or `block-size`, or a variant rule that sets no other size of those and whose every selector's final class, with its pseudo-element, is drawn 1px by a rule in the same file.
An ink token MAY fill a data mark, a graphical object measured at 3:1 against its ground.
The gate accepts an ink token in a ground property of a member row's file when every selector's final class ends in `-fill`, `-share`, `-mark`, `-line`, `-dot` or `-grip`.
A ground token in an edge property draws a knockout edge, the gap between marks such as a band separator or a slider-thumb ring, and is a mismatch like any other: a carried site needs nothing, a new site in a file present at base takes a reasoned marker, and a file absent at base avoids the pattern.
`tests/design-system-token-role-gate.test.js` compares every mapped declaration in the global sheet and every scoped block with the base commit.
A mismatch fails unless it is carried at base or its site carries a reasoned `ratchet-exempt(design-system)` marker, which also excuses a carried mismatch and removes it from the count, and a file absent at base meets the gate outright.

#### Scenario: Text is inked with a ground token

- **WHEN** a change adds `color: var(--fab-bg-1)`
- **THEN** the gate fails and names the token, its role and the property's role

### Requirement: A drop that starts an action lands on a drop target

A surface whose drop the caller resolves into an action or a choice from its own list — create a record, import documents or choose one — MUST be drawn by `<DropTarget>` (`src/ui/svelte/components/DropTarget.svelte`), never by a hand-drawn dashed box at a call site.
A drop that links a game-world document, which the record keeps, is a `<LinkField>` instead.
A `<LinkField>` takes `actions` and `onAction` for extra actions on a linked document, drawn ahead of its copy and unlink actions and in no other face.
At rest it is a 1px dashed `--fab-border-strong` edge at radius 9 on `--fab-surface-soft`, in a `banner` layout, a glyph chip beside the copy, or a `stack` layout, a glyph over the copy over the caller's controls.
A drag over it turns the edge solid in the accent family and doubles it with a 1px inset ring, and a drop the caller refused draws the warning family with the alert glyph and a hint saying why, so neither state rests on colour alone; `data-drop-target` reads `idle`, `over` or `rejected`.
It forwards the raw drag payload, and the caller guards and resolves it.
It has no key path of its own, so a caller whose choice can be made from a list draws that list inside it.
The Books & Scrolls creation zone, the component library's import zone and the Tool replacement's empty face draw through it.

#### Scenario: A drag over a drop target changes its edge, not only its colour

- **WHEN** a drag enters a drop target
- **THEN** `data-drop-target` reads `over` and its dashed edge draws solid, doubled by an inset ring
- **AND** leaving or dropping returns it to `idle`, or to `rejected` while the caller holds that verdict

#### Scenario: A refused drop says why

- **WHEN** a caller marks its last drop rejected
- **THEN** the drop target draws the alert glyph in place of the caller's glyph and the caller's hint in the warning ink

### Requirement: A row whose whole identity opens its details renders through DetailsButton

`DetailsButton` is the unstyled button that makes one row's art, name and amount open that row's details, the library's `<DetailsButton>`.
It MUST render one native `<button type="button">` holding phrasing content, carrying `data-keyboard-focus="true"` so Foundry's keyboard manager treats focus on it as focus in a field, and it MUST NOT be placed inside another button.
It draws nothing of its own, with no border, fill, radius or padding, so a row that gains it keeps the geometry it had.
It releases Foundry core's button rule, its fixed height and width, centred and clipped content and `nowrap`, so its content keeps its own size; one that is not stretched keeps a 24px floor, and a stretched one takes none, because its target is its row.
Its hover state lays `--fab-surface-raised` over the press target, the whole row for a stretched one, and moves nothing.
Its accessible name is the caller's `label`: the row's visible name, its state and the verb that opens it.
With `stretch`, its press target extends over the nearest positioned ancestor, so a row or chip with no other control opens on a press anywhere in it, and the caller makes that ancestor positioned.
The caller opens its own modal from `onclick`, and `OutcomeLadder` draws every yield that opens through it.

#### Scenario: A row with no other control opens on a press anywhere in it

- **WHEN** a caller passes `stretch` and the row's ancestor is positioned
- **THEN** a press anywhere in the row calls `onclick` once
- **AND** the row's own layout is unchanged

#### Scenario: A keyboard user reaches the row

- **WHEN** a user Tabs to the button
- **THEN** it holds a focus ring on `:focus-visible` and its name reads the label

### Requirement: The die tiles of a success-counting roll are one primitive

A success-counting roll's dice MUST be drawn by `DiceTiles`, one implementation whose pure tile model (`src/ui/presenters/countDiceTiles.js`) is shared by the Svelte component and by the escaped-HTML renderer a stored chat card uses, so the Studio simulator, the result boxes and the chat cards cannot mark one roll differently.
The model draws one tile per active die in roll order, each explosion's die straight after the die that produced it, and combines every mark — qualified (`fa-check`), cancelled (`fa-xmark`), exploded (`fa-rotate`) — on one tile.
Each glyph is a Font Awesome Free icon with `aria-hidden`, and each tile is a list item whose `aria-label` names its face and every mark, so colour is never the only signal.
Every tile carries `data-dice-tile-face` and space-separated `data-dice-tile-marks`, unless its host names its own hooks.
An optional legend sits under the tiles; the model caps at 40 tiles and adds a `+{n} more` item, and the tiles wrap inside their host with no sideways scroll at chat-sidebar width.
The `fabricate-dice-tiles` class family is styled ONCE in `styles/fabricate.css` from the root tokens, because a chat card sits outside every Fabricate window, and no core Foundry dice class is used or restyled.
`Medallion` owns record art and is not a die tile.
A tile may be `bought`: the last original dice in roll order that bought additional dice added to the pool, shown by a dashed border that keeps the tile's state colour, plus the `bought` mark token and the `, bought` label.
A bought die that does not qualify has no tone, so its dash is inked `--fab-text-muted` to meet WCAG 1.4.11's 3:1, and a toned tile keeps its tone's border.
An explosion roll a bought die produces is `generated`, not bought.
The optional legend appends `dashed = bought` only when bought dice are present.
Each legend key draws the very Font Awesome glyph its tile draws, `aria-hidden`, beside the word that names the mark, so one mark reads by one glyph on the tile and in its key and a screen reader hears the words alone; the chat renderer writes the same keys.
Inside a toned result box the tile row sits on a neutral ground, never on the box's own tint: `CheckEvidenceRows` frames the tiles and their legend as it frames its evidence rows, a 1px `--fab-border` at radius 9 over `--fab-bg-2`, so a qualified tile reads as success against neutral, as the prototype sets it, and the box stays one construction.
Against that ground a qualified tile's `--fab-success-border` measures 3.20:1 (`ironblood-forge`) to 3.83:1 (`starglass-arcana`) in six palettes.
`foundry-native` alone is a RECORDED deviation at 2.02:1, its success border being the faintest of the seven; the face, the marks and the `aria-label` carry the state, so no information rests on that edge.

#### Scenario: A die explodes and qualifies

- **WHEN** a die qualifies and explodes, and its explosion rolls another qualifying die
- **THEN** the first tile carries both the qualified and the exploded mark
- **AND** the explosion's die is its own tile, straight after it

#### Scenario: A bought die explodes

- **WHEN** a roll bought one die, and that die explodes
- **THEN** the last original tile carries the `bought` mark and a dashed border in its own state colour
- **AND** the explosion's tile is `generated`, not bought

### Requirement: The set is extended by an explicit, recorded decision

A new shared primitive enters the set only through a change that records its ENTRY, and an entry is two artifacts rather than one: a SPECIMEN in `openspec/specs/design-system/library.html` and, once the primitive ships, a ROW in `scripts/lib/designSystemPrimitives.json`.
The specimen MUST state the primitive's purpose, its canonical geometry in published ladder values, and its Svelte API including the event contract and the accessible naming it requires.
The row MUST name the implementation path and MUST record the caller count that justified the primitive.
It MUST also name the library entry it corresponds to, unless the primitive ships with no specimen at all, in which case it carries `library: null` and the undocumented register in `tests/design-system-coverage.test.js` names it; that register is pinned by exact equality, and shortening it is the only direction the debt is meant to move.
The split is deliberate rather than filing: purpose, geometry and API are what a reader needs rendered, and the path-to-name correspondence is what a gate needs to check.
That obligation binds a primitive the change ADDS or ALTERS.
An entry carried unchanged from an existing component may state its geometry alone and take the shipped props as its API by reference.
The library records which entries currently do so: section 16's "Entries without an API" row names them, and `tests/components/design-system-target-ratchet.test.js` holds that list against the base commit rather than restating its length here, so closing the list is a debt the ratchet tracks rather than a number this sentence must be kept in sync with.

A change that adds a component under `src/ui/svelte/components/` without a specimen has added an undocumented primitive.
A change that ships a primitive without its manifest row has added a name no diff can be attributed to.
And a change that adds a row naming a library entry that does not exist has recorded a correspondence to nothing.
`tests/design-system-coverage.test.js` is the gate those prohibitions are enforced through: it requires every file under `src/ui/svelte/components/` to carry a manifest row, requires no entry recorded as unbuilt to ship as a component, and requires every row's library name to resolve to a specimen that is not a declined candidate.
The row is what the gate compels, so a component that ships with no specimen clears it only by carrying `library: null` and a matching line in the pinned undocumented register — which states the debt on the record rather than failing the change, and is the same treatment the carried-forward entries above receive.
Where a proposal conflicts with a shipped component, the change MUST either adopt the shipped behaviour or state why it is being replaced.

A component extracted as an internal part of an existing primitive, whose only caller is that primitive, does not enter the set and does not add a vocabulary name.
It carries a `NOT_A_PRIMITIVE` row naming its parent's library entry and its caller.
This is an exception to the `library: null` clause above, stated as one: on a part's row, `library` names the specimen that specifies its parent rather than one that specifies the part itself, and it is the only row shape in either table where that reading holds — so the undocumented register, whose only sanctioned direction is shorter, is not grown to record a part the library already specifies under its parent.
`SlotTile` and `ChoiceOptionList` are not disturbed by this: each was adjudicated as owed a specimen of its own, which is the other branch of this rule.
A part that would need a specimen of its own is not a part; it is a candidate, and the caller bar decides it.

#### Scenario: An implementer needs a primitive the set does not contain

- **WHEN** planned work needs a shared component the set does not contain
- **THEN** the change adds its specimen to the visual library and, once the primitive ships, its row to the manifest
- **AND** the change names the two or more independent callers that justify it

### Requirement: The ruled-out register is part of the specification

Candidates reviewed and declined MUST be recorded with the reasoning that declined them, so that the absence of a primitive is legible as a decision.

The following are recorded as compositions and MUST NOT be reintroduced as components: a member row, which is a list row with a leading slot.
An actor picker, which is a trigger plus the search popover.
An add button, whose dashed treatment is a role on the button primitive.
A rail card, which is a well, a kicker and a button.
A feature card, which is option cards rendered non-interactive.
A bounds input, which is two steppers.
An inspector action button, which is the button primitive at full width.
And a currency input, which is a stepper and a select.

A sort control, `<SortControl>`, is recorded as declined: a table sorts by its column headers alone, so a second control naming the order would be a second way to state one thing, and a list that is not a table sorts by a `Select` of its own.

A premium panel is recorded as out of scope rather than as a composition: its only original content is marketing copy, which is a product decision, and binding copy to a component makes the offer untranslatable against a codebase where every primitive takes pre-localized strings.
A toast and a bespoke destructive-confirmation panel are recorded as surfaces Foundry already owns.

A validation list is recorded as MERGED into `<ValidationSummary>`: the grouped rows and the verdict are one tab drawn by one shipped surface, so a second name pointed at no implementation of its own.

A control caption — a one-line sentence documenting the control directly above it — is neither the standing-statement callout nor a mark, and is named `<Caption>`, as the "A control caption is one muted line the control describes itself by" requirement states.
The deciding question is whether the sentence states something about the WORLD or captions a CONTROL: a callout owns the standing statement, which is true whether or not anything is drawn beside it, while a caption documents a control and says nothing about the world.
Measured at the gathering tab's event-chance hint: routed through the callout the line rendered 432.3x44.39 against the 432.3x15 its bare paragraph draws, wrapping a border, a soft fill and a 12px inset around a caption for the 6px track above it.

A converted select's KICKER-SHAPED caption is recorded as a caption the `Kicker` primitive does not serve, and is not to be re-proposed as one.
The deciding difference is TYPE: `Kicker` draws an 8.5px eyebrow at `0.11em` tracking by default, with 8px and 9px rungs it offers the published companion, and these captions are 10px at `0.08em`, a different ramp step at a different tracking, so adoption would be a visible change to a caption the conversion is not otherwise touching.
The second difference is structural and smaller — `Kicker` takes no `class` and no `style`, and its rest spread carries a hook and no `id`, so it cannot be the `aria-labelledby` target the trigger's accessible name now comes from — and it is second because it is a one-prop fix where the type is a design decision.
The run bar's and run progress's kickers adopt `Kicker` (each as `<Kicker as="span">`), because their shipped subtle ink is under the 4.5:1 floor; its muted ink clears 4.5:1 on the run ground.
Run progress keeps the `id` its group's `aria-labelledby` names on a wrapper span around the `Kicker`, since `Kicker` forwards no `id`.
The converted-select captions remain ruled out.
`Field` draws its caption through its own rule rather than the `Kicker` primitive, which leaves this ruling unchanged.

An `asidePlacement` prop on `ListRow`, which would draw the selectable form's `aside` inline beside its button, is recorded as declined: the aside stays beneath the button, as "Dense result rows and compact rail pagination retain their meaning" states, and the library's list row specimens draw it there.

A chip remove-control wrapper was declined with its measurement: `Chip` then imported nothing, so extracting its remove control into a child component or helper would put a new node in the graph of the tree's most-imported primitive and oblige a roster edit in every mounted suite whose tree contains it, against a 15-line file-size overage on a 500-line threshold.
`Chip` has since split its root frame into `ChipFrame`, which it composes: every rule that paints the chip's root element lives there, and `Chip` keeps what paints its own children.
The roster objection is answered rather than paid: the mounted harness's `IMPLIED_MODULES` compiles `ChipFrame` beside every `Chip`, so no suite's module list names it.
The split brings `Chip` under the threshold, so the chip keeps drawing its own remove control.

#### Scenario: A ruled-out candidate is re-proposed

- **WHEN** a proposal names a candidate the register already declined
- **THEN** the proposal must address the recorded reasoning
- **AND** absent new evidence, the composition in the register is used instead

### Requirement: Run detail composes the specified run controls

The player Journal MUST use the active-current, active-browsed, ordinary-history and recovery compositions specified by `ui-journal-app` rather than a universal detail order.
It MUST reuse the run-control contracts and geometry specified in `library.html`.
`RunActionBar` MUST retain the order of cancel, completion preference, primary action, and pause or resume, unless the caller passes `pause: null` or `cancel: null`.
`primary: null` draws no primary, and `pause: null` draws neither pause nor resume, whatever the run's pause state, and keeps begin and the completion preference, and `cancel: null` draws neither the cancel nor its armed decision, so a resting iterative step offers none, and drops an armed decision so a cancel that returns is not already armed.
An armed cancellation decision MUST replace the other actions in that bar until confirmed or dismissed; this is the run bar's explicit carve-out from the default Foundry confirmation dialog.
`WorldClockChip` MUST remain read-only and accept the application's calendar-formatted value.
Completion-preference visibility MUST follow the no-player-check countdown contract in `ui-journal-app`, independently of the zero-spend automatic blockers in `recipes-and-steps`.
The detail MUST preserve readable permitted identity, compact This run timing and one untitled contextual guidance callout; ordinary history MUST NOT show an expanded Run record, active progress/navigation or the TIME/CHECK pair.
Terminal and recovery guidance MUST describe recorded evidence and uncertainty rather than inviting another execution.
Finished MUST remain the Journal's sole history browser, and the browse/detail composition MUST preserve Active, Finished, detail order when stacked at the player window's minimum width.

`RunProgress` and `StageNav` MUST keep the executable stage distinct from the stage being viewed.
Past and future `StageCard` presentations MUST be inert; browsing them MUST NOT change persisted selections or the executable stage.
`SlotRow`, `SlotTile` and `ChoiceOptionList` MUST expose the selected materials and held-versus-needed amounts without hiding unavailable choices; a Choose one band MUST do the same for every frame, and a locked band draws the chosen frame and dims the others to 'Not used'.
`EssencePool` MUST derive every threshold from one shared physical carrier allocation and place overshoot evidence below its source list.
Crafting's essence pool MUST compose `EssencePool` through its adapter; its opt-in `capAtHeld` caps each carrier at its held count instead of freezing increments once every threshold is met, and per-item `props` and `inputProps` carry a caller's hooks onto the threshold, the carrier row and its input.
Repeated thresholds for the same essence MUST sum their required amounts before comparing the shared contribution and render one keyed pool, so Fire 2 plus Fire 2 requires four Fire rather than counting the same two Fire twice.
`ChoiceOptionList` MUST use each option's own `needed` amount when provided, falling back to the slot-level amount only for uniform-quantity callers.
`ChoiceOptionList` MUST be one single-select `radiogroup` of `radio` candidates with one tab stop, whose arrow, Home and End keys move focus and the choice together past any disabled candidate.
It MUST disable a candidate only when it is held but the stage claims it elsewhere, or while its caller refuses it, such as a pending selection command or an Action Material option its sources cannot cover; a candidate held short of the need that its caller does not refuse MUST stay pressable and described by its reading, with its chip and name dimmed and its reading at full opacity and at least 4.5:1, and a refused short candidate keeps its reading at full opacity and at least 4.5:1.
`SlotRow` MUST retain a caller's explicit infeasibility verdict even when held stock alone reaches the required quantity.
`SlotTile` has a `partial` face: a `--fab-warning-border` hairline, its pip on solid `--fab-warning` inked `--fab-bg-0`, and `--fab-warning-text` caption ink.
`SlotTile` MUST draw the 1px edge of its met, short and partial faces as a ring outside the tile, while its open face keeps its dashed 1px border.
Its pip MUST be 16.4px tall, inked `--fab-bg-0` on the partial face and the candidate pip while the met and short faces keep `--fab-on-success` and `--fab-on-danger` (where `--fab-bg-0` measures under 4.5:1).
A pressed tile MUST keep its tick.
A pressed tile that holds keyboard focus MUST show it by thickening its pressed outline to a 4px `--fab-accent` band at offset 0, because the module focus ring repeats that outline's width and offset; the band stays inside the 4px gap above the caption, and the accent clears 3:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven themes.
`SlotRow` and `RequirementChooser` MUST paint a partly delivered essence with that face, never the `short` one, even while its group is still reported missing; an unchosen choice slot keeps the `open` face.
A choice group drawn as a Choose one band has no `open` face, because a band always has a chosen frame.
`SlotTile`'s open face, when its caller supplies no glyph and no art, MUST draw the empty ring `fa-regular fa-circle` at 15px (the face of an unchosen choice slot), never a solid disc, inked `--fab-accent-text` at no less than 3:1 on the tile's ground in every theme.
Stale selections MUST remain visibly repairable, including a single surviving option; a route change MUST replace route-scoped choices and allocation rather than silently carrying them into another set.
`StageCard` MUST derive its completion marker from an explicit stage status when supplied; past browse position alone cannot mark an unexecuted or failed stage successful.
`StageCard`'s summary, note, fact label and value and inactive name, and `StageNav`'s numerals and position line, MUST ink `--fab-text-muted`, and an inactive card's numeral MUST ink `--fab-text-secondary`, each clearing 4.5:1 in all seven themes on the ground it is drawn on.
`YieldScale` MUST show one shared d100 cut against the item chances when shared-roll evidence is established.
Its opt-in `rollModel` MUST accept `shared` (default), `perRow` and `unknown`; the latter two MUST omit the global cut and MUST NOT infer an outcome from the root roll.
Historical callers MUST select `perRow` for recorded row rolls without an explicit shared root roll, even when those row values are equal.
The optional `labels.evidence(entry)` callback MUST support each row's independently recorded raw roll, effective roll when different, threshold and outcome, alongside its attributable actual quantity.
A missing field MUST NOT hide other known fields or rows, and unknown outcomes MUST remain neutral.
A known shared roll whose unknown outcomes prevent locating a cut MUST remain visible as a standalone roll reading without inventing a cut position.
Default preview callers MUST retain the existing shared comparison and ordering.
`YieldScale` MAY keep authored order: with `order` `authored` it MUST keep entry order and MUST NOT draw a cut, and a known shared roll stays a standalone reading.
Gathering's drop preview MUST compose `YieldScale` in authored order, because its reward selection is by authored order.
Outside `perRow`, `YieldScale` MUST set each row's reading as a sentence under its name, beside a borderless 26px mark (the row's picture where it has art, else its glyph), on one flex line with its quantity and chance, and MUST NOT break a word that fits a line of its own; a `perRow` evidence row keeps its dense inline reading.
An explicitly recorded `cleared` boolean MUST govern historical row outcomes, preserving native high-roll semantics; an explicit unknown outcome MUST remain unknown, while callers omitting that field retain the default low-roll comparison.
`OutcomeLadder` MUST display the complete noninteractive routed outcome ladder for authored previews; ordinary routed history MUST instead use its recorded outcome log as specified by `ui-journal-app`.
`OutcomeLadder` MAY mark the one reached tier: `reachedId` matches a tier's merged `ids`, else its `id`, and only the first matching tier carries the `reachedLabel` pill and the accent edge.
A caller MAY instead mark one tier per end kind by row: a tier with `reached` carries the pill and the accent edge, its `reachedName` names that pill to assistive technology, and one group's success and failure tiers are distinct rows.
Its band is optional, and a tier with no band MUST draw no band.
Each tier, its band, its pill and each yield MUST pass a caller's per-item `props` through as hooks.
`OutcomeLadder` MUST draw each tier's status glyph at 10px, its band as a bare mono 10px figure in `--fab-text-secondary` (`--fab-danger-text` on a failing tier) at no less than 4.5:1 on its heading ground, and each yield as a radius-6 wrapping chip at least 24px tall, led by a 14px picture where the yield has art, else its 9px glyph, with its name, `×qty` and detail in `--fab-text-secondary`; a group's members and an item's name wrap at whitespace, a word breaking only where it alone is wider than the chip, a wrapped name keeps its picture beside it, an amount that does not fit beside its name takes the next line, a group's members sit beside its name and take the next line under a name that fills its own, and an item's name keeps its full name as its `title`.
A caller MAY pass `yieldRow(item)` to draw each yield as its own row in place of the chip; row yields lay out as short cards in a column grid.
A caller MAY pass `onYield(item, event)`, and a chip yield that also carries `openLabel`, its localized accessible name, then draws its identity as a `DetailsButton` stretched over the chip and calls it on a press, with `openKey` as the button's `data-details-key`; any other yield stays plain.
`OutcomeLadder`'s hint and empty-tier text and `YieldScale`'s hint and cut note MUST ink `--fab-text-muted` and clear 4.5:1 in all seven themes on `--fab-bg-1`, `--fab-bg-2` and `--fab-surface`, and the empty-tier text on its tier.
Crafting's routed-by-check tiers and salvage's routed body compose `OutcomeLadder`.

#### Scenario: A player chooses a candidate from the keyboard

- **WHEN** a slot's candidates include one the stage claims elsewhere and one held short of the need
- **THEN** the claimed one is disabled and the short one is offered with its chip and name dimmed, described by its reading at full opacity
- **AND** the arrow keys move focus and the choice together, passing over the disabled candidate

#### Scenario: A player views another stage while allocating materials

- **WHEN** a player browses a past or future stage
- **THEN** the stage navigator identifies both the viewed and executable stages
- **AND** material controls for the viewed stage cannot mutate the run
- **AND** returning to the executable stage restores its persisted choices and shared essence allocation

#### Scenario: A player arms cancellation

- **WHEN** the player activates the run bar's cancel control
- **THEN** the bar presents the cancellation consequence and confirm-or-keep actions
- **AND** pause, completion preference and execution cannot be activated through the armed bar

#### Scenario: A routed roll marks the one tier it reached

- **WHEN** a successful roll routes through a tier that a ladder row merged with others
- **THEN** that row alone carries the reached pill
- **AND** a failed roll, or an outcome no row names, marks no row

### Requirement: A row of items that scrolls sideways renders through Shelf

A titled row of items that scrolls sideways MUST render through `<Shelf>` (`src/ui/svelte/components/Shelf.svelte`), which draws nothing when it holds no items.
It MUST draw a region named by a real heading of the caller's `level` (2 to 6, any other value drawing 2), an optional one-line `hint` beside the title, and a track drawn as a list, one list item per item, by the caller's `item(item, index)` snippet.
It MUST draw at most 12 items; the View all button, drawn only when the caller gives `onViewAll` and drawing the layer-group glyph before its words, names the count of every item and not of those drawn, and carries the shelf's title in its accessible name.
The previous and next buttons MUST be drawn only while the items overflow the track, each an icon button named with the shelf's title and unavailable at its own end, and MUST follow a resize of the track or of an item and a change of items.
A press moves the track by about a page of whole items and lands on an item's start edge, smoothly unless the reader prefers reduced motion, and in a right-to-left track the arrows and the start edge mirror.
The track MUST snap to whole items, and MUST NOT draw a scrollbar.
Left and Right MUST move focus to the first control of the next item that has one, without wrapping, mirrored in a right-to-left track, and MUST NOT act while a text control, a range or radio input, or a control or descendant with the role slider, spinbutton, radio, tab, menu or listbox holds focus, with a modifier held, once another handler has prevented the key, or during a composition.
An item's controls stay in the Tab order, and focus that reaches an item scrolls it wholly into view.
An arrow that leaves while it holds focus hands focus to View all, else to the first item's control.
The hint keeps a floor of 8ch, ellipsizes before the title wraps while the row has room for both, and is written in full as its `title`, inked `--fab-text-muted` at no less than 4.5:1 on each pane ground.
The track clips a focus ring that reaches more than 4px outside an item.
The shelf's spacing comes from the `--fab-space-*` tokens and the item width is the caller's `itemWidth`, capped at 86% of the track, so no caller sets a radius, fill or gap.
It is not published to companions.

#### Scenario: A shelf holds more than it can show

- **WHEN** a caller gives `Shelf` 15 items and an `onViewAll`
- **THEN** 12 items are drawn and View all names a count of 15
- **AND** the region is named by its heading and the items are a list

#### Scenario: A shelf's arrows follow its extent

- **WHEN** every item fits the track
- **THEN** neither arrow is drawn
- **AND** once the items overflow, the previous arrow is unavailable at the start and the next is unavailable at the end

#### Scenario: A page step lands on a whole item

- **WHEN** a reader presses the next arrow
- **THEN** the track moves by the items that fitted and the first item at its start edge is whole
- **AND** with reduced motion the move is at once

#### Scenario: A key moves between items

- **WHEN** focus is on an item's control and the reader presses Right
- **THEN** focus moves to the next item's control, scrolled wholly into view, and stops at the last item without wrapping
- **AND** the key does nothing in a text field or with a modifier held
