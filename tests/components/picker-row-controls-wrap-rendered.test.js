/**
 * `PickerRow`'s controls measured in Chromium: with a signed standing amount and a `trailing` slot
 * of two wide segmented controls they are wider than a 412px row, so they wrap inside it,
 * right-aligned, the remove button last; in a row wide enough to hold them they stay on one line.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';
import { createRawSnippet } from 'svelte';

import { PICKER_ROW_MODULES, rowMounter, settle, unnamed } from '../helpers/pickerRowFixtures.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-controls-wrap-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
const WIDE = createRawSnippet(() => ({
  render: () =>
    '<span data-test-trailing style="display:inline-flex;gap:4px">' +
    '<span style="display:block;width:96px;height:26px;background:#888"></span>' +
    '<span style="display:block;width:96px;height:26px;background:#888"></span></span>',
}));
const standing = { ...unnamed('standing'), id: 'f-guild', quantity: 2 };
const catalogue = { standing: [{ id: 'f-guild', label: 'Guild', icon: 'fa-solid fa-handshake' }] };

let browser;
let tab;

before(async () => {
  await harness.setup();
  let html;
  let invalidHtml;
  try {
    const { target } = await mountRow({ kinds: ['standing'] }, standing, {
      catalogue,
      amount: { format: 'signed' },
      trailing: WIDE,
    });
    await settle();
    html = target.innerHTML;
    harness.remount();
    const flagged = await mountRow({ kinds: ['standing'] }, standing, {
      catalogue,
      amount: { format: 'signed' },
      invalid: { amount: 'Too much' },
    });
    await settle();
    invalidHtml = flagged.target.innerHTML;
  } finally {
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await tab.setContent(
    `${renderedPageHead([])}<body class="game"><div class="fabricate fabricate-app" data-fabricate-theme="fabricate">` +
      `<div data-case="narrow" style="width:412px">${html}</div>` +
      `<div data-case="wide" style="width:800px">${html}</div>` +
      `<div data-case="invalid" style="width:800px">${invalidHtml}</div></div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** The row's content box and each control's box, in the controls' document order. */
const measure = (id) =>
  tab.$eval(`[data-case="${id}"] .fabricate-picker-row`, (row) => {
    const controls = row.querySelector(':scope > .manager-recipe-option-controls');
    const edge = row.getBoundingClientRect();
    const own = getComputedStyle(row);
    const boxes = [...controls.children].map((child) => {
      const { top, bottom, left, right } = child.getBoundingClientRect();
      return {
        top: Math.round((top + bottom) / 2),
        left,
        right,
        remove: child.matches('[data-recipe-remove]'),
      };
    });
    return {
      rowRight: edge.right - parseFloat(own.paddingRight) - parseFloat(own.borderRightWidth),
      controlsRight: controls.getBoundingClientRect().right,
      boxes,
      width: controls.getBoundingClientRect().width,
      scrollOver: row.scrollWidth - row.clientWidth,
    };
  });

describe('PickerRow controls wider than the row', () => {
  it('wrap inside a 412px row, right-aligned, the remove button last and reachable', async () => {
    const drawn = await measure('narrow');
    assert.ok(drawn.controlsRight <= drawn.rowRight + 0.5, 'the controls end inside the row');
    assert.equal(drawn.scrollOver <= 0, true, 'the row does not overflow');
    assert.ok(new Set(drawn.boxes.map((box) => box.top)).size > 1, 'they wrap onto a second line');
    const last = drawn.boxes.at(-1);
    assert.equal(last.remove, true, 'the remove button is last');
    assert.ok(last.right <= drawn.rowRight + 0.5, 'and inside the row');
    assert.ok(Math.abs(last.right - drawn.rowRight) <= 1, 'at the row’s end, right-aligned');
  });

  it('stay on one line in a row that holds them', async () => {
    const drawn = await measure('wide');
    assert.equal(new Set(drawn.boxes.map((box) => box.top)).size, 1, 'one line');
    assert.equal(drawn.boxes.at(-1).remove, true);
    assert.ok(drawn.controlsRight <= drawn.rowRight + 0.5);
  });
});

describe('PickerRow controls holding an invalid message, in a row that fits', () => {
  it('start the message at the first control’s own left edge', async () => {
    const edges = await tab.$eval(
      '[data-case="invalid"] .fabricate-picker-row > .manager-recipe-option-controls',
      (controls) => {
        const message = controls.querySelector(':scope > .manager-recipe-option-invalid');
        const first = [...controls.children].find((child) => child !== message);
        return [message.getBoundingClientRect().left, first.getBoundingClientRect().left];
      }
    );
    assert.equal(edges[0], edges[1]);
  });
});
