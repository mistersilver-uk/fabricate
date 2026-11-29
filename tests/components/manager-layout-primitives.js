/**
 * App shell, rail, titlebar, empty state, callout, card and chip layout, measured in a real browser (issue 1670).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { scopedComponentCss, withScopeHash } from '../helpers/scoped-component-css.js';
import { declaration, splitTopLevel, topLevelRules } from '../helpers/fullWidthRoute.js';
import { openLayoutContext } from '../helpers/layout-harness.js';

import {
  blockFor,
  blockIn,
  chipStyles,
  css,
  managerButtonClassesFor,
  managerComponentDir,
  readWorkspaceGrid,
  withoutComments,
  compareStrings,
} from './manager-layout-shared.js';
import {
  ANCESTOR_CONTEXT_FLOOR,
  DISABLED_CONTEXTS,
  DISABLED_ROLE_PROBES,
  REQUIRED_DISABLED_CONTEXTS,
  UNMATERIALIZABLE_CONTEXTS,
  calloutPath,
  calloutStyles,
  disabledProbeMarkup,
  emptyStateStyles,
  iconFactRowStyles,
  readShortWindowRailGeometry,
  readTitleBarGeometry,
  stackedBodyRule,
} from './manager-layout-primitives-fixtures.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('manager root defines a scoped responsive app container', () => {
  const block = blockFor('.fabricate-manager');

  assert.ok(block.includes('container-type: inline-size;'), 'manager should use container queries');
  assert.ok(
    block.includes('container-name: fabricate-manager fabricate-option-host;'),
    'manager should name its container'
  );
  assert.ok(block.includes('isolation: isolate;'), 'manager should isolate its shell');
  assert.ok(block.includes('height: 100%;'), 'manager should fill the ApplicationV2 body');
  // `clip`, deliberately, and NOT `hidden`.
  assert.ok(block.includes('overflow: clip;'), 'manager shell should own overflow');
});

test('Fabricate app shells suppress host click focus outlines while preserving keyboard focus', () => {
  // ONE PAIR, at the module root (issue 1501). The `.fabricate-app` pair and the byte-identical
  // `.fabricate-manager` pair this test used to read separately are collapsed onto `.fabricate`,
  // the class every Fabricate application root emits, at the same (0,2,1) rank and at the app
  // pair's earlier position. Both areas are covered by this one block because `.fabricate` is
  // the player app's own root and the manager `<div>`'s ancestor.
  const moduleFocusBlock = blockFor(
    '.fabricate a:focus,\n.fabricate button:focus,\n.fabricate input:focus,\n.fabricate textarea:focus,\n.fabricate [tabindex]:focus'
  );
  const moduleFocusVisibleBlock = blockFor(
    '.fabricate a:focus-visible,\n.fabricate button:focus-visible,\n.fabricate input:focus-visible,\n.fabricate textarea:focus-visible,\n.fabricate [tabindex]:focus-visible'
  );

  assert.ok(
    moduleFocusBlock.includes('outline: none;') && moduleFocusBlock.includes('box-shadow: none;'),
    'module-rooted controls should clear host click focus outlines'
  );
  assert.ok(
    moduleFocusVisibleBlock.includes('outline: 2px solid var(--fab-accent);'),
    'module-rooted keyboard focus should remain visible'
  );
  assert.equal(
    css.includes('.fabricate-app button:focus,'),
    false,
    'the app-area copy of the reset is collapsed into the module-rooted pair, not left beside it'
  );
  assert.equal(
    css.includes('.fabricate-manager a:focus,'),
    false,
    'and so is the manager copy — two roots restating one pair is the duplication 1501 ends'
  );

  // THE TWO HALVES ARE A PAIR AND MUST NAME THE SAME ELEMENTS (issue 1118). The suppressing
  // half strips whatever ring Foundry's core or the browser draws; the supplying half puts
  // Fabricate's own back on keyboard focus. An element in the first list and not the second gets
  // NO ring at all, which is what a focused manager `textarea` did, and an element in neither
  // keeps the host's, which is what the twelve anchor manager buttons did. Both were live and
  // both were invisible to the two blocks read above, because each of those only asks whether
  // its own block declares an outline.
  const elementsIn = (prelude) => [
    ...new Set(
      [...prelude.matchAll(/\.fabricate(?:-\w+)?\s+([a-z]+|\[tabindex])(?=:)/g)].map(
        ([, one]) => one
      )
    ),
  ];
  for (const [area, suppressing, supplying] of [
    ['module root', moduleFocusBlock, moduleFocusVisibleBlock],
  ]) {
    const suppressed = elementsIn(suppressing).sort(compareStrings);
    // NON-EMPTY, asserted rather than assumed, for the reason the note above gives.
    assert.deepEqual(
      suppressed,
      ['[tabindex]', 'a', 'button', 'input', 'textarea'],
      `the ${area}'s :focus list must name the five element targets the pair is written for — ` +
        '`select` left with the last native select a template rendered (issue 1777) — or the ' +
        'comparison below is between two empty lists'
    );
    assert.deepEqual(
      elementsIn(supplying).sort(compareStrings),
      suppressed,
      `the ${area}'s focus-visible list must name exactly the elements its :focus list ` +
        'suppresses, or one element type is stripped of a ring and given none'
    );
  }
});

test('Fabricate app shell suppresses the host outline on the selected-tab state class', () => {
  // Core's `button.active` carries the same orange outline + glow as `button:focus`,
  // so the selected nav-rail button keeps a Foundry ring once focus leaves it. The
  // :focus reset above only masks it while the button is focused.
  const shellActiveBlock = blockFor(
    '.fabricate-app button.active,\n.fabricate-app a.button.active'
  );

  assert.ok(
    shellActiveBlock.includes('outline: none;') && shellActiveBlock.includes('box-shadow: none;'),
    'selected shell buttons should clear the host active outline and glow'
  );
});

test('manager body starts as a three-region grid and stacks at narrow width', () => {
  const bodyBlock = blockFor('.fabricate-manager .manager-body');

  assert.ok(
    bodyBlock.includes('grid-template-columns: 220px minmax(0, 1fr) 300px;'),
    'normal manager layout should have rail, main region, and inspector'
  );
  assert.ok(
    css.includes('@container fabricate-manager (max-width: 1120px)'),
    'manager should stack before the center table becomes unreadable'
  );
  assert.ok(
    css.includes('@container fabricate-manager (max-width: 680px)'),
    'manager should define a narrow container query'
  );
  assert.ok(
    css.includes('grid-template-columns: 1fr;'),
    'narrow manager layout should stack to one column'
  );
  assert.ok(
    css.includes('grid-template-columns: minmax(0, 1.55fr) minmax(92px, 0.42fr) 72px 118px;'),
    'normal systems table should use compact System, Resolution, Status, and Actions columns'
  );
  assert.ok(
    css.includes('min-width: 0;'),
    'manager table rows should avoid forcing default-width horizontal overflow'
  );
  const mediumQuery = css.slice(css.indexOf('@container fabricate-manager (max-width: 1120px)'));
  assert.ok(
    mediumQuery.includes('.fabricate-manager .manager-table-head') &&
      mediumQuery.includes('display: none;'),
    'medium manager layout should switch rows to stacked cards before row actions become hidden'
  );
});

// The rail's crafting-system card SELECTS (issue 643). It used to be a fixed 64px box
// holding the system's name and an icon-only button, with no way to switch system from
// the rail at all — so the card is now a micro-label, the shared `<Select>` over every
// system (issue 1777), and a text back link out to the system library.
test('the rail crafting-system card selects a system and links back to the library', () => {
  const scopeBlock = blockFor('.fabricate-manager .manager-scope-card');
  const selectBlock = blockFor(
    '.fabricate-manager .manager-scope-select .fabricate-select-trigger'
  );
  const returnBlock = blockFor('.fabricate-manager .manager-scope-return');
  const returnFocusBlock = blockFor(
    '.fabricate-manager .manager-scope-return:hover,\n.fabricate-manager .manager-scope-return:focus-visible'
  );
  // The manager's keyboard ring is the module-rooted pair's supplying half (issue 1501).
  const focusBlock = blockFor(
    '.fabricate a:focus-visible,\n.fabricate button:focus-visible,\n.fabricate input:focus-visible,\n.fabricate textarea:focus-visible,\n.fabricate [tabindex]:focus-visible'
  );

  assert.ok(
    scopeBlock.includes('display: grid;'),
    'the card stacks its label, select and back link'
  );
  assert.ok(
    scopeBlock.includes('grid-template-columns: minmax(0, 1fr);'),
    'the card is one column, not name + icon button'
  );
  assert.equal(
    scopeBlock.includes('height: 64px;'),
    false,
    'a select cannot be clamped into the old fixed-height box'
  );
  assert.ok(
    scopeBlock.includes('white-space: normal;'),
    'scope card should not inherit host nowrap rules'
  );
  assert.ok(
    scopeBlock.includes('overflow: hidden;'),
    'scope card should prevent long names from affecting nav layout'
  );
  // NO BOX (issue 1373). The reference's rail is a flat run — its section label.
  assert.equal(
    scopeBlock.includes('border: 1px solid var(--fab-border-strong);'),
    false,
    'the scope block draws no card edge: the reference rail is a flat run of rows'
  );
  assert.equal(
    scopeBlock.includes('background: var(--fab-bg-2);'),
    false,
    'and no card fill either — half of the treatment reads as neither'
  );

  // The system's name is set in the display face wherever it is named.
  assert.ok(
    selectBlock.includes('font-family: var(--fab-font-serif);'),
    'the selected system name keeps the display face'
  );
  assert.ok(selectBlock.includes('width: 100%;'), 'the trigger takes the card width');
  assert.ok(
    selectBlock.includes('min-height: 34px;'),
    'the trigger stands at the `toolbar` rung’s 34px'
  );
  assert.ok(
    selectBlock.includes('border-radius: 9px;'),
    'the trigger takes the 34px band’s 9px corner, not the `inline` rung’s 7'
  );
  assert.ok(
    blockFor('.fabricate-select-value').includes('text-overflow: ellipsis;'),
    'a long system name ellipsises rather than reflowing the nav'
  );
  assert.equal(
    css.includes('.fabricate-manager .manager-scope-name'),
    false,
    'the retired static name span should be gone, not merely unused'
  );

  // The back link is a text link inside the card, not a 28px icon button beside a name.
  assert.ok(
    returnBlock.includes('color: var(--fab-text-muted);'),
    'the back link reads as quiet navigation, not an action'
  );
  assert.ok(returnBlock.includes('border: 0;'), 'the back link is a link, not a bordered button');
  assert.ok(
    returnBlock.includes('text-overflow: ellipsis;') || returnBlock.includes('min-width: 0;'),
    'the back link may shrink'
  );
  assert.ok(
    returnFocusBlock.includes('background: var(--fab-surface-raised);'),
    'the back link keeps a manager-styled hover'
  );
  assert.ok(
    focusBlock.includes('outline: 2px solid var(--fab-accent);'),
    'manager focus should remain visible'
  );
  assert.equal(
    scopeBlock.includes('orange'),
    false,
    'scope card should not use orange focus styling'
  );
  assert.equal(scopeBlock.includes('red'), false, 'scope card should not use red focus styling');
});

test('manager nav buttons clear host mouse focus and keep green keyboard focus', () => {
  const navFocusBlock = blockFor('.fabricate-nav .manager-nav-button:focus');
  const activeNavFocusBlock = blockFor('.fabricate-nav .manager-nav-button.is-active:focus');
  const navFocusVisibleBlock = blockFor('.fabricate-nav .manager-nav-button:focus-visible');

  assert.ok(
    navFocusBlock.includes('outline: none;'),
    'mouse focus on nav buttons should not inherit the host outline'
  );
  assert.ok(
    navFocusBlock.includes('box-shadow: none;'),
    'mouse focus on nav buttons should not inherit the host orange focus shadow'
  );
  assert.ok(activeNavFocusBlock.includes('box-shadow: none;'), 'active nav focus stays neutral');
  assert.ok(
    navFocusVisibleBlock.includes('outline: 2px solid var(--fab-accent);'),
    'keyboard focus on nav buttons should use the manager accent'
  );
  assert.equal(navFocusBlock.includes('orange'), false, 'nav focus should not use orange');
  assert.equal(
    navFocusVisibleBlock.includes('orange'),
    false,
    'nav keyboard focus should not use orange'
  );
});

test('manager inspector count labels wrap without truncation', () => {
  const factBlock = blockFor('.fabricate-manager .manager-fact');
  const factLineBlock = blockFor('.fabricate-manager .manager-fact-line');
  const factLeadingBlock = blockFor('.fabricate-manager .manager-fact-leading');
  const featureListBlock = blockFor('.fabricate-manager .manager-feature-list');
  const conditionShortcutListBlock = blockFor(
    '.fabricate-manager .manager-condition-shortcut-list'
  );
  const conditionShortcutLabelBlock = blockFor(
    '.fabricate-manager .manager-condition-shortcut-label'
  );
  const conditionShortcutSelectBlock = blockFor(
    '.fabricate-manager .manager-condition-shortcut .fabricate-select-trigger'
  );

  assert.ok(
    css.includes('grid-template-columns: repeat(2, minmax(0, 1fr));'),
    'count facts should use a two-column inspector grid'
  );
  assert.ok(
    factBlock.includes('display: block;'),
    'count facts should render one phrase instead of wrapping separate flex children'
  );
  assert.ok(
    !factBlock.includes('display: flex;'),
    'count facts should not split values and labels into separate flex items'
  );
  assert.ok(
    factLineBlock.includes('display: inline;'),
    'count facts should keep value and label in normal inline text flow'
  );
  assert.ok(
    factLeadingBlock.includes('white-space: nowrap;'),
    'count facts should keep the value and first label word together'
  );
  assert.ok(
    !factBlock.includes('white-space: nowrap;'),
    'count fact cards should not force single-line labels'
  );
  assert.ok(
    factLineBlock.includes('overflow-wrap: break-word;'),
    'count fact text should wrap at word boundaries with long-word fallback'
  );
  assert.ok(
    !factLineBlock.includes('overflow: hidden;'),
    'count fact text should not clip full labels'
  );
  assert.ok(
    !factLineBlock.includes('text-overflow: ellipsis;'),
    'count fact text should not ellipsize full labels'
  );
  assert.ok(
    !factLineBlock.includes('overflow-wrap: anywhere;'),
    'count facts should not allow character-level wrapping'
  );
  assert.ok(
    css.includes('.fabricate-manager .manager-fact.is-off'),
    'disabled count facts should span the count grid'
  );
  assert.ok(
    css.includes('grid-column: 1 / -1;'),
    'disabled count facts should have enough width for label-first text'
  );
  assert.ok(
    css.includes('.fabricate-manager .manager-fact strong.is-disabled'),
    'disabled count values should preserve emphasis'
  );
  assert.ok(
    featureListBlock.includes('align-items: flex-start;'),
    'feature pills should align to the top of the card'
  );
  assert.ok(
    featureListBlock.includes('place-content: flex-start flex-start;'),
    'feature pills should align to the top-left of the card'
  );
  assert.ok(
    conditionShortcutListBlock.includes('grid-template-columns: minmax(0, 1fr);'),
    'condition shortcut card should keep compact one-column inspector controls'
  );
  assert.ok(
    conditionShortcutListBlock.includes('gap: var(--fab-space-2);'),
    'condition shortcut controls should have stable spacing'
  );
  assert.ok(
    conditionShortcutLabelBlock.includes('display: inline-flex;'),
    'condition shortcut labels should align icons and text'
  );
  assert.ok(
    conditionShortcutSelectBlock.includes('width: 100%;') &&
      !conditionShortcutSelectBlock.includes('height'),
    'condition shortcut selects fill the field at the form rung, with no retired 36px pin'
  );
});

test('manager empty states use refined heading and setup-panel styling', () => {
  // Read from the PRIMITIVE, not the global sheet (issue 785).
  const emptyPanelBlock = blockIn(emptyStateStyles, '.manager-empty');
  const emptyIconBlock = blockIn(emptyStateStyles, '.manager-empty > div > i');
  const emptyHeadingBlock = blockIn(emptyStateStyles, '.manager-empty h3');
  const emptyBodyBlock = blockIn(emptyStateStyles, '.manager-empty p');
  const emptyCompactIconBlock = blockIn(emptyStateStyles, '.manager-empty.is-compact > div > i');
  const setupCardBlock = blockFor('.fabricate-manager .manager-setup-card');
  const setupHeaderBlock = blockFor('.fabricate-manager .manager-setup-card-header');
  const setupListBlock = blockFor('.fabricate-manager .manager-setup-list');
  const setupLinksBlock = blockFor('.fabricate-manager .manager-setup-links');

  // Matched to the reference prototype.
  assert.ok(
    emptyPanelBlock.includes('border: 1px dashed var(--fab-border-strong);') &&
      emptyPanelBlock.includes('border-radius: 11px;'),
    'the no-state panel should be a rounded 1px dashed panel on the strong border'
  );
  // A shared primitive must be portable across app areas. `--fab-manager-*` is the prefix
  // for an AREA-SCOPED custom property, declared inside `.fabricate-manager` only, so
  // referencing it makes the declaration invalid at computed-value time anywhere else
  // (`.fabricate-app`, `.fabricate-interactables-manager`) and the
  // value silently falls back to inheritance. Nothing fails; it just looks wrong, and the
  // trigger is the reuse the primitive exists to enable. Theme-root tokens (`:root` + all
  // seven theme blocks) resolve everywhere.
  for (const [name, styles] of Object.entries({
    EmptyState: emptyStateStyles,
    Callout: calloutStyles,
    IconFactRow: iconFactRowStyles,
    Chip: chipStyles,
  })) {
    assert.equal(
      /--fab-manager-/.test(styles),
      false,
      `${name} must reference theme-root tokens, not .fabricate-manager-scoped properties`
    );
  }
  assert.ok(
    !emptyPanelBlock.includes('min-height:'),
    'panel height should be padding-driven as in the prototype, not floored'
  );
  assert.ok(!emptyPanelBlock.includes('background:'), 'the prototype panel carries no fill');
  assert.ok(
    emptyIconBlock.includes('font-size: 15px;') &&
      emptyIconBlock.includes('color: var(--fab-text-secondary);') &&
      emptyIconBlock.includes('background: var(--fab-bg-3);'),
    'the glyph should be the specimen 15px secondary icon on a bg-3 rounded tile'
  );
  // A per-icon OR per-screen size exception would reintroduce the inconsistency the
  // primitive exists to remove, so every empty state shares one tile and type scale. The
  // global sheet is checked too: it may only carry LAYOUT-CONTEXT rules for the panel, and
  // a `font-size` reaching it through an ancestor is how the Tool Studio inspector once
  // grew a 2rem glyph and a 1.2rem title of its own (issue 785).
  assert.equal(
    css.includes('.manager-empty > div > i.fa-layer-group'),
    false,
    'no empty-state icon should carry its own size exception'
  );
  for (const [selector, block] of Object.entries({
    '.fabricate-manager .manager-task-required-tools-scroll > .manager-empty': blockFor(
      '.fabricate-manager .manager-task-required-tools-scroll > .manager-empty'
    ),
    '.fabricate-manager .manager-recipe-tab-empty': blockFor(
      '.fabricate-manager .manager-recipe-tab-empty'
    ),
    '.fabricate-manager .manager-vocabulary-empty-panel': blockFor(
      '.fabricate-manager .manager-vocabulary-empty-panel'
    ),
  })) {
    assert.ok(block, `${selector} should still carry its layout-context rule`);
    assert.equal(
      /font-size|font-family|font-weight|border-radius|border:|background:/.test(block),
      false,
      `${selector} may place the shared panel, never restyle it`
    );
  }
  assert.ok(
    emptyHeadingBlock.includes('font-weight: 600;') &&
      emptyHeadingBlock.includes('font-size: 15px;') &&
      emptyHeadingBlock.includes('font-family: var(--fab-font-serif);'),
    'the title should be the specimen 15px/600 serif'
  );
  assert.ok(
    emptyBodyBlock.includes('font-size: 10.5px;') && emptyBodyBlock.includes('max-width: 34ch;'),
    'the body should be 10.5px and capped at 34ch so it wraps into a readable column'
  );
  // The sidebar/inline scale is the SAME vocabulary, not a second look.
  assert.ok(
    emptyCompactIconBlock.includes('width: 32px;') &&
      emptyCompactIconBlock.includes('font-size: 14px;'),
    'the compact variant should shrink the same tile rather than restyle it'
  );
  assert.ok(
    setupCardBlock.includes('display: grid;'),
    'no-systems inspector setup panel should use compact grid layout'
  );
  assert.ok(
    setupCardBlock.includes('border: 1px solid var(--fab-border);'),
    'setup panel should use manager flat borders'
  );
  assert.ok(
    setupHeaderBlock.includes('grid-template-columns: 38px minmax(0, 1fr);'),
    'setup panel should reserve icon space'
  );
  assert.ok(
    setupListBlock.includes('line-height: 1.35;'),
    'setup tips should stay dense and readable'
  );
  assert.ok(
    setupLinksBlock.includes('flex-wrap: wrap;'),
    'setup links should wrap in narrow inspectors'
  );
});

// Issue 785: the two Knowledge tabs rendered the same standing statement at two sizes —
// a compact 0.66rem info banner on one tab and a taller 0.7rem warning band on the other.
test('the shared callout keeps one shape and lets tone change only its colours', () => {
  const calloutBlock = blockIn(calloutStyles, '.manager-callout');
  const calloutIconBlock = blockIn(
    calloutStyles,
    '.manager-callout > i,\n  .manager-callout-item > i'
  );
  const warningBlock = blockIn(calloutStyles, '.manager-callout.is-warning');
  const warningIconBlock = blockIn(
    calloutStyles,
    '.manager-callout.is-warning > i,\n  .manager-callout.is-warning .manager-callout-item > i,\n' +
      '  .manager-callout.is-warning .manager-callout-title'
  );

  // The specimen's treatment — `library.html`'s `.k-callout` specimen — is the ONLY shape.
  for (const declaration of [
    'padding: var(--fab-space-3);',
    'font-size: 11.5px;',
    'font-weight: 400;',
    'line-height: 1.6;',
    'border-radius: 11px;',
  ]) {
    assert.ok(calloutBlock.includes(declaration), `the callout should declare ${declaration}`);
  }
  assert.ok(
    calloutBlock.includes('border: 1px solid var(--fab-border);') &&
      calloutBlock.includes('background: var(--fab-surface-soft);'),
    'the default tone is NEUTRAL: the surface fill and the ordinary border'
  );
  assert.ok(
    calloutIconBlock.includes('color: var(--fab-text-subtle);'),
    'and its glyph is quiet too — the tint is what a tone spends, so neutral spends none'
  );

  // Tone is a colour concern only.
  assert.ok(
    warningBlock.includes('border-color: var(--fab-warning-border);') &&
      warningBlock.includes('background: var(--fab-warning-soft);'),
    'the warning tone repaints the edge and the fill'
  );
  assert.ok(
    warningIconBlock.includes('color: var(--fab-warning-text);'),
    'the warning tone repaints the glyph — and the title with it, in ONE rule as `.k-notice` does'
  );
  assert.equal(
    /padding|font-size|font-weight|line-height|gap:/.test(warningBlock),
    false,
    'a tone must not change the callout geometry or type scale'
  );
});

// Issue 1505: the widened `Callout` takes an `actions` snippet.
test('the controls nested inside a callout and a notice own their own pointer targets', async () => {
  const calloutScoped = scopedComponentCss(calloutPath);
  const noticeScoped = scopedComponentCss(
    resolve(__dirname, '../../src/ui/svelte/components/Notice.svelte')
  );

  // The rendered shapes, element for element.
  let fixture = `
    <div class="fabricate">
      <main class="fabricate-manager">
        <div class="strip">
          <div role="note" class="manager-callout is-warning">
            <i class="fas fa-link-slash" aria-hidden="true"></i>
            <span class="manager-callout-body"
              ><span class="manager-callout-text">This Tool names no game-world Item. Its identity
              is set on the world Tool, not here, and it cannot be saved until that link is
              restored.</span></span
            >
            <span class="manager-callout-actions"
              ><button
                type="button"
                class="fabricate-button"
                data-probe="callout-action"
                ><i class="fas fa-globe" aria-hidden="true"></i><span>World Tool</span></button
              ></span
            >
          </div>
          <div class="fab-notice is-danger">
            <i class="fas fa-triangle-exclamation" aria-hidden="true"></i>
            <div class="fab-notice-body">
              <div class="fab-notice-title">This recipe cannot be saved</div>
              <div class="fab-notice-detail">Step 2 has no ingredients, and the Critical result set routes to a tier that no longer exists.</div>
              <div class="fab-notice-detail" data-measure="detail-short">One line</div>
              <div class="fab-notice-detail" data-measure="detail-multi">One line
One line</div>
            </div>
            <button type="button" class="fab-notice-button" data-probe="notice-action">Show both</button>
            <button type="button" class="fab-notice-button is-dismiss" data-probe="notice-dismiss"
              aria-label="Dismiss"><i class="fas fa-xmark" aria-hidden="true"></i></button>
          </div>
        </div>
      </main>
    </div>
  `;
  for (const contractClass of [
    'manager-callout',
    'manager-callout-body',
    'manager-callout-text',
    'manager-callout-actions',
  ]) {
    fixture = withScopeHash(fixture, contractClass, calloutScoped.hashClass);
  }
  for (const contractClass of [
    'fab-notice',
    'fab-notice-body',
    'fab-notice-title',
    'fab-notice-detail',
    'fab-notice-button',
  ]) {
    fixture = withScopeHash(fixture, contractClass, noticeScoped.hashClass);
  }

  const context = await openLayoutContext({
    viewport: { width: 900, height: 600 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  try {
    // The scoped blocks come AFTER the global sheet.
    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <style>@layer modules { ${css} }</style>
          <style>${calloutScoped.css}</style>
          <style>${noticeScoped.css}</style>
          <style>
            :root { font-size: 16px; }
            body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
            .fabricate { font-size: 14px; }
            .fas::before { content: "x"; }
            .strip { width: 520px; display: grid; gap: 12px; }
          </style>
        </head>
        <body>${fixture}</body>
      </html>
    `);

    const report = await page.evaluate(() => {
      const probe = (name) => {
        const element = document.querySelector(`[data-probe="${name}"]`);
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return {
          own: hit === element || element.contains(hit),
          tag: hit?.tagName ?? 'none',
          className: String(hit?.className ?? ''),
          width: box.width,
          height: box.height,
        };
      };
      return {
        'callout-action': probe('callout-action'),
        'notice-action': probe('notice-action'),
        'notice-dismiss': probe('notice-dismiss'),
      };
    });

    const [shortHeight, multiHeight] = await page.evaluate(() =>
      ['detail-short', 'detail-multi'].map(
        (name) => document.querySelector(`[data-measure="${name}"]`).getBoundingClientRect().height
      )
    );
    assert.ok(
      multiHeight > shortHeight * 1.5,
      `a notice detail holding a newline renders on two lines (${multiHeight}px against ${shortHeight}px)`
    );

    for (const [name, measured] of Object.entries(report)) {
      assert.ok(
        measured.width > 0 && measured.height > 0,
        `${name}: the nested control collapsed to ${measured.width}x${measured.height} — a flex ` +
          'row whose sibling took the whole line leaves a control that cannot be pressed'
      );
      assert.ok(
        measured.own,
        `${name}: the press at its centre landed on <${measured.tag} ` +
          `class="${measured.className}"> instead of the control itself`
      );
    }
  } finally {
    await context.close();
  }
});

// Issue 3013: the recipe Preview's step chips are `Chip tag="li"` in a flex `ul`, under Foundry's
// `ul li` margin, which spares only the last item and so stretched it taller than the rest.
test('a row of list-item chips keeps one height under the host list margin', async () => {
  const chip = scopedComponentCss(
    resolve(__dirname, '../../src/ui/svelte/components/ChipFrame.svelte')
  );
  const fixture = withScopeHash(
    `<ul class="steps">
      <li class="manager-chip is-neutral is-solid" aria-current="step">1. Rough out the blade</li>
      <li class="manager-chip is-neutral">2. Draw out the edge</li>
      <li class="manager-chip is-neutral">3. Quench</li>
    </ul>`,
    'manager-chip',
    chip.hashClass
  );
  const context = await openLayoutContext({ viewport: { width: 900, height: 300 } });
  const page = await context.newPage();
  try {
    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <head>
          <style>ul li, ol li { margin-bottom: 0.25rem; } ul li:last-child { margin-bottom: 0; }</style>
          <style>${chip.css}</style>
          <style>
            body { margin: 0; font-family: Arial, sans-serif; font-size: 14px; }
            .steps { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; }
          </style>
        </head>
        <body>${fixture}</body>
      </html>
    `);
    const heights = await page.evaluate(() =>
      [...document.querySelectorAll('.steps > li')].map((li) => li.getBoundingClientRect().height)
    );
    assert.equal(heights.length, 3);
    assert.equal(new Set(heights).size, 1, `the chips differ in height: ${heights.join(', ')}`);
  } finally {
    await context.close();
  }
});

// Each item glyph shares the leading glyph's box and, at every tone, its ink (issue 1521).
test('the callout items reuse the leading glyph, and no explainer re-derivation survives', () => {
  const calloutValue = (selector, property) => {
    const block = blockIn(calloutStyles, selector);
    return declaration(block.slice(block.indexOf('{') + 1, block.lastIndexOf('}')), property);
  };
  const glyphBlock = blockIn(calloutStyles, '.manager-callout > i,\n  .manager-callout-item > i');
  assert.ok(
    glyphBlock.includes('width: 13px;') && glyphBlock.includes('color: var(--fab-text-subtle);'),
    "an item glyph is the leading glyph's 13px box in the same neutral ink"
  );
  for (const tone of ['info', 'accent', 'warning', 'success', 'danger']) {
    const toneSelector =
      `.manager-callout.is-${tone} > i,\n  .manager-callout.is-${tone} .manager-callout-item > i,\n` +
      `  .manager-callout.is-${tone} .manager-callout-title`;
    assert.equal(
      calloutValue(toneSelector, 'color'),
      `var(--fab-${tone}-text)`,
      `${tone} inks the item glyphs in its own family`
    );
  }
  assert.equal(calloutValue('.manager-callout-item-lead', 'color'), 'var(--fab-text)');
  assert.equal(calloutValue('.manager-callout-item-lead', 'font-weight'), '600');
  assert.equal(
    calloutValue('.manager-callout-items', 'margin-top'),
    'var(--fab-space-2)',
    'the list sits one step under the body'
  );

  for (const dead of [
    'manager-tool-how-it-works',
    'manager-tool-docs-link',
    'manager-evidence-list',
    'manager-tool-inspector-rule-card',
    'manager-explainer-card',
  ]) {
    assert.equal(css.includes(dead), false, `${dead} was replaced and must not survive as CSS`);
  }
});

// The second half of the same change: the Tool Studio built one fact row twice.
test('the shared icon fact row is one well, used by every behavior-fact surface', () => {
  const rowBlock = blockIn(iconFactRowStyles, '.manager-icon-fact-row');
  const glyphBlock = blockIn(iconFactRowStyles, '.manager-icon-fact-row > i');
  const titleBlock = blockIn(iconFactRowStyles, '.manager-icon-fact-row strong');
  const subtitleBlock = blockIn(iconFactRowStyles, '.manager-icon-fact-row small');

  for (const declaration of [
    'grid-template-columns: 28px minmax(0, 1fr);',
    'padding: var(--fab-space-2) var(--fab-space-3);',
    'border-radius: 6px;',
    'background: var(--fab-bg-1);',
    'border: 1px solid var(--fab-border);',
  ]) {
    assert.ok(rowBlock.includes(declaration), `the fact row should declare ${declaration}`);
  }
  assert.ok(glyphBlock.includes('color: var(--fab-accent);'), 'the leading glyph is the accent');
  assert.ok(titleBlock.includes('font-size: 0.76rem;'), 'the fact title keeps the reference scale');
  assert.ok(
    subtitleBlock.includes('font-size: 0.64rem;') &&
      subtitleBlock.includes('color: var(--fab-text-muted);'),
    'the qualifying line is the muted micro scale'
  );

  // The container keeps only what a scoped block cannot reach: how rows are stacked.
  const listBlock = blockFor('.fabricate-manager .manager-tool-preview-rules > li');
  assert.equal(
    /border|background|padding|grid-template-columns/.test(listBlock),
    false,
    'the rules list must not re-derive the row it now renders through the primitive'
  );
});

// A primitive that coexists with unconverted duplicates is a fourth way of doing the same
// thing, so the CONTRACT MARKUP must exist in exactly one place: the primitive itself.
test('every explainer and fact-row site renders through the primitive, not by hand', () => {
  const managerComponents = readdirSync(managerComponentDir, {
    recursive: true,
    withFileTypes: true,
  })
    .filter(
      (entry) =>
        entry.isFile() && entry.name.endsWith('.svelte') && entry.name !== 'IconFactRow.svelte'
    )
    .map((entry) => readFileSync(resolve(entry.parentPath, entry.name), 'utf8'))
    .join('\n');

  for (const dead of [
    'manager-tool-how-it-works',
    'manager-tool-docs-link',
    'manager-evidence-list',
    'manager-tool-inspector-rule-card',
    'manager-explainer-card-list',
    'manager-icon-fact-row',
  ]) {
    assert.equal(
      managerComponents.includes(dead),
      false,
      `${dead} should render through the shared primitive, not hand-rolled markup`
    );
  }

  // And the converted sites really do import it.
  for (const [componentPath, imports] of [
    // The Tool preview renders through the shared scoped-entity shell since issue 1362.
    ['tools/ToolBehaviorPreview.svelte', ['ScopedEntityPreview']],
    ['scoped/ScopedEntityPreview.svelte', ['IconFactRow']],
    // The world catalogue's default cards and the essence primer (issue 1521).
    ['scoped/EntityCatalogueShell.svelte', ['IconFactRow']],
    ['essences/EssenceOnCraftTab.svelte', ['Callout']],
    ['tools/ToolBrowserInspector.svelte', ['IconFactRow']],
    // `CraftingSystemManagerRoot.svelte` is NOT on this list any more (issue 1915). Its two
    // explainer cards belonged to the Tags & Categories inspector rail, and that rail is
    // retired rather than converted, so the root imports the primitive nowhere.
    // `checks/ChecksRightMenu.svelte` is NOT on this list any more (issue 1096). The
    // maintainer removed the `ABOUT CRAFTING CHECKS` explainer outright: the prototype's
    // rail has no such card, and it pushed every panel with a subject below the fold. This
    // row asserted the card was rendered through the primitive rather than by hand, which
    // is a different question from whether it should be rendered at all — the rail now
    // renders no explainer, and `the checks rail follows the Tool Studio's inspector
    // convention` below is what holds that.
  ]) {
    const source = readFileSync(resolve(managerComponentDir, componentPath), 'utf8');
    for (const primitive of imports) {
      assert.ok(
        new RegExp(`import ${primitive} from '[^']*${primitive}\\.svelte'`).test(source),
        `${componentPath} should import the shared ${primitive}`
      );
    }
  }
});

test('design-system colour tokens are declared in the theme layer as the agreed source of truth', () => {
  const rootBlock = blockFor(':root');
  const themeBlock = [
    blockFor(
      ':root,\n:root[data-fabricate-theme="fabricate"],\n.fabricate[data-fabricate-theme="fabricate"]'
    ),
    blockFor(
      ':root[data-fabricate-theme="mythwright"],\n.fabricate[data-fabricate-theme="mythwright"]'
    ),
  ].join('\n');

  for (const token of [
    '--fab-bg-0:',
    '--fab-bg-1:',
    '--fab-bg-2:',
    '--fab-bg-3:',
    '--fab-surface:',
    '--fab-surface-soft:',
    '--fab-surface-raised:',
    '--fab-border:',
    '--fab-border-strong:',
    '--fab-text:',
    '--fab-text-muted:',
    '--fab-text-subtle:',
    '--fab-accent:',
    '--fab-accent-hover:',
    '--fab-accent-strong:',
    '--fab-accent-soft:',
    '--fab-info:',
    '--fab-info-soft:',
    '--fab-warning:',
    '--fab-warning-soft:',
    '--fab-danger:',
    '--fab-danger-soft:',
    '--fab-purple:',
    '--fab-purple-soft:',
  ]) {
    assert.ok(
      themeBlock.includes(token),
      `theme layer should declare design-system colour token ${token.replace(':', '')}`
    );
  }

  for (const token of [
    '--fab-space-1:',
    '--fab-space-2:',
    '--fab-space-3:',
    '--fab-space-4:',
    '--fab-space-5:',
    '--fab-space-6:',
  ]) {
    assert.ok(
      rootBlock.includes(token),
      `root layer should declare design-system layout token ${token.replace(':', '')}`
    );
  }
});

test('manager icon buttons normalize host button defaults and keep pointer targets stable', () => {
  const block = blockFor(
    '.fabricate-button.fabricate-button,\n.fabricate-icon-button.fabricate-icon-button'
  );
  const primaryIconBlock = blockFor('.fabricate-icon-button.fabricate-icon-button.is-primary');
  const primaryIconHoverBlock = blockFor(
    '.fabricate-icon-button.fabricate-icon-button.is-primary:not(:disabled):hover'
  );
  const iconBlocks = Array.from(
    css.matchAll(/\.fabricate-icon-button\.fabricate-icon-button\s*\{[\s\S]*?\}/g)
  );
  const iconBlock = iconBlocks.at(-1)?.[0] || '';

  assert.ok(block.includes('appearance: none;'), 'manager buttons should clear host appearance');
  assert.ok(
    block.includes('-webkit-appearance: none;'),
    'manager buttons should clear WebKit host appearance'
  );
  assert.ok(
    block.includes('box-sizing: border-box;'),
    'manager buttons should use border-box sizing'
  );
  assert.ok(
    block.includes('display: inline-flex;'),
    'manager buttons should center contents with inline-flex'
  );
  assert.ok(
    block.includes('min-width: 0;'),
    'manager buttons should clear host min-width defaults'
  );
  assert.ok(
    iconBlock.includes('width: 34px;'),
    'icon buttons should have a stable width of at least 32px'
  );
  assert.ok(
    iconBlock.includes('height: 34px;'),
    'icon buttons should have a stable height of at least 32px'
  );
  assert.ok(
    primaryIconBlock.includes('color: var(--fab-success-text);'),
    'primary icon buttons should use a light green outline treatment'
  );
  assert.equal(
    primaryIconBlock.includes('background: var(--fab-success);'),
    false,
    'primary icon buttons should not use the heavy solid primary background'
  );
  assert.ok(
    primaryIconHoverBlock.includes('background: var(--fab-success-soft);'),
    'primary icon buttons should keep a soft green hover state'
  );
  assert.ok(
    css.includes('.fabricate-button.fabricate-button:disabled'),
    'disabled manager buttons should have explicit disabled styling'
  );
  assert.ok(
    css.includes(".fabricate-button.fabricate-button:not(:disabled, [aria-disabled='true']):hover"),
    'manager hover styles should not target disabled or busy buttons (issue 2540)'
  );
});

test('collapsed manager rail reclaims content width and keeps section nav as an icon strip', () => {
  const bodyBlock = blockFor('.fabricate-manager .manager-body');
  const collapsedBodyBlock = blockFor('.fabricate-manager .manager-body.is-rail-collapsed');
  const toggleBlock = blockFor('.fabricate-manager .manager-rail-toggle');
  const collapsedRailBlock = blockFor(
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-rail'
  );
  const collapsedNavButtonBlock = blockFor(
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-button'
  );

  assert.ok(
    bodyBlock.includes('grid-template-columns: 220px minmax(0, 1fr) 300px;'),
    'expanded manager body keeps the fixed 220px rail column'
  );
  assert.ok(
    collapsedBodyBlock.includes('grid-template-columns: 56px minmax(0, 1fr) 300px;'),
    'collapsed manager body narrows the rail column so the main column reclaims the freed width'
  );
  assert.ok(
    toggleBlock.includes('appearance: none;') && toggleBlock.includes('cursor: pointer;'),
    'rail toggle should be a normalized button control'
  );
  assert.ok(
    collapsedRailBlock.includes('padding:'),
    'collapsed rail should tighten its padding for the icon strip'
  );
  // The hide rule lists each trailing marker by name as of issue 1515.
  assert.ok(
    css.includes(
      '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-label,\n' +
        '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-count,\n' +
        '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-planned,\n' +
        '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-premium {'
    ),
    'collapsed rail should hide nav labels and every trailing marker to leave an icon-only strip'
  );
  assert.ok(
    collapsedNavButtonBlock.includes('grid-template-columns: minmax(0, 1fr);'),
    'collapsed nav buttons should collapse to a single centered icon column'
  );
  assert.ok(
    stackedBodyRule().includes('grid-template-columns: 1fr;'),
    'narrow container query should still stack the collapsed body to a single column'
  );
});

// Issue 643 — the bug that made the recipe library render ZERO visible rows at 900px.
test('the stacked manager body sizes its regions to content instead of sharing its height', () => {
  const bodyRule = stackedBodyRule();
  assert.ok(bodyRule, 'the 1120px query must still carry a stacked-body rule');
  assert.ok(
    bodyRule.includes('grid-auto-rows: max-content;'),
    'stacked rail / main / inspector rows must size to content, or each is squeezed to a share of the body height'
  );
  assert.ok(
    bodyRule.includes('overflow-y: auto;'),
    'the body is what scrolls once its regions keep their own height'
  );

  // Left at its content height the stacked rail is ~650px of navigation ABOVE the content
  // it navigates to, so the GM would scroll past the entire nav to reach row one.
  const query = css.slice(css.indexOf('@container fabricate-manager (max-width: 1120px)'));
  const railStart = query.indexOf('.fabricate-manager .manager-rail {');
  const railRule = query.slice(railStart, query.indexOf('}', railStart) + 1);
  assert.ok(
    railRule.includes('max-height:'),
    'the stacked rail is bounded, not a full-height wall of nav'
  );
  assert.ok(
    railRule.includes('overflow: hidden auto;'),
    'the bounded stacked rail scrolls its own nav'
  );
});

test('the scope trigger is 34px at radius 9 and ellipsises a long system name inside the 220px rail', async () => {
  const report = await readShortWindowRailGeometry({
    systemName: 'The Grand Consolidated Guild of Artificers and Alchemists',
  });
  assert.equal(report.triggerHeight, 34, 'the trigger is the `toolbar` rung’s 34px');
  assert.equal(report.triggerRadius, '9px', 'and its corner is the 34px band’s 9');
  assert.ok(report.valueClipped, 'the long name overflows its value span');
  assert.equal(report.valueTextOverflow, 'ellipsis', 'and the overflow is an ellipsis');
  assert.ok(report.triggerRight <= report.scopeRight, 'the trigger stays inside the card');
});

test('a short window scrolls the rail nav instead of clipping its bottom entries', async () => {
  const report = await readShortWindowRailGeometry();

  assert.equal(
    report.navOverflowY,
    'auto',
    'the rail nav must be a real scroller at full width, not a clipped box'
  );
  assert.ok(
    report.navScrollable > 0,
    'the fixture must actually overflow the rail, or this proves nothing'
  );
  assert.ok(report.navScrolledBy > 0, 'the nav must accept a scroll, not sit pinned at the top');
  assert.ok(
    report.lastItemBottom <= report.navBottom + 1,
    'the last nav entry must be reachable inside the nav once it is scrolled to the end'
  );
  assert.ok(
    report.navBottom <= report.railBottom + 1,
    'the scrolling nav must stay inside the rail rather than run past it'
  );

  // The user-facing claim, stated against the rail rather than the nav.
  assert.ok(
    report.lastItemBottom <= report.railBottom + 1,
    'the last nav entry must be on screen inside the rail, not clipped below it'
  );

  // The scope card carries the rail collapse toggle and the system picker. Scrolling the
  // sections must not take them off screen — that is why the nav is the scroller and not the
  // whole rail.
  assert.equal(
    report.scopeTopAfter,
    report.scopeTopBefore,
    'the crafting-system scope card stays pinned while the section list scrolls'
  );
  assert.ok(
    report.scopeBottom <= report.navTop + 1,
    'the pinned scope card sits above the scrolling section list'
  );

  // The nav absorbs the rail's slack, so the rail itself must not also become a scroller here:
  assert.ok(
    report.railScrollable <= 1,
    'the rail itself must not scroll while the nav has room to absorb the overflow'
  );
});

test('the rail nav declares the scroller and the stacked breakpoint hands it back', () => {
  const navBlock = blockFor('.fabricate-nav.manager-nav');
  assert.ok(
    navBlock.includes('flex: 1 1 auto;') &&
      navBlock.includes('min-height:') &&
      navBlock.includes('overflow: hidden auto;'),
    'the nav grows into the rail and scrolls, with a floor so the pinned blocks cannot crush it'
  );
  assert.ok(
    blockFor('.fabricate-manager .manager-rail').includes('overflow: hidden auto;'),
    'the rail keeps a backstop scroller for a window too short even for the nav floor'
  );
  assert.ok(
    css.includes(
      '.fabricate-manager .manager-rail > .manager-rail-title,\n.fabricate-manager .manager-rail > .manager-rail-block {'
    ),
    'the blocks above the nav must opt out of shrinking, or they absorb the nav scroller'
  );

  // Stacked, the rail is already a bounded 232px strip that scrolls itself.
  const query = css.slice(css.indexOf('@container fabricate-manager (max-width: 1120px)'));
  const navStart = query.indexOf('.fabricate-nav.manager-nav {');
  assert.ok(navStart > -1, 'the 1120px query must reset the nav scroller');
  const stackedNavRule = query.slice(navStart, query.indexOf('}', navStart) + 1);
  assert.ok(
    stackedNavRule.includes('flex: 0 0 auto;') && stackedNavRule.includes('overflow: visible;'),
    'the stacked nav keeps its content height and lets the bounded rail do the scrolling'
  );
});

// Issue 643: the Studio rail adds a section label.
test('collapsed manager rail hides scope content but keeps its expand control and nav icons', () => {
  const collapsedRailTitleBlock = blockFor(
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-rail-title'
  );
  const collapsedRailBlockBlock = blockFor(
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-rail-block'
  );
  const collapsedScopeCardBlock = blockFor(
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-scope-card'
  );
  const compactToggleBlock = blockFor('.fabricate-manager .manager-scope-collapse');
  const collapsedToggleBlock = blockFor(
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-scope-collapse'
  );
  const railTitleBlock = blockFor('.fabricate-manager .manager-rail-title');
  const navCountBlock = blockFor('.fabricate-nav .manager-nav-count');

  assert.ok(
    collapsedRailTitleBlock.includes('display: none;'),
    'collapsed rail should hide the uppercase section label'
  );
  assert.ok(
    collapsedRailBlockBlock.includes('display: flex;'),
    'collapsed rail should retain the scope block that owns the expand control'
  );
  assert.ok(
    collapsedScopeCardBlock.includes('border: 0;') &&
      collapsedScopeCardBlock.includes('background: transparent;'),
    'the collapsed scope card should shed its expanded card chrome'
  );
  assert.ok(
    css.includes(
      '.fabricate-manager .manager-body.is-rail-collapsed .manager-scope-card-head .manager-kicker,\n' +
        '.fabricate-manager .manager-body.is-rail-collapsed .manager-scope-select,\n' +
        '.fabricate-manager .manager-body.is-rail-collapsed .manager-scope-return,'
    ),
    'collapsed rail should hide the scope label, selector and return link'
  );
  assert.ok(
    compactToggleBlock.includes('width: 22px;') && compactToggleBlock.includes('height: 22px;'),
    'the expanded scope-card toggle should be smaller than the old standalone control'
  );
  assert.ok(
    collapsedToggleBlock.includes('width: 30px;') && collapsedToggleBlock.includes('height: 30px;'),
    'the collapsed expand control should retain a usable icon-strip target'
  );
  assert.ok(
    railTitleBlock.includes('letter-spacing:'),
    'the rail section label should track wider than a card title'
  );

  assert.ok(
    navCountBlock.includes('flex: 0 0 auto;'),
    'a rail count should not shrink the nav label away'
  );
  assert.ok(
    navCountBlock.includes('font-family: var(--fab-font-mono);'),
    'a rail count is a numeric and reads in the mono face'
  );
  assert.ok(
    navCountBlock.includes('font-variant-numeric: tabular-nums;'),
    'a rail count must not change width between 9 and 10'
  );
  assert.equal(
    css.includes('.fabricate-nav .manager-nav-count.manager-chip'),
    false,
    'the rail count should own its rule rather than borrowing (and undoing) the content chip'
  );

  // The collapsed rail's hide rule NAMES every trailing marker it hides (issue 1515). The
  // planned-view word and the premium chip used to inherit this hide by wearing
  // `.manager-nav-count`, which is how a tier gate and a placeholder word came to be drawn
  // through the record-count vehicle. Each has its own vehicle now, so the rule lists them.
  const collapsedHideSelectors = [
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-label',
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-count',
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-planned',
    '.fabricate-manager .manager-body.is-rail-collapsed .manager-nav-premium',
  ];
  assert.ok(
    css.includes(collapsedHideSelectors.join(',\n') + ' {\n  display: none;\n}'),
    'collapsed rail must hide the nav label and every trailing marker that reports on the row'
  );
  // Comments stripped: the rule this replaced NAMES the old compound in its own prose.
  assert.equal(
    withoutComments(css).includes('.manager-nav-count.manager-nav-premium'),
    false,
    'and the premium chip must not draw through the record-count vehicle again'
  );
});

test('the manager titlebar caps the premium badge and keeps the status line on one line', () => {
  const rootBlock = blockFor('.fabricate-manager');
  const titlebarBlock = blockFor('.fabricate-manager .manager-titlebar');
  const badgeBlock = blockFor('.fabricate-manager .manager-titlebar-badge');
  const statusBlock = blockFor('.fabricate-manager .manager-titlebar-status');
  const statusTextBlock = blockFor('.fabricate-manager .manager-titlebar-status-text');
  const titleBlock = blockFor('.fabricate-page-header .manager-title');

  assert.ok(
    rootBlock.includes('grid-template-rows: auto auto 1fr;'),
    'the manager shell must reserve a row for the titlebar, or the header takes the 1fr row and the body collapses'
  );
  assert.ok(
    titlebarBlock.includes('display: flex;'),
    'the titlebar should lay its identity strip out in one row'
  );
  assert.ok(
    titlebarBlock.includes('min-width: 0;'),
    'the titlebar must be allowed to shrink inside the manager grid'
  );
  // The badge carries the localized PREMIUM mark (issue 1185; it used to carry the selected
  // system's name, which the rail's crafting-system card already shows).
  const goldChipBlock =
    /\.fabricate-manager \.manager-titlebar-badge,\s*\.fabricate-nav \.manager-nav-premium,\s*\.fabricate-manager \.manager-premium-icons-ad-badge \{[\s\S]*?\}/.exec(
      withoutComments(css)
    )?.[0] ?? '';
  assert.ok(
    goldChipBlock.includes('background: var(--fab-badge-gold);'),
    'the gold chip rule should fill all three marks from the gold badge token'
  );
  assert.ok(
    goldChipBlock.includes('color: var(--fab-on-badge-gold);'),
    'and ink all three from its paired on-gold token'
  );
  assert.ok(
    !badgeBlock.includes('--fab-badge-gold'),
    'the badge must take the pair from the shared rule rather than repeating it'
  );
  assert.ok(
    badgeBlock.includes('max-width:'),
    'the premium badge must cap its width against a long localized mark'
  );
  assert.ok(
    badgeBlock.includes('text-overflow: ellipsis;') && badgeBlock.includes('white-space: nowrap;'),
    'the premium badge should ellipsis rather than push the status line off the strip'
  );
  // Both sources are now the literal localized string `PREMIUM`.
  assert.ok(
    !badgeBlock.includes('text-transform:'),
    'the premium badge should leave casing to the translation'
  );
  assert.ok(statusBlock.includes('margin-left: auto;'), 'the status line should sit right-aligned');
  assert.ok(
    statusBlock.includes('color: var(--fab-text-muted);'),
    'the status line should read as muted metadata'
  );
  assert.ok(
    statusTextBlock.includes('text-overflow: ellipsis;'),
    'a long resolution-mode label should ellipsis, not wrap the strip'
  );
  assert.ok(
    titleBlock.includes('font-family: var(--fab-font-serif);'),
    'the manager screen title should override the host h1 font with the studio serif'
  );
});

// The strip's shipped box is the AppTitleBar specimen's: 8/16 padding, an 8px gap, and a bottom
// rule with no radius across the window edge (issue 2257 D4).
test('the manager titlebar draws the AppTitleBar specimen box', async () => {
  const strip = await readTitleBarGeometry();
  assert.deepEqual(strip.padding, ['8px', '16px', '8px', '16px']);
  assert.equal(strip.columnGap, '8px', 'the specimen gap');
  assert.deepEqual(strip.borders, ['0px', '0px', '1px', '0px'], 'a bottom rule only');
  assert.equal(strip.radius, '0px');
});

// The names the band moved into visually hidden text add no width to the badge and paint no box.
test('the manager titlebar hidden names take no width', async () => {
  const strip = await readTitleBarGeometry();
  assert.ok(
    Math.abs(strip.badgeWidth - (strip.markWidth + strip.badgeInset)) <= 0.5,
    `the badge should be the mark plus its padding and borders, got ${strip.badgeWidth}`
  );
  assert.equal(strip.hiddenNames.length, 2, 'the badge and the status each hide one name');
  for (const { width, height } of strip.hiddenNames) {
    assert.ok(width <= 1 && height <= 1, `a hidden name painted a ${width}x${height} box`);
  }
});

test('every view-specific manager-body grid override narrows the rail column when collapsed', () => {
  // Find each top-level view-specific `.manager-body` grid override (those that keep a
  // distinct fixed rail column). Each must ship a matching `.is-rail-collapsed` override that
  // narrows column one to 56px, otherwise the later view rule wins on equal specificity and the
  // collapse no-ops (issue #331 regression: a wide, mostly-empty icon strip).
  const rules = topLevelRules(css).flatMap(({ prelude, declarations }) =>
    splitTopLevel(prelude, ',').map((selector) => ({
      selector: selector.replace(/\s+/g, ' '),
      columns: declaration(declarations, 'grid-template-columns'),
    }))
  );
  const views = rules.filter(
    ({ selector, columns }) =>
      selector.includes('[data-manager-view') && selector.endsWith(' .manager-body') && columns
  );
  assert.ok(views.length > 0, 'expected view-specific manager-body grid overrides');

  for (const { selector, columns } of views) {
    const firstColumn = columns.split(/\s+/)[0];
    // A view that stacks to a single column (e.g. inside a narrow container query) has no rail
    // column to narrow, so it does not need a collapsed override.
    if (firstColumn === '1fr' || firstColumn.startsWith('minmax')) {
      continue;
    }

    const collapsed = rules.find((rule) => rule.selector === `${selector}.is-rail-collapsed`);
    assert.ok(collapsed, `${selector} is missing its collapsed override`);
    assert.match(collapsed.columns ?? '', /^56px\s/, `${selector} must narrow the rail to 56px`);
  }
});

// Issue 883: the chip had two scales. The base `.manager-chip` rule in the global sheet was
// 24px/`0.75rem`/700, and the Tool Studio and Knowledge surfaces opted OUT of it through a
// three-selector join restating a compact 20px/`0.62rem`/1 scale — so chips out-sized the
// Tool Studio's everywhere else, and fixing a screen meant lengthening that join.
test('the shared chip owns ONE scale, and no surface can opt into a second', () => {
  const chipBlock = blockIn(chipStyles, '.manager-chip');

  for (const declaration of [
    'min-height: 20px;',
    // Vertical padding is REAL, not min-height slack. At `padding: 0` the space above and
    // below a single line was only the gap between the 20px min-height and a 9.92px line
    // box; a wrapped label spent it and sat flush against the border. 4px keeps a
    // single-line chip at 17.92px — under the min-height, so unchanged — while a wrapped
    // one keeps its padding (issue 883).
    'padding: var(--fab-space-1) var(--fab-space-chip);',
    'font-size: 0.62rem;',
    'line-height: 1;',
  ]) {
    assert.ok(chipBlock.includes(declaration), `the chip declares the compact ${declaration}`);
  }

  // 11px, the ladder rung, is the SAME as 999px at the 20px single-line height (both clamp to
  // half the shorter side), so a normal chip is a stadium; they diverge only once a chip wraps,
  // where a stadium around two lines reads as broken. The pill returns for `truncate`,
  // which is single-line by construction.
  assert.ok(
    chipBlock.includes('border-radius: 11px;'),
    'the chip radius must follow a wrap rather than drawing a stadium around two lines'
  );
  assert.ok(
    blockIn(chipStyles, '.manager-chip.is-truncated').includes('border-radius: 999px;'),
    'a truncated chip is single-line, so it keeps the pill'
  );

  // The opt-in join is gone from the global sheet, not merely unused.
  assert.equal(
    css.includes('.manager-tools-library-chips .manager-chip'),
    false,
    'the opt-in compact-scale join must not survive'
  );
  assert.equal(
    css.includes('.manager-tool-inspector-hero .manager-chip'),
    false,
    'the Tool inspector hero must not keep its own copy of the compact scale'
  );

  // Tone is COLOUR only. A tone that resized would rebuild the very drift the primitive
  // removes, so no tone rule may carry a size property.
  for (const tone of ['is-active', 'is-warning', 'is-info', 'is-danger', 'is-neutral']) {
    const toneBlock = blockIn(chipStyles, `.manager-chip.${tone}`);
    assert.equal(
      /min-height:|padding:|font-size:|line-height:/.test(toneBlock),
      false,
      `${tone} must change colour only, never the chip's size`
    );
  }
});

// A staged conversion needs a ratchet.
test('every remaining hand-rolled chip site is declared, so the migration can only shrink', () => {
  const UNCONVERTED = [];

  const remaining = readdirSync(managerComponentDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.svelte'))
    .map((entry) => ({
      path: resolve(entry.parentPath, entry.name),
      // POSIX, relative to the manager directory, so the list reads the same on every OS.
      name: relative(managerComponentDir, resolve(entry.parentPath, entry.name)).replaceAll(
        '\\',
        '/'
      ),
    }))
    // `Chip.svelte` IS the contract markup and is the one place it may be written.
    .filter(({ name }) => name !== 'Chip.svelte')
    // Matched anywhere in the file, not just in a `class=` attribute.
    .filter(({ path }) => /\bmanager-chip\b(?!-)/.test(readFileSync(path, 'utf8')))
    .map(({ name }) => name)
    .sort(compareStrings);

  assert.deepEqual(
    remaining,
    [...UNCONVERTED].sort(compareStrings),
    'the hand-rolled chip list may only shrink: convert the file and delete its entry'
  );
});

test('the armed danger button paints a solid danger fill with its own readable foreground', () => {
  const armedBlock = blockFor('.fabricate-button.is-danger.is-armed');
  const rosterRowBlock = blockFor('.fabricate-manager .manager-knowledge-roster-row');
  const rosterFocusBlock = blockFor(
    '.fabricate-manager .manager-knowledge-roster-row:focus-visible'
  );

  assert.match(
    css,
    /^\.fabricate-button\.is-danger\.is-armed:not\(:disabled, \.is-unavailable\) \{/m,
    'the armed fill paints only an enabled control, at the specificity the row actions out-rank'
  );
  assert.doesNotMatch(
    css,
    /^\.fabricate-button(?:\.fabricate-button)*\.is-danger\.is-armed \{/m,
    'no ungated armed rule survives'
  );
  assert.ok(armedBlock.includes('background: var(--fab-danger);'), 'armed uses the danger fill');
  assert.ok(armedBlock.includes('border-color: var(--fab-danger);'), 'armed uses the danger edge');
  assert.ok(
    armedBlock.includes('color: var(--fab-on-danger);'),
    'armed text uses the dedicated on-danger token, not on-accent or danger-text'
  );

  // Without the reset, the host's fixed global button height crops the roster
  // portrait — a defect no mounted test can see, because it does not compute the
  // host cascade. Modelled on `.manager-tools-select-target`.
  for (const declaration of [
    'appearance: none;',
    'height: auto;',
    'min-height: 52px;',
    'justify-content: flex-start;',
  ]) {
    assert.ok(
      rosterRowBlock.includes(declaration),
      `the roster row should reset ${declaration} like the tools select target`
    );
  }
  assert.ok(
    rosterFocusBlock.includes('outline: 2px solid var(--fab-accent);'),
    'the roster row owns its keyboard focus ring'
  );
});

test('the manager workspace restacks at the declared 1024 floor, not only below 960', async () => {
  // 1280: the side-rail state, which must survive.
  const wide = await readWorkspaceGrid(1280, 'checks-crafting');
  assert.equal(wide.workspaceColumns, 2, 'the workspace is panel + rail above the breakpoint');
  assert.ok(
    Math.abs(wide.inspectorWidth - 300) < 1,
    `the side rail is 300px wide, got ${wide.inspectorWidth}`
  );

  // 1024x640 — the DECLARED FLOOR, and the width `manager-checks-stacked-floor` photographs.
  const floor = await readWorkspaceGrid(1024, 'checks-crafting');
  assert.equal(floor.bodyColumns, 1, 'the body is stacked at the floor');
  assert.equal(floor.workspaceColumns, 1, 'and so is the workspace — no 300px side column');
  assert.ok(
    floor.panelWidth > 600,
    `the panel takes the full stacked width, got ${floor.panelWidth}`
  );

  // 1100: the top of the same band, to prove the boundary is 1120 and not 960.
  const band = await readWorkspaceGrid(1100, 'checks-crafting');
  assert.equal(band.workspaceColumns, 1, 'the whole 1120→961 band is stacked');
});

test('the environment, tags and system studios restack at the same floor', async () => {
  // The dead rule was never Checks-specific.
  for (const view of ['environment-edit', 'system-edit', 'crafting-settings']) {
    const floor = await readWorkspaceGrid(1024, view);
    assert.equal(floor.workspaceColumns, 1, `${view} stacks its workspace at the floor`);
  }
});

test('a disabled manager button paints from the disabled rule in every role and container', async () => {
  assert.deepEqual(
    UNMATERIALIZABLE_CONTEXTS,
    [],
    'every ancestor-context rule for a manager button must be renderable by this probe — ' +
      'teach `elementForCompound` the new shape rather than letting a container go unprobed'
  );
  assert.ok(
    DISABLED_CONTEXTS.length >= ANCESTOR_CONTEXT_FLOOR,
    `the sheet must yield at least ${ANCESTOR_CONTEXT_FLOOR} fabricate-button containers, got ` +
      `${DISABLED_CONTEXTS.length} — a shorter list means the prelude scan broke, not that the ` +
      'sheet stopped styling containers'
  );
  for (const required of REQUIRED_DISABLED_CONTEXTS) {
    assert.ok(
      DISABLED_CONTEXTS.some((context) => context.id.includes(required)),
      `${required} must be among the derived containers, got ${DISABLED_CONTEXTS.map((context) => context.id).join(' | ')}`
    );
  }

  const context = await openLayoutContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  try {
    const roots = DISABLED_CONTEXTS.map((entry, index) => disabledProbeMarkup(entry, index)).join(
      ''
    );

    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <style>
            ${css}
            body { margin: 0; padding: 24px; font-family: Arial, sans-serif; font-size: 16px; }
          </style>
        </head>
        <body>
          ${roots}
          <main class="fabricate-manager">
            <!-- The tokens the disabled rule NAMES, resolved by the browser in this theme, so
                 the assertions below pin the paint to that rule rather than to whatever the
                 six probes happen to agree on. -->
            <span data-token="border" style="color: var(--fab-overlay-light-12)"></span>
            <span data-token="ink" style="color: var(--fab-text-muted)"></span>
            <span data-token="surface" style="color: var(--fab-overlay-light-04)"></span>
            <span data-token="ghost-border" style="color: var(--fab-border)"></span>
          </main>
        </body>
      </html>
    `);

    const measured = await page.evaluate(
      ({ roles, count }) => {
        const paintOf = (element) => {
          const style = getComputedStyle(element);
          return {
            borderColor: style.borderTopColor,
            color: style.color,
            background: style.backgroundColor,
            opacity: style.opacity,
            borderStyle: style.borderTopStyle,
            height: `${Math.round(element.getBoundingClientRect().height)}px`,
          };
        };
        const read = (probe) => {
          const element = document.querySelector(`[data-probe="${probe}"]`);
          return element ? paintOf(element) : null;
        };
        const perContext = (state) =>
          Array.from({ length: count }, (unused, index) =>
            Object.fromEntries(roles.map((role) => [role, read(`${state}-${index}-${role}`)]))
          );
        const token = (name) =>
          getComputedStyle(document.querySelector(`[data-token="${name}"]`)).color;
        return {
          on: perContext('on'),
          off: perContext('off'),
          tokens: {
            border: token('border'),
            ink: token('ink'),
            surface: token('surface'),
            ghostBorder: token('ghost-border'),
          },
        };
      },
      { roles: DISABLED_ROLE_PROBES, count: DISABLED_CONTEXTS.length }
    );

    // Collected rather than thrown one at a time. `assert` stops at the first failure, and
    // the first container in sheet order is not the interesting one — the run that proved
    // this widening reds before the repair reported only `.manager-checks-trigger-presets`
    // and said nothing at all about `.manager-tool-edit-actions`, which is the container the
    // issue names. A gate over a matrix has to report the matrix.
    const violations = [];
    const record = (condition, message) => {
      if (!condition) violations.push(message);
    };
    const samePaint = (left, right) =>
      left.borderColor === right.borderColor &&
      left.color === right.color &&
      left.background === right.background;

    for (const [index, entry] of DISABLED_CONTEXTS.entries()) {
      const on = measured.on[index];
      const off = measured.off[index];

      for (const role of DISABLED_ROLE_PROBES) {
        record(on[role], `${entry.id}: the enabled ${role} probe did not render`);
        record(off[role], `${entry.id}: the disabled ${role} probe did not render`);
      }
      if (DISABLED_ROLE_PROBES.some((role) => !on[role] || !off[role])) continue;

      // NON-VACUITY, and the one that would have caught the defect on its own.
      record(
        on.ghost.borderColor === measured.tokens.ghostBorder,
        `${entry.id}: the enabled ghost must take the primitive's resting border ` +
          `${measured.tokens.ghostBorder}, got ${on.ghost.borderColor} — this fixture is unstyled`
      );

      const disabledPaint = {
        borderColor: measured.tokens.border,
        color: measured.tokens.ink,
        background: measured.tokens.surface,
      };

      for (const role of DISABLED_ROLE_PROBES) {
        record(
          samePaint(off[role], disabledPaint),
          `${entry.id}: a disabled ${role} button must paint from .fabricate-button:disabled, ` +
            `not from its role or its container — got border ${off[role].borderColor}, ink ` +
            `${off[role].color}, fill ${off[role].background}; expected border ` +
            `${disabledPaint.borderColor}, ink ${disabledPaint.color}, fill ${disabledPaint.background}`
        );
        record(
          off[role].opacity === '0.62',
          `${entry.id}: a disabled ${role} button must keep the disabled rule's opacity, got ${off[role].opacity}`
        );
        record(
          !samePaint(off[role], on[role]),
          `${entry.id}: the ${role} role must PAINT differently when enabled, or its probe proves nothing`
        );
      }

      // The dashed role is why the reconciliation splits paint from geometry rather than
      // qualifying one rule: switching a control off must take its colours, never its shape.
      record(
        off.dashed.borderStyle === 'dashed',
        `${entry.id}: a disabled dashed button must keep its dashed edge, got ${off.dashed.borderStyle}`
      );
      record(
        off.dashed.height === on.dashed.height,
        `${entry.id}: a disabled dashed button must keep the control height it had when ` +
          `enabled, got ${off.dashed.height} against ${on.dashed.height}`
      );
    }

    assert.deepEqual(
      violations,
      [],
      `the disabled paint must be role-independent AND container-independent:\n- ${violations.join('\n- ')}`
    );
  } finally {
    await context.close();
  }
});

// ── The `warning` role paints, and the spelling it replaces never did (issue 1118) ────────
test('the warning role paints amber, and the is-warning spelling it replaces paints nothing', async () => {
  const context = await openLayoutContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  try {
    const neutral = managerButtonClassesFor('neutral');
    await page.setContent(`
      <!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <style>
            ${css}
            body { margin: 0; padding: 24px; font-family: Arial, sans-serif; font-size: 16px; }
          </style>
        </head>
        <body>
          <main class="fabricate-manager">
            <section class="manager-edit-card">
              <button type="button" class="${managerButtonClassesFor('warning')}" data-probe="warning"><span>Force add</span></button>
              <button type="button" class="${neutral} is-warning" data-probe="misspelt"><span>Force add</span></button>
              <button type="button" class="${neutral}" data-probe="neutral"><span>Force add</span></button>
              <span class="fabricate-icon-button is-warning-action" data-probe="icon"></span>
            </section>
            <span data-token="border" style="color: var(--fab-warning-border)"></span>
            <span data-token="ink" style="color: var(--fab-warning-text)"></span>
            <span data-token="surface" style="color: var(--fab-warning-soft)"></span>
          </main>
        </body>
      </html>
    `);

    const measured = await page.evaluate(() => {
      const paintOf = (probe) => {
        const style = getComputedStyle(document.querySelector(`[data-probe="${probe}"]`));
        return {
          borderColor: style.borderTopColor,
          color: style.color,
          background: style.backgroundColor,
        };
      };
      const token = (name) =>
        getComputedStyle(document.querySelector(`[data-token="${name}"]`)).color;
      return {
        warning: paintOf('warning'),
        misspelt: paintOf('misspelt'),
        neutral: paintOf('neutral'),
        icon: paintOf('icon'),
        tokens: { border: token('border'), ink: token('ink'), surface: token('surface') },
      };
    });

    assert.deepEqual(
      measured.warning,
      {
        borderColor: measured.tokens.border,
        color: measured.tokens.ink,
        background: measured.tokens.surface,
      },
      'a warning manager button computes the three amber tokens the sheet names for it'
    );
    // The defect itself, still measurable: `is-warning` selects nothing.
    assert.deepEqual(
      measured.misspelt,
      measured.neutral,
      'the `is-warning` spelling this role replaces still matches NO rule, which is why the ' +
        'site that used it shipped with no warning treatment at all'
    );
    assert.notDeepEqual(
      measured.warning,
      measured.neutral,
      'and the role must differ from neutral, or the amber assertion above proves nothing'
    );
    // The pair this repair originally reunited no longer exists. Issue 1315 moved Force add to
    // automatic composition mode, where it renders as the labelled button alone; the icon twin
    // lived in the manual-mode Available-to-add list, which is now plain add/remove, and it was
    // deleted along with `.fabricate-icon-button.is-warning-action`. Asserting the two paint alike
    // would compare the live control against a class nothing writes — green, and about nothing.
  } finally {
    await context.close();
  }
});

test('the manager root clips rather than hides, so focus cannot scroll the app away (issue 1286)', () => {
  // `.fabricate-manager {` opens more than one block in this sheet, so the LAYOUT one is found
  // by the declaration only it carries rather than by taking the first match.
  const blocks = css
    .split('\n.fabricate-manager {')
    .slice(1)
    .map((chunk) => chunk.slice(0, chunk.indexOf('\n}')));
  const body = blocks.find((chunk) => chunk.includes('grid-template-rows'));
  assert.ok(body, 'the manager root layout block must still be findable by its grid rows');
  assert.match(
    body,
    /overflow:\s*clip;/,
    'the manager root must use `overflow: clip`, which creates NO scroll container'
  );
  assert.doesNotMatch(
    body,
    /overflow:\s*hidden;/,
    // `hidden` looks equivalent — no scrollbar either way.
    'the manager root must not use `overflow: hidden`: it still creates a scroll container that ' +
      'focus can drive, which is the issue-1286 blank-window defect'
  );
});
