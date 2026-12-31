/**
 * `PickerRow`'s `leading` slot and kind slot measured in Chromium: the leading controls come first
 * in the row's controls, tab order follows what is seen at 412, 480 and 900px in both directions,
 * the kind slot grows to the longest label a row offers while a row whose labels fit keeps its
 * width, and a row's selects are as tall as its name field.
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
  tmpPrefix: 'fabricate-picker-row-leading-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
const button = (hook, width) =>
  createRawSnippet(() => ({
    render: () =>
      `<button type="button" data-test-${hook} style="width:${width}px;height:26px">${hook}</button>`,
  }));
const standing = { ...unnamed('standing'), id: 'f-guild', quantity: 2 };
const catalogue = {
  standing: [{ id: 'f-guild', label: 'Guild', icon: 'fa-solid fa-handshake' }],
  knowledge: [{ id: 'r-sword', label: 'Forge Sword', icon: 'fa-solid fa-book-open' }],
  component: [{ id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' }],
};
const LEVELS = [{ id: 'r-initiate', label: 'Initiate' }];
const WIDTHS = [412, 480, 900];
const knowledge = { ...unnamed('knowledge'), id: 'r-sword' };
const iron = { ...unnamed('component'), id: 'c-iron' };

let browser;
let tab;

async function html(config, value, extra) {
  const { target } = await mountRow(config, value, { catalogue, ...extra });
  await settle();
  const markup = target.innerHTML;
  harness.remount();
  return markup;
}

before(async () => {
  await harness.setup();
  const cells = [];
  try {
    const slotted = await html({ kinds: ['standing'], allowAny: true }, standing, {
      amount: { format: 'signed' },
      allowAny: true,
      leading: button('leading', 120),
      trailing: button('trailing', 120),
    });
    for (const direction of ['ltr', 'rtl']) {
      for (const width of WIDTHS) {
        cells.push(
          `<div data-case="lead-${direction}-${width}" dir="${direction}" style="width:${width}px">${slotted}</div>`
        );
      }
    }
    const kinds = ['component', 'knowledge'];
    const rows = {
      longResult: await html({ kinds }, knowledge, { class: 'is-result' }),
      shortResult: await html({ kinds: ['component'] }, iron, { class: 'is-result' }),
      longIngredient: await html({ kinds }, knowledge, {}),
      shortIngredient: await html({ kinds: ['component'] }, iron, {}),
      levelled: await html(
        { kinds: ['standing', 'activity'] },
        { ...standing, quantity: 1 },
        {
          catalogue: { ...catalogue, standing: [{ ...catalogue.standing[0], levels: LEVELS }] },
        }
      ),
      noSlot: await html({ kinds: ['standing'] }, standing, { amount: { format: 'signed' } }),
    };
    for (const [id, markup] of Object.entries(rows)) {
      cells.push(`<div data-case="${id}" style="width:700px">${markup}</div>`);
    }
  } finally {
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  await tab.setContent(
    `${renderedPageHead([])}<body class="game"><div class="fabricate fabricate-app" data-fabricate-theme="fabricate">${cells.join('')}</div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** Each focusable control of the row, in document order, with its box and the first child's hook. */
const controlsOf = (id) =>
  tab.$eval(`[data-case="${id}"] .fabricate-picker-row`, (row) => {
    const controls = row.querySelector(':scope > .manager-recipe-option-controls');
    return {
      firstIsLeading: controls.firstElementChild.hasAttribute('data-test-leading'),
      removeIsLast: controls.lastElementChild.matches('[data-recipe-remove]'),
      boxes: [...controls.querySelectorAll('button, input')].map((node) => {
        const { top, bottom, left, right } = node.getBoundingClientRect();
        return { top, bottom, left, right };
      }),
      rtl: getComputedStyle(row).direction === 'rtl',
    };
  });

/** Whether `next` follows `previous` as the eye does: a later line, or the same line further along. */
const follows = (previous, next, rtl) => {
  if (next.top >= previous.bottom - 1) return true;
  return rtl ? next.right <= previous.left + 1 : next.left >= previous.right - 1;
};

describe('PickerRow leading slot', () => {
  for (const direction of ['ltr', 'rtl']) {
    for (const width of WIDTHS) {
      it(`is the first control and tabs as it reads, ${direction} at ${width}px`, async () => {
        const drawn = await controlsOf(`lead-${direction}-${width}`);
        assert.equal(drawn.firstIsLeading, true);
        assert.equal(drawn.removeIsLast, true);
        const pairs = drawn.boxes
          .slice(1)
          .map((box, at) => follows(drawn.boxes[at], box, drawn.rtl));
        assert.deepEqual(
          pairs,
          pairs.map(() => true),
          'tab order is reading order'
        );
      });
    }
  }

  it('draws nothing in a row without it', async () => {
    const drawn = await controlsOf('noSlot');
    assert.equal(drawn.firstIsLeading, false);
  });
});

describe('PickerRow kind slot', () => {
  const width = (id) =>
    tab.$eval(`[data-case="${id}"] .manager-recipe-option-kind`, (kind) => {
      const value = kind.querySelector('.fabricate-select-value');
      const style = getComputedStyle(value);
      const canvas = document.createElement('canvas').getContext('2d');
      canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return {
        slot: kind.getBoundingClientRect().width,
        text: canvas.measureText(value.textContent).width,
      };
    });

  it('holds a long label with room for the chevron and padding, in a result row', async () => {
    const { slot, text } = await width('longResult');
    assert.ok(slot >= text + 42, `${slot} holds ${text} and 42px of chrome`);
  });

  it('keeps 132px for a result row and 150px for an ingredient row whose labels fit', async () => {
    assert.equal((await width('shortResult')).slot, 132);
    assert.equal((await width('shortIngredient')).slot, 150);
    assert.equal((await width('longIngredient')).slot, 150);
  });

  it('stands the kind and level selects level with the name field', async () => {
    const heights = (id) =>
      tab.$$eval(
        `[data-case="${id}"] :is(.manager-recipe-option-name-field, .fabricate-select-trigger)`,
        (fields) => fields.map((field) => field.getBoundingClientRect().height)
      );
    for (const id of ['shortResult', 'shortIngredient', 'levelled']) {
      const drawn = await heights(id);
      assert.ok(drawn.length >= 2, `${id} draws a select and a name field`);
      assert.deepEqual(new Set(drawn), new Set([34]), `${id}: ${drawn}`);
    }
  });

  it('writes the label length on a row that needs it and on no other', async () => {
    const has = (id) =>
      tab.$eval(`[data-case="${id}"] .fabricate-picker-row`, (row) => row.hasAttribute('style'));
    assert.equal(await has('longResult'), true);
    assert.equal(await has('shortResult'), false);
    assert.equal(await has('shortIngredient'), false);
  });
});
