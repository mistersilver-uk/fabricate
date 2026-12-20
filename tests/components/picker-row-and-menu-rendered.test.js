/**
 * The `and` menu's panel, measured in Chromium on the markup `PickerRow` draws, in English: it
 * widens to hold its "Needed with" heading on one line, stops at 240px and truncates a longer
 * heading with an ellipsis, while the `or…` panel stays 150px wide.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { createLangBackedI18n } from '../helpers/langBackedI18n.js';
import {
  CATALOGUE,
  CONVERT,
  PICKER_ROW_MODULES,
  SURFACES,
  click,
  rowMounter,
} from '../helpers/pickerRowFixtures.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-picker-row-and-menu-rendered-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
const MEMBER = { ...SURFACES['recipe ingredient'], allowAny: false };
const component = (id, label) => ({ id, label, icon: 'fas fa-gem' });
const SAPPHIRE = component('c-sapphire', 'Deep Sapphire');
const LONG = component('c-long', 'Deep Sapphire of the Sunken Observatory Beneath the Ninth Lake');
const catalogue = { ...CATALOGUE, component: [...CATALOGUE.component, SAPPHIRE, LONG] };
const row = (id) => ({ kind: 'component', id, tags: [], tagMatch: 'any', quantity: 1 });
/** Each case's id, the surface it mounts and the row it holds. */
const CASES = Object.freeze([
  ['named', MEMBER, row(SAPPHIRE.id), { allowAllOf: true }],
  ['long', MEMBER, row(LONG.id), { allowAllOf: true }],
  ['or', SURFACES['recipe ingredient'], row(SAPPHIRE.id), {}],
]);

let browser;
let tab;

before(async () => {
  const cells = [];
  await harness.setup();
  const previous = globalThis.game.i18n;
  globalThis.game.i18n = { ...previous, ...createLangBackedI18n(repoRoot) };
  try {
    for (const [id, surface, value, extra] of CASES) {
      const { target } = await mountRow(surface, value, { catalogue, ...extra });
      await click(target.querySelector(CONVERT));
      const panel = target.ownerDocument.querySelector('.fabricate-action-menu-panel');
      panel.removeAttribute('style');
      cells.push(`<div data-case="${id}">${panel.outerHTML}</div>`);
      await harness.remount();
    }
  } finally {
    globalThis.game.i18n = previous;
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await tab.setContent(
    `${renderedPageHead(['Kicker'])}<body class="game">` +
      '<div class="fabricate fabricate-app" data-fabricate-theme="fabricate">' +
      '<style>[data-case]{display:flex;padding:8px}</style>' +
      `${cells.join('')}</div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** The case's panel width and its heading's line boxes, height, overflow and computed truncation. */
const drawn = (id) =>
  tab.$eval(`[data-case="${id}"] .fabricate-action-menu-panel`, (panel) => {
    const heading = panel.querySelector('.manager-action-menu-heading');
    const kicker = heading.firstElementChild;
    const style = getComputedStyle(heading);
    return {
      classes: [...panel.classList],
      width: panel.getBoundingClientRect().width,
      scrollWidth: heading.scrollWidth,
      clientWidth: heading.clientWidth,
      lines: kicker.getClientRects().length,
      height: heading.getBoundingClientRect().height,
      textOverflow: style.textOverflow,
      headingLength: heading.textContent.trim().length,
    };
  });

describe('PickerRow: the and menu sizes to its heading', () => {
  it('holds a short heading on one line, wider than or… and inside the cap', async () => {
    const named = await drawn('named');
    assert.ok(named.classes.includes('manager-recipe-and-menu'), 'the and panel carries its hook');
    assert.ok(named.classes.includes('manager-recipe-or-menu'), 'and keeps the item faces');
    assert.ok(named.scrollWidth <= named.clientWidth, 'the heading is not clipped');
    assert.equal(named.lines, 1, 'the heading sits on one line');
    assert.ok(named.width >= 150 && named.width <= 240, `width ${named.width}`);
  });

  it('stops at 240px and truncates a longer heading with an ellipsis', async () => {
    const [named, long] = [await drawn('named'), await drawn('long')];
    assert.equal(long.width, 240);
    assert.equal(long.height, named.height, 'the heading stays one line tall');
    assert.ok(long.scrollWidth > long.clientWidth, 'the heading overflows its box');
    assert.equal(long.textOverflow, 'ellipsis');
  });

  it('leaves the or… panel at 150px', async () => {
    const or = await drawn('or');
    assert.ok(!or.classes.includes('manager-recipe-and-menu'), 'or… takes no and hook');
    assert.equal(or.width, 150);
  });
});
