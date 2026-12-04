/* Recipe Studio font-size gate (issue 643). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { scopedComponentCss, withScopeHash } from '../helpers/scoped-component-css.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const foundryCss = readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8');
const fabricateCss = readStylesheet();

// One representative element per role, using the exact recipe-studio classes.
const FIXTURE = `
  <div class="application theme-dark">
    <section class="window-content">
      <div class="fabricate fabricate-manager" data-fabricate-theme="dark" data-manager-view="recipe-edit">
        <header class="fabricate-page-header manager-header"><div class="manager-heading">
        <div class="manager-recipe-edit-heading-copy">
          <h1 class="manager-title" data-m="title">Craft Acid-Bite Arrows</h1>
          <p class="manager-subtitle" data-m="subtitle">Ammunition · Routed by check · DC 10</p>
        </div>
        </div>
        <div class="manager-header-actions" role="group" aria-label="Actions">
          <!-- Carries the shipped Back button's class list (issue 1118), the root alone since
               issue 2540.
               The number below does not move: the container's own 0.72rem rule stated what the
               primitive states, and issue 2540 deleted it once the tripled root always beat it,
               so this fixture proves the rule the product matches. The resting
               BORDER moved too: .manager-header-actions .fabricate-button.is-ghost was retired
               as a role paint restated in a container, and the primitive's is-ghost companion
               states the same colours. -->
          <button class="fabricate-button is-size-38 is-ghost" data-m="header-button"><span>Back</span></button>
        </div></header>
        <div class="fabricate-tabs manager-editor-tabs">
          <button class="manager-editor-tab-button is-active" data-m="tab-label"><span>Ingredients</span>
            <span class="manager-editor-tab-count" data-m="tab-count">4</span>
          </button>
          <button class="manager-editor-tab-button"><span>Validation</span>
            <span class="manager-chip is-danger is-mono is-inspector manager-editor-tab-badge" data-m="tab-badge">2</span>
          </button>
        </div>
        <div class="fabricate-nav"><div class="manager-nav-button">
          <span class="manager-nav-label" data-m="nav-label">Recipes</span>
          <span class="manager-nav-count" data-m="nav-count">105</span>
        </div></div>
        <div class="fabricate-set-card-adder">
          <!-- Carries the shipped control's class list (issue 1118; the root alone since issue 2540), and
               see the expected value below: this is the one row in this file that changed
               size. -->
          <button class="fabricate-button is-dashed" data-m="dashed-add"><span>Ingredient</span></button>
        </div>
        <p class="manager-muted" data-m="muted">The components, tags and essences this recipe consumes.</p>
        <!-- A flat result row names its component in the requirement row's subject cell (issue 1516),
             as an ingredient row does, so its name reads at the cell's own size. -->
        <div class="manager-recipe-ingredient-option-row is-component is-result">
          <span class="manager-recipe-option-lead is-component" data-m="option-lead"><i class="fa-solid fa-cube"></i></span>
          <span class="manager-recipe-option-name-field">
            <span class="manager-recipe-option-chosen">
              <span class="manager-recipe-option-plate"><img alt=""></span>
              <span class="manager-recipe-option-chosen-name" data-m="flat-picker-name">Venom Gland</span>
            </span>
          </span>
          <div class="manager-recipe-option-controls">
            <div class="fabricate-action-menu"><button type="button" class="manager-recipe-or-trigger" data-m="or-trigger"><span>or…</span></button></div>
            <button type="button" class="manager-recipe-option-remove"><i class="fas fa-xmark" data-m="option-remove-glyph"></i></button>
          </div>
        </div>
        <!-- The progressive stage row (issue 676). It is the SAME surface as the
             progressive salvage stage row, drawn by the one ProgressiveStageList under one
             class family (issue 2511), so these roles are pinned to the numbers
             component-studio-font-size.js already commits for the salvage row — the design
             source, not read off this markup. If the two ever disagree, the sharing has broken. -->
        <div class="fabricate-sortable-list">
         <div class="fabricate-sortable-list-row manager-progressive-stage-row">
          <div class="fabricate-sortable-list-line">
          <button type="button" class="fabricate-icon-button is-size-24 fabricate-sortable-list-grip"><i class="fas fa-grip-vertical" data-m="stage-grip"></i></button>
          <span class="fabricate-sortable-list-ordinal" data-m="stage-ordinal">1</span>
          <div class="manager-recipe-ingredient-option-row is-component is-result">
            <span class="manager-recipe-option-name-field">
              <span class="manager-recipe-option-chosen">
                <span class="manager-recipe-option-plate"><img alt=""></span>
                <span class="manager-recipe-option-chosen-name" data-m="stage-picker-name">Mountain Herb</span>
              </span>
            </span>
            <div class="manager-recipe-option-controls">
              <span class="manager-progressive-stage-dc" data-m="stage-dc">DC 12</span>
              <button class="manager-progressive-stage-edit" data-m="stage-edit"><span>Edit</span><i class="fas fa-arrow-up-right-from-square"></i></button>
            </div>
          </div>
          <span class="fabricate-sortable-list-rocker">
            <button type="button" class="fabricate-icon-button is-size-24 fabricate-sortable-list-move"><i class="fas fa-chevron-up" data-m="stage-move"></i></button>
          </span>
          </div>
         </div>
        </div>
        <!-- The Validation tab's aggregate header (issue 676), rehomed from the deleted
             context rail. Pinned to the rail's OWN committed values — the design source —
             not read off the rehomed markup: a gate authored from the implementation
             enshrines the implementation. Only the rail's LAYOUT changed here (a 300px
             column became a ~1060px tab), never its type. -->
        <!-- THE SURFACE'S OWN ROOT ELEMENT, and the five pins below need it (issue 1509). The
             family is anchored on fabricate-validation rather than on .fabricate-manager, and
             in production that class sits on the section element EditorValidationSurface
             writes, with the summary row as a DESCENDANT. So this copy reproduces the root
             ELEMENT rather than stamping the root class onto the row: stamped on the row,
             the ancestry gate would be satisfied while the row itself matched no rule in
             the sheet and every number below measured an unstyled default. Its three
             manager-* classes are the ones the surface writes beside the root, verbatim. -->
        <div class="fabricate-validation manager-recipe-tab manager-recipe-validation manager-editor-validation-surface">
          <section class="manager-recipe-validation-summary-row">
            <div class="manager-recipe-rail-summary is-block">
              <span class="manager-recipe-rail-summary-medallion" data-m="summary-medallion"><i class="fas fa-circle-xmark"></i></span>
              <span class="manager-recipe-rail-summary-copy">
                <span class="manager-recipe-rail-summary-title" data-m="summary-title">Cannot be enabled</span>
                <span class="manager-recipe-rail-summary-sub manager-muted" data-m="summary-sub">Clear every blocking issue first.</span>
              </span>
            </div>
            <ul class="manager-recipe-rail-counts">
              <li class="manager-recipe-rail-count is-passing">
                <i class="fas fa-circle-check"></i>
                <span class="manager-recipe-rail-count-label" data-m="count-label">Passing</span>
                <span class="manager-recipe-rail-count-value" data-m="count-value">7</span>
              </li>
            </ul>
          </section>
          <div class="manager-recipe-val-group">
            <ul class="manager-recipe-val-rows">
              <li class="manager-recipe-val-row is-block">
                <i class="manager-recipe-val-status fas fa-circle-exclamation"></i>
                <div class="manager-recipe-val-copy">
                  <span class="manager-recipe-val-title" data-m="val-title">Has a name</span>
                  <span class="manager-recipe-val-detail manager-muted" data-m="val-detail">Give the recipe a name before enabling it.</span>
                </div>
              </li>
            </ul>
          </div>
        </div>
        <input type="text" data-m="bleed-baseline" value="bare">
      </div>

      <!--
        The recipe BROWSER (issue 1010). Its multi-select toolbar row and its bulk edit
        panel render through the SAME shared primitives the Component Studio's gate already
        commits numbers for, so every value below is that gate's number rather than a fresh
        reading: the two studios share the rules, so they must share the sizes, and a
        divergence here means the sharing broke.

        Its own container, at the browser's view attribute rather than the editor's, so
        anything the recipes VIEW scopes applies as it does in the shipped tree.
      -->
      <div class="fabricate fabricate-manager" data-fabricate-theme="dark" data-manager-view="recipes">
        <section class="fabricate-filter-bar manager-recipe-toolbar">
          <!-- The multi-select row is the LAST row of this toolbar, immediately above the
               list. The host row class is a PROP of the shared toolbar primitive, so this
               studio names its own ("manager-recipe-filter-row") and its own data hook.
               The input/box pair is a HAND-COPY of what SelectionCheckbox.svelte renders;
               its structural contract (the adjacent-sibling focus ring written inside
               :global()) is asserted in tests/components/bulk-selection-toolbar-mounted.test.js,
               not here — this fixture is a font-size probe. -->
          <div class="manager-recipe-filter-row is-selection" data-recipe-selection-toolbar>
            <label class="fab-bulk-selection-all" data-m="bulk-select-all">
              <input type="checkbox" class="fab-selection-input">
              <span class="fab-selection-check is-md"><i class="fas fa-minus"></i></span>
              <span class="fab-bulk-selection-all-label">Select all</span>
            </label>
            <span class="fab-bulk-selection-divider"></span>
            <span class="fab-bulk-selection-count" data-m="bulk-selected-count"><i class="fas fa-layer-group"></i><span>3 selected</span></span>
            <button type="button" class="fab-bulk-selection-link" data-m="bulk-results-link">Select all 7 results</button>
            <button type="button" class="fab-bulk-selection-clear" data-m="bulk-clear"><i class="fas fa-xmark"></i><span>Clear</span></button>
          </div>
        </section>
        <!--
          The BULK EDIT panel. It REPLACES the recipe browser inspector in the same rail
          while the selection is non-empty, so the swap must not re-type the rail. It owned
          no scoped CSS of its own while every axis was a chrome primitive; the book
          axis's picker, pick card and staged list (issue 1010) are its own surfaces, so it
          now appears in the scoped-component pairing below like any other.
        -->
        <section class="fab-bulk-edit-panel" data-recipe-bulk-panel>
          <header class="fab-bulk-edit-header">
            <p class="fab-bulk-edit-eyebrow" data-m="bulk-eyebrow">Bulk edit</p>
            <button type="button" class="fab-bulk-edit-clear" data-m="bulk-clear-selection"><i class="fas fa-xmark"></i><span>Clear selection</span></button>
          </header>
          <div class="fab-bulk-edit-hero">
            <span class="fab-bulk-edit-hero-icon"><i class="fas fa-layer-group"></i></span>
            <div class="fab-bulk-edit-hero-copy">
              <strong class="fab-bulk-edit-hero-title" data-m="bulk-hero-title">3 recipes selected</strong>
              <span class="fab-bulk-edit-hero-hint" data-m="bulk-hero-hint">Stage changes below, then apply to all at once.</span>
            </div>
          </div>
          <p class="fab-bulk-edit-label" data-m="bulk-label">Category</p>
          <!--
            THE BULK EDIT AXIS, no longer a native select (issue 1504). What is written here is
            the converted control's own markup: Select's picker ROOT with the trigger nested
            inside it, because the root is where .fabricate-select lands and the three rungs are
            declared as .fabricate-select .fabricate-select-trigger-RUNG. A trigger-only fixture
            would match none of them and would measure the 14px Foundry app base instead — and
            searchable-popover-area-scope.test.js's mirrored pairs are what hold this shape,
            since they pair the family's root and panel anchors with the INHERITED
            fabricate-picker / manager-travel-picker classes that must ride beside them.

            The pinned number below moved with the markup, from the manager control-text scale
            to the shared form rung's own 12.5px. (No backticks in here: this fixture is a
            JavaScript template literal.)
          -->
          <div class="fabricate-picker manager-travel-picker fabricate-select fab-bulk-edit-select">
            <button
              type="button"
              class="fabricate-select-trigger fabricate-select-trigger-form"
              data-m="bulk-select"
              role="combobox"
              aria-haspopup="listbox"
              aria-expanded="false"
              aria-label="Category"
            ><span class="manager-travel-picker-value fabricate-select-value">Leave unchanged</span><i class="fas fa-chevron-down" aria-hidden="true"></i></button>
          </div>
          <p class="fab-bulk-edit-subhint" data-m="bulk-subhint">Enabling is gated by the activation check, so a refused recipe is left switched off.</p>
          <!-- Both segmented axes are full-width tracks under a full-width select. -->
          <div class="manager-segmented is-fill" role="radiogroup" aria-label="Status">
            <label class="manager-segment is-active">
              <input type="radio" class="manager-segment-input" checked>
              <span class="manager-segment-label" data-m="bulk-segment-label">Unchanged</span>
            </label>
          </div>
          <p class="manager-callout is-warning" data-callout-tone="warning"><i class="fas fa-triangle-exclamation"></i><span data-m="bulk-callout">At least 2 of 3 selected recipes can't be enabled yet and will stay off.</span></p>
          <div class="fab-bulk-edit-label-row">
            <p class="fab-bulk-edit-label">Books &amp; scrolls</p>
            <span class="fab-bulk-edit-hint" data-m="bulk-hint">2 changes staged</span>
          </div>
          <!--
            The book axis is a SEARCH AND PICK control (issue 1010), so three surfaces
            carry type here where the retired chip run carried one: the picker's two-line
            option row, the pick card that replaces the trigger, and the staged list that
            accumulates below it. All three are new roles the Component Studio's panel does
            not render, so none of them has a committed number there.
          -->
          <div class="fabricate-picker-popover manager-travel-popover">
            <button type="button" class="manager-travel-option">
              <span class="manager-travel-option-lines">
                <span class="manager-travel-option-name">Alchemist Primer</span>
                <span class="manager-travel-option-meta" data-m="bulk-book-option-meta">Recipe book · holds 2 of 3 selected</span>
              </span>
            </button>
          </div>
          <div class="fab-bulk-book-pick">
            <div class="fab-bulk-book-pick-head">
              <span class="fab-bulk-book-pick-art"><i class="fas fa-book"></i></span>
              <span class="fab-bulk-book-pick-copy">
                <strong class="fab-bulk-book-pick-name" data-m="bulk-book-name">Alchemist Primer</strong>
                <span class="fab-bulk-book-pick-meta" data-m="bulk-book-meta">Recipe book · holds 2 of 3 selected</span>
              </span>
              <button type="button" class="fab-bulk-book-pick-clear"><i class="fas fa-xmark"></i></button>
            </div>
            <div class="fab-bulk-book-pick-actions">
              <button type="button" class="fab-bulk-book-op is-add" data-m="bulk-book-op"><i class="fas fa-plus"></i>Add 1</button>
              <button type="button" class="fab-bulk-book-op is-remove">Remove 2</button>
            </div>
          </div>
          <ul class="fab-bulk-book-staged">
            <li class="fab-bulk-book-staged-row is-add">
              <span class="fab-bulk-book-staged-op" data-m="bulk-book-staged-op"><i class="fas fa-plus"></i>Add</span>
              <span class="fab-bulk-book-staged-copy">
                <span class="fab-bulk-book-staged-name" data-m="bulk-book-staged-name">Forge Manual</span>
                <span class="fab-bulk-book-staged-count" data-m="bulk-book-staged-count">3 recipes</span>
              </span>
              <button type="button" class="fab-bulk-book-unstage"><i class="fas fa-xmark"></i></button>
            </li>
          </ul>
          <!-- Apply is wrapped in its sticky dock (issue 1015). The wrapper is part of the
               shipped markup, so it is mirrored here: a fixture that kept Apply as a direct
               child of the panel would go on measuring a box the product no longer renders. -->
          <div class="fab-bulk-edit-dock">
            <!-- Carrying the primitive's class list since issue 1118 converted BulkEditPanelShell.
                 The marking and the re-chain landed in ONE commit, and had to: while the
                 scoped .fab-bulk-edit-apply rule was (0,2,0), the primitive's (0,3,0) control
                 would have handed this box 34px/0.72rem while the shipped control had not
                 moved. That rule now names .fabricate-button.fabricate-button and compiles to
                 (0,4,0), so the box is the same box it always was. -->
            <button type="button" class="fabricate-button fab-bulk-edit-apply" data-m="bulk-apply"><i class="fas fa-check-double"></i><span>Apply to 3 recipes</span></button>
          </div>
        </section>
      </div>
    </section>
  </div>`;

// The chip owns its appearance in `Chip.svelte`'s scoped block (issue 883).
const SCOPED_COMPONENTS = [
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  'src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte',
  'src/ui/svelte/apps/manager/BulkEditPanelShell.svelte',
  'src/ui/svelte/apps/manager/InspectorPanel.svelte',
  'src/ui/svelte/apps/manager/BulkEditSection.svelte',
  // `BulkEditSelect.svelte` is NOT here any more (issue 1504).
  'src/ui/svelte/apps/manager/recipes/RecipeBulkEditPanel.svelte',
].map((componentPath) => scopedComponentCss(resolve(repoRoot, componentPath)));

// The contract classes are DERIVED from each component's own emitted CSS rather than
// hand-listed beside it: renaming a scoped class would otherwise leave its role unstamped,
// and the failure would read as a size change rather than as a stale fixture.
const SCOPED_FIXTURE = SCOPED_COMPONENTS.reduce((markup, { css, hashClass }) => {
  const contractClasses = new Set(
    [...css.matchAll(new RegExp(`\\.([\\w-]+)\\.${hashClass}\\b`, 'g'))].map(([, name]) => name)
  );
  let stamped = markup;
  for (const contractClass of contractClasses) {
    stamped = withScopeHash(stamped, contractClass, hashClass);
  }
  return stamped;
}, FIXTURE);
const SCOPED_CSS = SCOPED_COMPONENTS.map((component) => component.css).join('\n');

function page() {
  return `<!doctype html><html><head><meta charset="utf-8">
    <style>${foundryCss}</style><style>${fabricateCss}</style><style>${SCOPED_CSS}</style>
    <style>:root{--font-primary:Arial,sans-serif}</style></head>
    <body class="game">${SCOPED_FIXTURE}</body></html>`;
}

// px at the 16px root: rem * 16.
const EXPECTED = {
  title: 22, // 1.375rem — the page header specimen's title (issue 2257 D2)
  subtitle: 12,
  'header-button': 11.52, // 0.72rem
  'tab-label': 12.5,
  'tab-count': 10.5,
  'tab-badge': 10, // Chip's inspector density (issue 2464)
  'nav-label': 12.5, // the labelled row's 12.5px rung (bleed fix: was inheriting 14)
  'nav-count': 10, // 0.625rem
  // 11px, NOT the 0.7rem (11.2px) this row committed before issue 1118 — a real change, and
  // the one number in this file that moved. It used to come from a CONTAINER rule,
  // `.manager-recipe-ingredient-set-add .fabricate-button`, which existed because the dashed
  // adds "inherit the ambient ~1rem" and so each recipe container had to state a size for
  // them. That group is RETIRED: the `is-dashed` role states 11px itself now, on every screen
  // and for the `SearchablePopover` triggers among them, so the bleed it defended against
  // cannot happen. Keeping it would have left this button at 11.2px and the popover trigger in
  // the same row at 11px — two treatments for one verb, in one row, which is the defect the
  // reconciliation exists to remove.
  'dashed-add': 11,
  muted: 10.24, // 0.64rem — recipe-view-scoped
  // ── The FLAT result row's name (issue 1516): the requirement row's pill, at the same size as
  // a stage row's name below. If these ever diverge, the sharing broke.
  // The requirement row's PLATE (issue 1373, maintainer round 5). It was a 30px tinted tile
  // whose glyph read at 0.82rem; `proto:2247` and premium's `RewardRow` both draw a neutral
  // 28px tile at 12px carrying the kind's tinted glyph, so the tile shrank by a rung and its
  // mark with it. It no longer shares a number with the pickers below, and that is the change
  // rather than a drift: a plate is a MARK and a picker trigger is a control naming a thing.
  'option-lead': 12, // 0.75rem — the neutral plate's type-tinted glyph
  'flat-picker-name': 11.52, // 0.72rem — the requirement row pill's name
  'or-trigger': 11, // the specimen dashed button's 11px (ruled 2026-10-18, issue 2515)
  'option-remove-glyph': 9, // the remove's explicit 9px glyph, not Foundry's 14 (same ruling)
  // ── The progressive stage row (issue 676). Every number below is the one the salvage
  // stage row already commits in component-studio-font-size.test.js: the two rows are
  // the same surface and SHARE their CSS rules, so a divergence here means the sharing
  // broke, not that this row wants its own scale.
  'stage-grip': 14, // 14px — the shared ordered list's grip glyph, at the specimen's figure (issue 1512)
  'stage-ordinal': 10, // 10px mono — the list's ordinal badge, at the specimen's figure
  'stage-picker-name': 11.52, // 0.72rem — the same pill on a stage row
  'stage-dc': 13, // 0.8125rem mono 700 — shared read-only DC
  'stage-edit': 13, // 0.8125rem — deliberately identical to stage-dc, as on salvage
  'stage-move': 9, // 9px — the list's rocker chevron glyph
  // ── The Validation tab's aggregate header (issue 676). Every value is the one the
  // deleted RecipeContextRail committed for the same roles; the rehome changed the
  // layout, not the type scale.
  'summary-medallion': 21.6, // 1.35rem — the 52px status medallion's glyph
  'summary-title': 15, // 0.9375rem serif 600
  // The validation row's title and its detail, at the specimen's 12px and 10.5px (issue 3037). The
  // detail row also carries `.manager-muted`, so it proves the nested rule beats the recipe-edit scope.
  'val-title': 12, // 0.75rem 600
  'val-detail': 10.5, // 0.656rem
  'summary-sub': 11.52, // 0.72rem
  'count-label': 12.48, // 0.78rem — the count row
  'count-value': 12.48, // 0.78rem mono 700 — inherits the count row's size
  // ── The browser's multi-select row (issue 1010). One scale for the whole row: the box's
  // caption, the count readout and the two text actions are peers, and a row that sized
  // them differently would read as three registers stacked in one bar. Every number here
  // is the one component-studio-font-size.test.js already commits for the SAME shared
  // primitive — the two studios render one toolbar, so a divergence means the sharing broke.
  'bulk-select-all': 10.88, // 0.68rem
  'bulk-selected-count': 10.88, // 0.68rem — accent, but the SAME size
  'bulk-results-link': 10.88,
  'bulk-clear': 10.88,
  // ── The BULK EDIT panel. Same rule: these are the shared chrome's committed numbers.
  // It replaces the recipe browser inspector in the same rail, so its micro-label matches
  // that inspector's section label exactly and its hero sits just under the inspector's
  // stat value — the swap must not re-type the rail.
  'bulk-eyebrow': 9.28, // 0.58rem — the rail micro-label scale, in accent
  'bulk-clear-selection': 9.92, // 0.62rem
  'bulk-hero-title': 14.72, // 0.92rem serif
  'bulk-hero-hint': 9.92, // 0.62rem
  'bulk-label': 9.28, // 0.58rem — the section micro-label
  'bulk-hint': 9.28, // 0.58rem — the INLINE aside, on its label's baseline
  'bulk-subhint': 9.92, // 0.62rem — a STANDING SENTENCE, a step up from the inline hint
  // 12.5px, the shared `<Select>` `form` rung, and a REAL change (issue 1504). It was 11.52 —
  // the manager control-text scale the retired native `<select>` took from its own scoped block.
  // The staged axis is a FORM control in a 300px rail of full-width fields, and the shared
  // primitive's form rung is 38px / radius 9 / 12.5px / weight 500. The literal is written here
  // because the rung is: the family may not read `--fab-manager-recipe-control-font`, which is
  // declared only under `.fabricate-manager`.
  'bulk-select': 12.5,
  // ── The two roles the recipe panel adds to that chrome. Both are shipped primitives the
  // Component Studio's panel does not render, so neither has a committed number there.
  //
  // THE SEGMENTS STAY AT 11.52, AND THE EQUALITY THAT JUSTIFIED THEM IS NOW A DIVERGENCE
  // (issue 1504). This comment used to read "the segment reads at the SAME control-text scale
  // as the select it sits under, which is the point of a full-width track: the axis reads as
  // one control, not two registers" — and that reason is spent, because the select above it
  // moved and these did not. The divergence is deliberate rather than a leftover: the staged
  // axis is now a FORM control drawn by a shared primitive whose form rung states its own type,
  // while `SegmentedControl.svelte` writes an independent `font-size: 0.72rem` on the manager's
  // control-text scale and `RecipeBulkEditPanel.svelte` renders two of these tracks directly
  // beneath the converted select. Equalising them would mean either dragging the shared rung
  // down to one caller's neighbour or re-typing a primitive nine other surfaces render. Issue
  // 2257 ruled on the Select that the 34px `toolbar` rung is kept (D8), so the ORDERING is
  // asserted below rather than only described here, and a later edit cannot quietly put them
  // back on one number and call it tidying.
  'bulk-segment-label': 11.52, // 0.72rem — SegmentedControl's own, not the select's
  // 11.5px, the design system's own callout specimen, and a REAL change (issue 1505). It was
  // 11.2 — the 0.7rem the shared strip carried while it drew the "taller treatment". The
  // component converged onto `library.html`'s `.k-callout` specimen, whose body is 11.5px / 1.6 / `--fab-text-muted`
  // over the surface fill, so the literal is written here because the specimen writes one.
  'bulk-callout': 11.5,
  // ── The book axis's search-and-pick control (issue 1010), which replaced the tri-state
  // chip run this gate used to pin at the one chip scale. Three surfaces, three registers,
  // and the ordering between them is the design: the picked book's NAME is the loudest
  // thing in the section (it is the subject), its membership sentence reads at the panel's
  // standing-sentence scale, and a staged row is quieter than the card that produced it
  // because it is a record rather than a control.
  'bulk-book-option-meta': 9.92, // 0.62rem — the picker option's second line
  'bulk-book-name': 13.12, // 0.82rem — the picked book, the section's subject
  'bulk-book-meta': 9.92, // 0.62rem — its membership against the selection
  'bulk-book-op': 10.88, // 0.68rem — Add / Remove, the toolbar action scale
  'bulk-book-staged-op': 9.28, // 0.58rem — an uppercase micro-label, as section headings are
  'bulk-book-staged-name': 10.88, // 0.68rem
  'bulk-book-staged-count': 9.28, // 0.58rem
  // 0.78rem, matching the browser inspector's primary button — the button this one SWAPS
  // PLACES with in the rail's bottom slot.
  'bulk-apply': 12.48,
  'bleed-baseline': 14, // Foundry app base (bare control)
};

test('recipe studio font-sizes match the prototype scale under real Foundry core CSS', async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await p.setContent(page(), { waitUntil: 'load' });

    const rootPx = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    assert.equal(rootPx, 16, 'html root font-size is the 16px rem anchor');

    const measured = await p.evaluate(() => {
      const out = {};
      document.querySelectorAll('[data-m]').forEach((el) => {
        out[el.getAttribute('data-m')] = parseFloat(getComputedStyle(el).fontSize);
      });
      return out;
    });

    for (const [key, expected] of Object.entries(EXPECTED)) {
      assert.ok(
        Math.abs(measured[key] - expected) < 0.1,
        `${key}: computed ${measured[key]}px should be ~${expected}px`
      );
    }

    // The bleed contract: the bare control proves Foundry's 14px base is in play.
    assert.equal(measured['bleed-baseline'], 14, 'bare <input> inherits the Foundry 14px app base');
    assert.notEqual(measured['nav-label'], 14, 'nav label must not bleed to the Foundry base');

    // And every OTHER role, generally (issue 1010). This is what turns a stale fixture
    // class or an unpaired scoped component into a failure rather than a plausible-looking
    // number: a rule that stopped applying lands the role on Foundry's app base.
    // The grip is the one studio role whose declared figure IS 14px: the specimen draws its
    // grip at 14 and the list's rocker and ordinal ship in px (issue 1512), so the guard cannot
    // tell the rule from the base here and the pin above carries it instead.
    for (const [role, px] of Object.entries(measured)) {
      if (role === 'bleed-baseline' || role === 'stage-grip') continue;
      assert.notEqual(
        px,
        14,
        `${role} is at the Foundry 14px app base — its rule stopped applying`
      );
    }

    // The flat and stage result rows name their component through one pill (issue 1516).
    assert.equal(
      measured['flat-picker-name'],
      measured['stage-picker-name'],
      'the flat and progressive result names share a rule, so they share a size'
    );

    // The bulk panel's staged select and the segmented track beneath it are DELIBERATELY
    // UNEQUAL (issue 1504), which is the opposite polarity of the pair above and is written in
    // the same shape for that reason. Both roles are already constant-pinned in `EXPECTED` and
    // checked by the loop, so a move of either number already reds; what this adds is the
    // ORDER and its reason. Before this change the two were equal, and the comment beside
    // `bulk-segment-label` justified the segment's number BY that equality — so re-flattening
    // them is exactly the edit a later author would make while believing they were restoring an
    // invariant. This is what tells them they are not.
    assert.ok(
      measured['bulk-select'] > measured['bulk-segment-label'],
      'the staged select must read LARGER than the segmented track beneath it: the select is a ' +
        "shared <Select> on the form rung's own 12.5px, while the segments keep " +
        'SegmentedControl’s independent 0.72rem on the manager control-text scale. Equal ' +
        'numbers here mean one of the two was dragged onto the other — see the note beside ' +
        '`bulk-segment-label`. Issue 2257 ruled that `Select` keeps its rungs, the 34px ' +
        '`toolbar` rung included, so neither is collapsed onto the other. Measured: select ' +
        `${measured['bulk-select']}px, segment ` +
        `${measured['bulk-segment-label']}px.`
    );
  } finally {
    await browser.close();
  }
});
