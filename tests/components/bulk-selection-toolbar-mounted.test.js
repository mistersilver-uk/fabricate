/** The manager's one multi-select toolbar. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered as keyed } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const TOOLBAR_PATH = 'src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte';
const CHECKBOX_PATH = 'src/ui/svelte/components/SelectionCheckbox.svelte';

const toolbar = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-bulk-selection-toolbar-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES],
  compiledModules: [CHECKBOX_PATH, TOOLBAR_PATH],
  componentPath: TOOLBAR_PATH
});

function readRepoFile(repoPath) {
  return readFileSync(resolve(repoRoot, repoPath), 'utf8');
}

/** The component's scoped stylesheet with its CSS comments removed. */
function styleBlockOf(source) {
  return source
    .slice(source.indexOf('<style>'), source.lastIndexOf('</style>'))
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

/** An element's classes with Svelte's own scoping class removed. */
function authoredClasses(element) {
  return [...element.classList].filter((token) => !token.startsWith('svelte-')).sort();
}

/** Every class token a component's MARKUP puts in a literal `class="…"` attribute. */
function markupClassTokens(source) {
  const markup = source.slice(0, source.indexOf('<style>'));
  return new Set(
    [...markup.matchAll(/class="([^"]*)"/g)]
      .flatMap(([, value]) => value.split(/\s+/))
      .filter((token) => /^[\w-]+$/.test(token))
  );
}

const bulkCopy = (key, data = {}) => keyed(`FABRICATE.Admin.Manager.BulkEdit.${key}`, data);

let restoreI18n;
before(async () => {
  await toolbar.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  toolbar.teardown();
});
afterEach(() => {
  toolbar.remount();
});

describe('BulkSelectionToolbar cross-boundary focus ring', () => {
  it('keeps every class inside its :global() selector present in SelectionCheckbox markup', () => {
    const globalSelectors = [...styleBlockOf(readRepoFile(TOOLBAR_PATH)).matchAll(/:global\(([^)]+)\)/g)]
      .map(([, selector]) => selector);

    // Teeth first: if the extraction ever drops the rule.
    assert.equal(
      globalSelectors.length,
      1,
      'the toolbar owns exactly ONE cross-boundary rule — the page box focus ring'
    );

    const referenced = [...globalSelectors[0].matchAll(/\.([\w-]+)/g)].map(([, token]) => token);
    assert.deepEqual(
      [...referenced].sort(),
      ['fab-selection-check', 'fab-selection-input'],
      'the ring reaches the real control and its visible box, and nothing else'
    );

    const rendered = markupClassTokens(readRepoFile(CHECKBOX_PATH));
    for (const token of referenced) {
      assert.ok(
        rendered.has(token),
        `SelectionCheckbox no longer renders \`.${token}\`, so the toolbar's :global() ring` +
          ' matches nothing. NOTHING ELSE FAILS on this: the contents of a :global() are not' +
          ' analysed by the compiler, Stylelint excludes .svelte and SonarCloud indexes none' +
          ' of it. Rename the class on both sides, or the focus ring dies silently.'
      );
    }
  });

  it('keeps the page box adjacent to its visible box, so the host focus ring still matches', async () => {
    const root = await toolbar.mount({ pageSelectionState: 'some', count: 2 });

    const host = root.querySelector('.fab-bulk-selection-all');
    assert.ok(host, 'the toolbar renders the label that owns the focus ring');

    const input = host.querySelector('input.fab-selection-input');
    assert.ok(
      input,
      'the ring selector keys on `.fab-selection-input` — SelectionCheckbox must still render' +
        ' the real control under that class inside this host'
    );

    // `nextElementSibling` skips the comment anchors Svelte interleaves.
    const box = input.nextElementSibling;
    assert.ok(
      box?.classList.contains('fab-selection-check'),
      'the visible box must remain the input\'s IMMEDIATE element sibling: the ring is drawn by' +
        ' `.fab-selection-input:focus-visible + .fab-selection-check`, so interposing an element' +
        ' or renaming the box silently kills the focus ring on the page-selection control'
    );
  });
});

describe('BulkSelectionToolbar hook and row-class parameters', () => {
  it('defaults every hook and the host row class to the Component Studio strings', async () => {
    const root = await toolbar.mount({
      pageSelectionState: 'some',
      count: 2,
      showSelectAllResults: true,
      selectAllResultsCount: 9
    });

    const row = root.querySelector('[data-component-selection-toolbar]');
    assert.ok(row, 'the shipped toolbar hook is the default, so the smoke walk still finds it');
    assert.deepEqual(
      authoredClasses(row),
      ['is-selection', 'manager-component-filter-row'],
      'the root JOINS the host toolbar row class it inherits its metrics from'
    );

    for (const hook of [
      'data-component-select-all-page',
      'data-component-selection-count',
      'data-component-select-all-results',
      'data-component-clear-selection'
    ]) {
      assert.ok(
        Boolean(root.querySelector(`[${hook}]`)),
        `${hook} is a shipped selector in foundry-test-run.mjs and the view-lab cases`
      );
    }
  });

  it('renames the row class and every hook for a second studio', async () => {
    const root = await toolbar.mount({
      pageSelectionState: 'all',
      count: 3,
      showSelectAllResults: true,
      selectAllResultsCount: 12,
      rowClass: 'manager-recipe-filter-row',
      toolbarAttr: 'data-recipe-selection-toolbar',
      pageBoxAttr: 'data-recipe-select-all-page',
      countAttr: 'data-recipe-selection-count',
      resultsAttr: 'data-recipe-select-all-results',
      clearAttr: 'data-recipe-clear-selection'
    });

    const row = root.querySelector('[data-recipe-selection-toolbar]');
    assert.ok(row, 'the toolbar hook is a parameter, not a reason to fork the component');
    assert.deepEqual(authoredClasses(row), ['is-selection', 'manager-recipe-filter-row']);

    for (const hook of [
      'data-recipe-select-all-page',
      'data-recipe-selection-count',
      'data-recipe-select-all-results',
      'data-recipe-clear-selection'
    ]) {
      assert.ok(Boolean(root.querySelector(`[${hook}]`)), `${hook} should be rendered`);
    }

    // The defaults must be GONE, not merely joined by the overrides.
    for (const shipped of [
      'data-component-selection-toolbar',
      'data-component-select-all-page',
      'data-component-selection-count',
      'data-component-select-all-results',
      'data-component-clear-selection'
    ]) {
      assert.ok(
        !root.querySelector(`[${shipped}]`),
        `${shipped} must not survive an override, or the two studios share selectors`
      );
    }
  });

  it('hides the count, the results link and Clear while nothing is selected', async () => {
    const root = await toolbar.mount({ count: 0, showSelectAllResults: true });

    assert.ok(
      Boolean(root.querySelector('[data-component-select-all-page]')),
      'the tri-state page box is always available — it is how a selection STARTS'
    );
    for (const hook of [
      'data-component-selection-count',
      'data-component-select-all-results',
      'data-component-clear-selection'
    ]) {
      assert.ok(!root.querySelector(`[${hook}]`), `${hook} belongs to a non-empty selection`);
    }
  });

  // ── The hint and bare-type parameters, and where their CSS has to live ──────────────────────
  it('renders the standing hint only when one is given', async () => {
    const bare = await toolbar.mount({ count: 3 });
    assert.ok(
      !bare.querySelector('.fab-bulk-selection-hint'),
      'the default renders a hint element, so the three studios are no longer byte-identical'
    );

    const hinted = await toolbar.mount({ count: 3, hint: 'Bulk actions are in the inspector' });
    const hint = hinted.querySelector('.fab-bulk-selection-hint');
    assert.ok(Boolean(hint), 'the hint prop rendered nothing');
    assert.equal(hint.textContent.trim(), 'Bulk actions are in the inspector');
  });

  it('draws the two actions as bare type only when asked, glyph and underline together', async () => {
    // The prototype draws a bare clickable span in `--info` with NO border.
    const shipped = await toolbar.mount({ count: 3, showSelectAllResults: true });
    assert.ok(
      Boolean(shipped.querySelector('.fab-bulk-selection-clear i')),
      'the default lost the xmark, so the three studios are no longer byte-identical'
    );
    assert.ok(
      !shipped.querySelector('.fab-bulk-selection-link').classList.contains('is-bare'),
      'the default marks the link bare, so the studios lose their underline too'
    );

    const bare = await toolbar.mount({ count: 3, showSelectAllResults: true, bareActions: true });
    assert.ok(
      !bare.querySelector('.fab-bulk-selection-clear i'),
      '`Clear` still draws the panel’s xmark, which the prototype does not'
    );
    assert.ok(
      bare.querySelector('.fab-bulk-selection-link').classList.contains('is-bare'),
      'the link never takes the class its underline override is keyed on'
    );
    // AND THE LABEL SURVIVES THE GLYPH. Removing the `<i>` from a button whose accessible name is
    // its text is safe; removing the text would not be, and the two edits look alike in a diff.
    assert.equal(bare.querySelector('.fab-bulk-selection-clear').textContent.trim(), bulkCopy('Clear'));

    // THE OVERRIDE IS A RULE, not just a class. A `class:` directive with no selector behind it
    // renders identically to one with a broken selector.
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte'),
      'utf8'
    );
    assert.match(
      source,
      /\.fab-bulk-selection-link\.is-bare\s*\{[^}]*border-bottom:\s*0/,
      'nothing removes the underline the prototype does not draw'
    );
  });

  it('draws the count glyph the caller names, and defaults to the studios’ own', async () => {
    // ── THE COUNT IS A THIRD OBJECT.
    // The prototype draws the band's count as `700 11px var(--sans)` in `--accent` behind a
    // `fa-solid fa-check-double` at `font-size:10px; margin-right:6px`. Measured in Chromium
    // against the production layering, everything but the glyph already matches: 10.88px / 700 /
    // `#E8C6A7`, and a 6px optical gap from `--fab-space-chip`. The one real divergence is WHICH
    // GLYPH, and that is markup — no stylesheet can swap an element the template renders, which
    // is why this is a prop and not a rule.
    const shipped = await toolbar.mount({ count: 2 });
    const shippedGlyph = shipped.querySelector('.fab-bulk-selection-count > i');
    assert.ok(Boolean(shippedGlyph), 'the count lost its leading glyph outright');
    assert.deepEqual(
      authoredClasses(shippedGlyph),
      ['fa-layer-group', 'fas'],
      'the default moved off the stack glyph, so the Component, Recipe and Essence Studios — and ' +
        'the two font-size fixtures that hand-copy this markup — no longer render what ships'
    );

    const band = await toolbar.mount({ count: 2, countIcon: 'fa-solid fa-check-double' });
    const bandGlyph = band.querySelector('.fab-bulk-selection-count > i');
    assert.ok(Boolean(bandGlyph), 'the named glyph rendered no element at all');
    assert.deepEqual(
      authoredClasses(bandGlyph),
      ['fa-check-double', 'fa-solid'],
      'the caller names a glyph and the count draws the shipped one anyway'
    );
    // STILL DECORATIVE. The count's accessible name is the `N selected` text beside it.
    assert.equal(bandGlyph.getAttribute('aria-hidden'), 'true', 'the glyph is decoration');
    // AND THE LABEL SURVIVES THE SWAP, which is the edit next to it in any future diff.
    assert.equal(
      band.querySelector('.fab-bulk-selection-count').textContent.trim(),
      bulkCopy('SelectedCount', { count: 2 })
    );

    // AND THE CATALOGUE ACTUALLY ASKS FOR IT. A prop nobody passes renders the shipped glyph on
    // every screen while both mounted directions above stay green.
    const frame = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/manager/scoped/EntityListInspectorFrame.svelte'),
      'utf8'
    );
    assert.match(
      frame,
      /countIcon="fa-solid fa-check-double"/,
      'the scoped catalogue band never opts in, so the prototype’s glyph ships nowhere'
    );
  });

  // ── `selectAllScope`: the band without its master box ────────
  it('keeps the master box and the results wording under the shipped scope', async () => {
    // THE DEFAULT HALF, asserted first and in both directions. A prop that suppressed the box
    // for everybody would still satisfy every `'shown'` assertion below.
    const root = await toolbar.mount({
      pageSelectionState: 'some',
      count: 3,
      showSelectAllResults: true,
      selectAllResultsCount: 9
    });
    assert.ok(
      Boolean(root.querySelector('[data-component-select-all-page]')),
      'the shipped band lost its tri-state box, so the three studios cannot start a selection from it'
    );
    assert.equal(
      root.querySelector('[data-component-select-all-results]').textContent.trim(),
      bulkCopy('SelectAllResults', { count: 9 }),
      'the shipped band names the FILTERED set, which is the population its link acts on'
    );
  });

  it('drops the master box and names the SHOWN rows under selectAllScope="shown"', async () => {
    // The prototype draws a count, a standing sentence.
    const root = await toolbar.mount({
      pageSelectionState: 'some',
      count: 3,
      showSelectAllResults: true,
      selectAllResultsCount: 9,
      selectAllScope: 'shown'
    });
    assert.ok(
      !root.querySelector('[data-component-select-all-page]'),
      'the master box is still drawn beside a link that already covers the rows it acts on'
    );
    assert.ok(
      !root.querySelector('.fab-bulk-selection-all'),
      'and its label host goes with it — an empty click target is worse than no control'
    );
    assert.equal(
      root.querySelector('[data-component-select-all-results]').textContent.trim(),
      bulkCopy('SelectAllShown', { count: 9 }),
      'the one remaining action still names `results`, which is not the population it now takes'
    );
    // The count, the hint and Clear are untouched by the scope.
    assert.equal(
      root.querySelector('[data-component-selection-count]').textContent.trim(),
      bulkCopy('SelectedCount', { count: 3 }),
      'the count is the fact the band acts on and is not part of this contract'
    );
    assert.ok(Boolean(root.querySelector('[data-component-clear-selection]')), 'Clear survives');
  });

  it('renders NOTHING under "shown" while the selection is empty, rather than an empty row', async () => {
    // Everything except the box lives behind `count > 0`.
    const empty = await toolbar.mount({ count: 0, selectAllScope: 'shown' });
    assert.ok(
      !empty.querySelector('[data-component-selection-toolbar]'),
      'an empty band still renders its bordered row with nothing inside it'
    );

    // AND THE DEFAULT STILL RENDERS AT ZERO.
    const shipped = await toolbar.mount({ count: 0 });
    assert.ok(
      Boolean(shipped.querySelector('[data-component-selection-toolbar]')),
      'the shipped band stopped rendering at zero selection, which deletes the control that starts one'
    );
  });

  it('renders the shipped band for an unrecognised scope rather than deleting its box', async () => {
    // The closed-set contract `Chip`'s tone and `Button`'s role both state.
    for (const selectAllScope of ['results', 'Shown', 'page', '', undefined]) {
      const root = await toolbar.mount({ count: 2, selectAllScope });
      assert.ok(
        Boolean(root.querySelector('[data-component-select-all-page]')),
        `\`${String(selectAllScope)}\` is not a scope this band offers, so it renders the shipped one`
      );
      toolbar.remount();
    }
  });

  it('groups the two text actions at the trailing edge only when asked, and pays for the pair', () => {
    // ── WHY THIS IS A SOURCE ASSERTION AND NOT A MOUNTED ONE ─────────────────────────────────
    // happy-dom computes no cascade, so the mounted tree can state that `is-trailing` is on the
    // element and never that the margin moved. The real geometry is measured in a browser by
    // `scoped-list-inspector-geometry.test.js`. What is pinned HERE is the thing that measurement
    // cannot see: WHICH FILE the two declarations are written in.
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte'),
      'utf8'
    );
    assert.match(
      source,
      /\.fab-bulk-selection-link\.is-trailing\s*\{[^}]*margin-left:\s*auto/,
      'the trailing-group margin is not in this component’s scoped block'
    );
    // AND THE SECOND HALF, which is the one an eye skips.
    assert.match(
      source,
      /\.fab-bulk-selection-link\.is-trailing\s*\+\s*\.fab-bulk-selection-clear\s*\{[^}]*margin-left:\s*0/,
      '`Clear` keeps its own auto margin beside a trailing link, so the free space splits'
    );

    // COMMENTS STRIPPED FIRST, and that is not tidiness.
    const sheet = readStylesheet().replace(
      /\/\*[\s\S]*?\*\//g,
      ''
    );
    const declarations = sheet
      .split('}')
      .filter((block) => /\.fab-bulk-selection-(link|clear)[^{]*\{/.test(block));
    assert.deepEqual(
      declarations,
      [],
      'a rule in `styles/fabricate.css` targets this primitive’s own elements. That sheet is ' +
        'layered and this block is not, so the rule is discarded silently — author it here.'
    );

    // THE SCAN IS PROVED TO BITE, on the sheet's own text plus one synthetic rule. A
    // comment-stripping filter that stripped too much would report zero on every input, which is
    // indistinguishable from a clean sheet.
    const seeded = `${sheet}\n.fabricate-manager .x .fab-bulk-selection-clear { margin-left: 0; }`;
    assert.equal(
      seeded.split('}').filter((block) => /\.fab-bulk-selection-(link|clear)[^{]*\{/.test(block))
        .length,
      1,
      'the scan cannot see a rule in the global sheet at all, so its green above means nothing'
    );
  });
});
