/**
 * The published `DataTable`'s declarative cells, measured in Chromium on the markup the seam draws,
 * under the module sheet and the components' own styles: each action at the 28px rung, a row of
 * actions as tall as the rung and its cell padding, every action and the unavailable one taking
 * the pointer at its centre and at each edge, the actions end-aligned with a gap between them, an
 * unavailable ghost drawing no more frame than a live one, the row-density chip, the mono,
 * end-aligned figure, and a selectable table's row header drawn as its text at the row's height.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';
import { compile } from 'svelte/compiler';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-data-table-actions-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

const RUNG = 28;
/** The gap between two actions, a row of actions' height and the row chip's, in px. */
const GAP = 4;
const ROW = 45;
const CHIP = 22;

const COLUMNS = Object.freeze([
  { key: 'name', label: 'Claim', rowHeader: true },
  { key: 'standing', label: 'Standing', cell: 'chip' },
  { key: 'yield', label: 'Yield', cell: 'figure' },
  { key: 'actions', label: '', cell: 'actions' },
]);
const ACTIONS = Object.freeze([
  { id: 'release', label: 'Release claim', icon: 'fas fa-unlock', role: 'ghost' },
  { id: 'renew', label: 'Renew' },
  {
    id: 'transfer',
    label: 'Transfer claim',
    icon: 'fas fa-right-left',
    role: 'ghost',
    disabled: true,
    disabledReason: 'Only the holder can transfer a claim.',
  },
]);
const ROWS = Object.freeze([
  {
    id: 'r1',
    name: 'Ashfall',
    standing: { text: 'Held', tone: 'positive' },
    yield: '1,240',
    actions: ACTIONS,
  },
  { id: 'r2', name: 'Brinemoor', standing: 'Open', yield: '86', actions: ACTIONS },
]);

let browser;
let tab;

/** The table's own style block, every rule of it `:global`, so it carries no scoping hash. */
function tableCss() {
  const path = resolve(repoRoot, 'src/ui/svelte/components/DataTable.svelte');
  // ratchet-exempt(source-pin): the table's compiled style block is this page's stylesheet, read as Svelte would inject it
  return compile(readFileSync(path, 'utf8'), { filename: path, css: 'external' }).css.code;
}

before(async () => {
  const shells = [];
  let markup;
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    const target = fabricateTarget(shells);
    const props = {
      columns: COLUMNS,
      rows: ROWS,
      rowKey: 'id',
      heading: 'Claims',
      idStem: 'claims',
      onCellAction() {},
    };
    const handle = ui.mount('DataTable', { target, props });
    // The same claims, selectable, so each row header is drawn as a button.
    const picking = fabricateTarget(shells);
    const selectable = { ...props, idStem: 'picked', selectedKey: 'r2', onSelectRow() {} };
    const picked = ui.mount('DataTable', { target: picking, props: selectable });
    await settle();
    markup = target.innerHTML + picking.innerHTML;
    handle.destroy();
    picked.destroy();
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 900, height: 600 } });
  const head = renderedPageHead(['Chip', 'ChipFrame', 'EmptyState']).replace(
    '</head>',
    `<style>${tableCss()}</style></head>`
  );
  await tab.setContent(
    `${head}<body class="game"><div class="fabricate fabricate-app">` +
      `<div style="width:720px;padding:16px">${markup}</div></div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** Each action button of the row at `index`: its box, and whether its centre and each edge take the pointer. */
const actionsOf = (index) =>
  tab.evaluate((at) => {
    const row = document.querySelectorAll('tbody > tr')[at];
    return [...row.querySelectorAll(':scope .fabricate-data-table-actions > button')].map(
      (button) => {
        const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
        const on = (x, y) => {
          const found = document.elementFromPoint(x, y);
          return found === button || button.contains(found);
        };
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        return {
          id: button.id,
          width,
          height,
          left,
          right,
          hits: [on(x, y), on(left + 1, y), on(right - 1, y), on(x, top + 1), on(x, bottom - 1)],
        };
      }
    );
  }, index);

describe('the DataTable actions cell, rendered', () => {
  it('draws an icon action as a 28px square and a worded one 28px tall', async () => {
    const [icon, worded, held] = await actionsOf(0);
    assert.deepEqual([icon.width, icon.height], [RUNG, RUNG]);
    assert.equal(worded.height, RUNG);
    assert.deepEqual([held.width, held.height], [RUNG, RUNG], 'the unavailable one keeps its rung');
  });

  it('draws an unavailable ghost with no edge and no ground, as the live ghost beside it, at a lower ink', async () => {
    const [live, held] = await tab.evaluate(() =>
      ['#claims-r1-release', '#claims-r1-transfer'].map((selector) => {
        const style = getComputedStyle(document.querySelector(selector));
        return {
          edge: style.borderTopColor,
          ground: style.backgroundColor,
          ink: style.color,
          opacity: Number(style.opacity),
        };
      })
    );
    const CLEAR = 'rgba(0, 0, 0, 0)';
    assert.deepEqual([live.edge, live.ground], [CLEAR, CLEAR], 'the live ghost');
    assert.deepEqual([held.edge, held.ground], [CLEAR, CLEAR], 'the unavailable ghost');
    assert.ok(held.opacity < live.opacity, 'the unavailable ghost is dimmed');
    assert.notEqual(held.ink, live.ink, 'its ink drops');
  });

  it('takes the pointer on every action at its centre and each edge, the unavailable one included', async () => {
    for (const index of [0, 1]) {
      for (const action of await actionsOf(index)) {
        assert.deepEqual(action.hits, [true, true, true, true, true], action.id);
      }
    }
  });

  it('sets the actions apart and ends them at the cell’s end', async () => {
    const [icon, worded, held] = await actionsOf(0);
    assert.equal(worded.left - icon.right, GAP, 'the gap after the icon action');
    assert.equal(held.left - worded.right, GAP, 'the gap after the worded one');
    const cellEnd = await tab.evaluate(() => {
      const cell = document.querySelector('tbody > tr td:last-child');
      const { right } = cell.getBoundingClientRect();
      return right - parseFloat(getComputedStyle(cell).paddingRight);
    });
    assert.ok(
      Math.abs(held.right - cellEnd) <= 0.5,
      `the last action ends at the cell (${held.right}, ${cellEnd})`
    );
  });

  it('keeps a row of actions as tall as the rung and the cell’s padding', async () => {
    const { row, padding } = await tab.evaluate(() => {
      const tr = document.querySelector('tbody > tr');
      const td = tr.querySelector('td:last-child');
      const style = getComputedStyle(td);
      return {
        row: tr.getBoundingClientRect().height,
        padding: [style.paddingTop, style.paddingBottom, style.borderTopWidth].map(parseFloat),
      };
    });
    assert.deepEqual(padding, [8, 8, 1], 'the cell’s 8px padding and its 1px hairline');
    assert.equal(row, ROW, 'the rung, the padding and the hairline');
  });
});

describe('a selectable DataTable’s row header, rendered', () => {
  it('draws its button as the cell’s text, at the row’s height, with no frame of its own', async () => {
    const { plain, picked } = await tab.evaluate(() => {
      const measure = (stem) => {
        const row = document.querySelector(`[id="${stem}-r1-release"]`).closest('tr');
        const header = row.querySelector(':scope > th');
        const words = header.querySelector('button') ?? header;
        const style = getComputedStyle(words);
        const range = document.createRange();
        range.selectNodeContents(words);
        const text = range.getBoundingClientRect();
        return {
          row: row.getBoundingClientRect().height,
          text: [text.left, text.top],
          tag: words.tagName,
          frame: [style.borderTopWidth, style.backgroundColor, style.paddingLeft],
        };
      };
      return { plain: measure('claims'), picked: measure('picked') };
    });
    assert.equal(picked.tag, 'BUTTON');
    assert.equal(picked.row, ROW, 'a selectable row keeps the row height');
    assert.deepEqual(picked.frame, ['0px', 'rgba(0, 0, 0, 0)', '0px']);
    assert.equal(picked.text[0], plain.text[0], 'its words start where the text cell’s do');
  });
});

describe('the DataTable chip and figure cells, rendered', () => {
  it('draws the figure in the mono face at the cell’s end', async () => {
    const figure = await tab.evaluate(() => {
      const cell = document.querySelectorAll('tbody > tr')[0].querySelectorAll('td')[1];
      const style = getComputedStyle(cell);
      return {
        align: style.textAlign,
        family: style.fontFamily,
        numeric: style.fontVariantNumeric,
      };
    });
    assert.equal(figure.align, 'end');
    assert.match(figure.family, /mono/iu);
  });

  it('draws the chip at the row density, inside its cell', async () => {
    const chip = await tab.evaluate(() => {
      const found = document.querySelector('tbody .manager-chip');
      const { height } = found.getBoundingClientRect();
      return { height, row: found.classList.contains('is-row') };
    });
    assert.ok(chip.row, 'the row density');
    assert.equal(chip.height, CHIP, 'the row chip, under the rung');
  });
});
