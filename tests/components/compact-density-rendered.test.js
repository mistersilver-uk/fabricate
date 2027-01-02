/**
 * `Disclosure` and `RadioCardGroup` at their default and `compact` densities, drawn through the
 * published seam in Chromium under the module sheet: the default measures as it always did, and
 * the compact form is measurably shorter, its rows flush at the full width, with targets of at
 * least 24px.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { ui, freshTarget } = publishedEntrySeam('fab-compact-density-');
const BUTTON_SHEET = readFileSync(
  resolve(import.meta.dirname, '../fixtures/foundry-core-button-min.css'),
  'utf8'
);
const OPTIONS = ['one', 'two', 'three', 'four'].map((value) => ({ value, label: value }));
const DENSITIES = ['card', 'compact'];

/** A titled card Disclosure held in the body of a compact one, as markup. */
async function cardInCompact() {
  const markup = async (density, body) => {
    const target = freshTarget();
    const handle = ui().mount('Disclosure', {
      target,
      props: { title: 'Group', body: true, open: true, density, onToggle() {} },
    });
    handle.slot('body').innerHTML = body;
    await settle();
    return target.innerHTML;
  };
  return markup('compact', await markup('card', '<div>Held</div>'));
}

let browser;
let tab;

describe('the compact densities in Chromium', () => {
  before(async () => {
    const cells = [];
    for (const density of DENSITIES) {
      const disclosure = freshTarget();
      const handle = ui().mount('Disclosure', {
        target: disclosure,
        props: { head: true, body: true, open: true, density, onToggle() {} },
      });
      handle.slot('head').textContent = 'Group';
      handle.slot('body').innerHTML =
        '<div data-row style="height:40px"></div><div data-row style="height:40px"></div>';
      const radios = freshTarget();
      ui().mount('RadioCardGroup', {
        target: radios,
        props: {
          legend: 'Choice',
          options: OPTIONS,
          value: 'one',
          columns: 1,
          density,
          onChange() {},
        },
      });
      await settle();
      cells.push(
        `<div data-density="${density}" style="width:300px"><div data-kind="disclosure">${disclosure.innerHTML}</div><div data-kind="radios">${radios.innerHTML}</div></div>`
      );
    }
    cells.push(`<div data-nested style="width:300px">${await cardInCompact()}</div>`);
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 700, height: 900 } });
    await tab.setContent(
      renderedPageHead(['Chip']).replace(
        '<meta charset="utf-8">',
        () => `<meta charset="utf-8"><style>${BUTTON_SHEET}</style>`
      ) +
        '<body class="game"><div class="fabricate fabricate-app" data-fabricate-theme="fabricate" style="padding:8px;display:grid;gap:8px;font-size:13px">' +
        `${cells.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  const box = (density, selector) =>
    tab.locator(`[data-density="${density}"] ${selector}`).first().boundingBox();

  describe('Disclosure', () => {
    it('keeps the card at least 38px in the head and the compact head between 24 and 30px', async () => {
      const card = await box('card', '.fabricate-disclosure-head');
      const compact = await box('compact', '.fabricate-disclosure-head');
      assert.ok(card.height >= 38, 'the card head is unchanged');
      assert.ok(compact.height >= 24 && compact.height <= 30, 'the compact head is a slim bar');
    });

    it('draws the open compact group shorter, its rows as wide as the group', async () => {
      const card = await box('card', '.fabricate-disclosure');
      const compact = await box('compact', '.fabricate-disclosure');
      assert.ok(compact.height < card.height - 16, 'the compact group is measurably shorter');
      const cardRow = await box('card', '[data-row]');
      const compactRow = await box('compact', '[data-row]');
      assert.ok(cardRow.width < card.width - 16, 'the card insets its rows');
      assert.ok(Math.abs(compactRow.width - compact.width) < 1, 'the compact rows are full width');
    });

    it('leaves a card held in a compact body drawn as a card', async () => {
      const drawn = await tab.locator('[data-nested] .fabricate-disclosure').evaluateAll((roots) =>
        roots.map((root) => {
          const head = root.querySelector(':scope > h3 > button');
          const title = head.querySelector('.fabricate-disclosure-title');
          return {
            height: head.getBoundingClientRect().height,
            edge: getComputedStyle(head).borderTopWidth,
            face: getComputedStyle(title).fontFamily,
          };
        })
      );
      const [compact, card] = drawn;
      assert.equal(drawn.length, 2);
      assert.ok(compact.height <= 30 && card.height >= 38, 'only the outer head is slim');
      assert.equal(card.edge, '0px', 'the card keeps its edge on its root');
      assert.ok(card.face !== compact.face, 'the card keeps its title face');
    });

    it('keeps the heading, the aria contract and the root class at both densities', async () => {
      for (const density of DENSITIES) {
        const state = await tab
          .locator(`[data-density="${density}"] .fabricate-disclosure`)
          .first()
          .evaluate((root) => ({
            heading: Boolean(root.querySelector(':scope > h3 > button[aria-expanded="true"]')),
            controls: Boolean(root.querySelector('button[aria-controls]')),
          }));
        assert.deepEqual(state, { heading: true, controls: true }, density);
      }
    });
  });

  describe('RadioCardGroup', () => {
    it('draws compact options shorter than the card, none under 24px', async () => {
      const card = await box('card', '[data-radio-card-option]');
      const compact = await box('compact', '[data-radio-card-option]');
      assert.ok(compact.height < card.height, 'the compact option is shorter');
      assert.ok(compact.height >= 24 && compact.height <= 30, 'it is a 28px row');
      const group = await box('compact', '.manager-resolution-mode-options');
      assert.ok(Math.abs(compact.width - group.width) < 1, 'the row fills the group');
    });
  });
});
