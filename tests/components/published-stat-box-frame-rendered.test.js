/**
 * The published `StatBox`'s `frame` in Chromium, on the markup the seam draws: `'none'` draws the
 * figure with its label beneath and no box of its own, for a card that already frames it, keeping
 * every ink; `'box'`, the default, and any value outside the pair keep the bordered box.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { mountEntry } = publishedEntrySeam('fab-stat-box-frame-rendered-');
const CASES = Object.freeze([
  ['framed', {}],
  ['box', { frame: 'box' }],
  ['none', { frame: 'none' }],
  ['none-danger', { frame: 'none', tone: 'danger' }],
  ['none-start', { frame: 'none', layout: 'start' }],
  ['none-note', { frame: 'none', note: 'Two to go' }],
  ['bogus', { frame: 'None' }],
  ['truthy', { frame: true }],
]);

describe('the published StatBox frame, rendered', () => {
  let browser;
  let tab;

  before(async () => {
    const cells = [];
    for (const [id, props] of CASES) {
      const { target, handle } = mountEntry('StatBox', { value: '3', label: 'Stages', ...props });
      await settle();
      cells.push(`<div data-case="${id}" style="width:160px">${target.innerHTML}</div>`);
      handle.destroy();
    }
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 900, height: 900 } });
    await tab.setContent(
      `${renderedPageHead(['Kicker', 'StatBox'])}<body class="game">` +
        `<div class="fabricate fabricate-app" data-fabricate-theme="fabricate">${cells.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  const read = (id) =>
    tab.evaluate((hook) => {
      const box = document.querySelector(`[data-case="${hook}"] .fab-stat-box`);
      const style = getComputedStyle(box);
      const figure = box.querySelector('.fab-stat-box-figure');
      const label = box.querySelector('.fab-kicker');
      const rect = (node) => node.getBoundingClientRect();
      return {
        border: style.borderTopWidth,
        radius: style.borderTopLeftRadius,
        ground: style.backgroundColor,
        padding: style.paddingTop,
        align: style.textAlign,
        figureInk: getComputedStyle(figure).color,
        labelBelow: rect(label).top >= rect(figure).bottom - 1,
        labelAbove: rect(label).bottom <= rect(figure).top + 1,
        figureColour: getComputedStyle(figure).color,
        width: rect(box).width,
      };
    }, id);

  for (const id of ['framed', 'box', 'bogus', 'truthy']) {
    it(`keeps the bordered box for ${id}`, async () => {
      const drawn = await read(id);
      assert.equal(drawn.border, '1px');
      assert.notEqual(drawn.ground, 'rgba(0, 0, 0, 0)');
      assert.notEqual(drawn.radius, '0px');
    });
  }

  it('draws no border, ground, corner or padding for none, the label beneath the figure', async () => {
    const drawn = await read('none');
    assert.equal(drawn.border, '0px');
    assert.equal(drawn.ground, 'rgba(0, 0, 0, 0)');
    assert.equal(drawn.radius, '0px');
    assert.equal(drawn.padding, '0px');
    assert.equal(drawn.labelBelow, true);
    assert.equal(drawn.align, 'center');
  });

  it('keeps the danger ink but not the danger box, and the start layout and the note', async () => {
    const [framed, danger, plain, start, note] = await Promise.all(
      ['framed', 'none-danger', 'none', 'none-start', 'none-note'].map(read)
    );
    assert.equal(danger.border, '0px');
    assert.equal(danger.ground, 'rgba(0, 0, 0, 0)');
    assert.notEqual(danger.figureInk, plain.figureInk, 'the danger ink still reads');
    assert.equal(framed.figureInk, plain.figureInk);
    assert.equal(start.align, 'start');
    assert.equal(start.labelAbove, true);
    assert.equal(start.border, '0px');
    assert.equal(note.border, '0px');
  });
});
