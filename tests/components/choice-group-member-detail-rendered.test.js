/**
 * `ChoiceGroup`'s member detail box measured in Chromium, at 412 and 900px, on both sides: the
 * box starts below the remove button, spans the row's content width, and the field in it comes
 * after the remove button in tab order as it does on screen.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';
import { createRawSnippet } from 'svelte';

import { choiceGroupHarness } from '../helpers/choiceGroupHarness.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const harness = choiceGroupHarness('fabricate-choice-group-detail-rendered-');
const OFFER = {
  kinds: ['component'],
  readonlyKinds: [],
  catalogue: { component: [{ id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' }] },
};
const member = (quantity) => ({
  kind: 'component',
  id: 'c-iron',
  tags: [],
  tagMatch: 'any',
  quantity,
});
const group = { chooser: 'rolled', members: [member(1), member(2)] };
const detail = createRawSnippet((index) => ({
  render: () => `<input data-test-detail="${index()}" aria-label="Detail ${index()}">`,
}));
const WIDTHS = [412, 900];

let browser;
let tab;

before(async () => {
  await harness.setup();
  const cells = [];
  try {
    for (const side of ['ingredient', 'result']) {
      const target = await harness.mount({ group, offer: OFFER, side, memberDetail: detail });
      for (const width of WIDTHS) {
        cells.push(
          `<div data-case="${side}-${width}" style="width:${width}px">${target.innerHTML}</div>`
        );
      }
      harness.remount();
    }
  } finally {
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const names = ['Kicker', 'Stepper', 'SegmentedControl', 'Chip'];
  await tab.setContent(
    `${renderedPageHead(names)}<body class="game"><div class="fabricate fabricate-app" data-fabricate-theme="fabricate">${cells.join('')}</div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** Each row's remove button, detail box and field, as boxes and document order. */
const rowsOf = (id) =>
  tab.$$eval(`[data-case="${id}"] .fabricate-picker-row`, (rows) =>
    rows.map((row) => {
      const remove = row.querySelector('[data-recipe-remove]');
      const box = row.querySelector(':scope > .manager-recipe-member-detail');
      const field = box.querySelector('input');
      const edge = row.getBoundingClientRect();
      const style = getComputedStyle(row);
      const left = edge.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
      const right =
        edge.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
      const [boxEdge, removeEdge] = [box, remove].map((node) => node.getBoundingClientRect());
      return {
        below: boxEdge.top >= removeEdge.bottom - 0.5,
        spans: Math.abs(boxEdge.left - left) <= 1 && Math.abs(boxEdge.right - right) <= 1,
        last: row.lastElementChild === box,
        inOrder: Boolean(remove.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING),
      };
    })
  );

describe('ChoiceGroup memberDetail box', () => {
  for (const side of ['ingredient', 'result']) {
    for (const width of WIDTHS) {
      it(`starts below remove, spans the row and follows it in tab order, ${side} side at ${width}px`, async () => {
        const drawn = await rowsOf(`${side}-${width}`);
        assert.equal(drawn.length, 2);
        for (const row of drawn) {
          assert.deepEqual(row, { below: true, spans: true, last: true, inOrder: true });
        }
      });
    }
  }
});
